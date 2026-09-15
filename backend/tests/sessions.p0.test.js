import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, STRONG_PASSWORD } from './helpers.js';
import { Session } from '../models/index.js';

describe('SNE-TC-0946: sessions are created on register/login and listed for the owner', () => {
  it('register creates exactly one session, marked current', async () => {
    const user = await createUser();
    const res = await request(app).get('/api/auth/sessions').set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].isCurrent).toBe(true);
  });

  it('logging in again from a second device adds a second session, not current for the old token', async () => {
    const user = await createUser();
    const secondLogin = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });
    expect(secondLogin.status).toBe(200);

    const res = await request(app).get('/api/auth/sessions').set('Authorization', `Bearer ${user.token}`);
    expect(res.body).toHaveLength(2);
    const originalTokenSession = res.body.find((s) => s.isCurrent);
    expect(originalTokenSession).toBeTruthy();

    const resFromSecond = await request(app).get('/api/auth/sessions').set('Authorization', `Bearer ${secondLogin.body.token}`);
    const secondTokenSession = resFromSecond.body.find((s) => s.isCurrent);
    expect(secondTokenSession.id).not.toBe(originalTokenSession.id);
  });
});

describe('SNE-TC-0947: revoking one session logs out only that device', () => {
  it('revoked session token is rejected, the other session keeps working', async () => {
    const user = await createUser();
    const secondLogin = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });
    const secondToken = secondLogin.body.token;

    const listRes = await request(app).get('/api/auth/sessions').set('Authorization', `Bearer ${user.token}`);
    const secondSession = listRes.body.find((s) => !s.isCurrent);

    const revokeRes = await request(app)
      .delete(`/api/auth/sessions/${secondSession.id}`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(revokeRes.status).toBe(200);

    const secondTokenRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${secondToken}`);
    expect(secondTokenRes.status).toBe(401);

    const firstTokenRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${user.token}`);
    expect(firstTokenRes.status).toBe(200);
  });

  it('cannot revoke another user\'s session', async () => {
    const userA = await createUser();
    const userB = await createUser();

    const listRes = await request(app).get('/api/auth/sessions').set('Authorization', `Bearer ${userA.token}`);
    const sessionId = listRes.body[0].id;

    const res = await request(app)
      .delete(`/api/auth/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(res.status).toBe(404);

    // userA's own session is untouched by userB's attempt
    const stillWorks = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${userA.token}`);
    expect(stillWorks.status).toBe(200);
  });
});

describe('SNE-TC-0948: logout revokes only the current device', () => {
  it('logged-out token is rejected, a second session stays active', async () => {
    const user = await createUser();
    const secondLogin = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });

    const logoutRes = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${user.token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${user.token}`);
    expect(afterLogout.status).toBe(401);

    const otherDeviceStillWorks = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${secondLogin.body.token}`);
    expect(otherDeviceStillWorks.status).toBe(200);
  });
});

describe('SNE-TC-0949: password change/reset revokes every session, not just tokenVersion', () => {
  it('change-password marks all Session rows revoked', async () => {
    const user = await createUser();
    await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });

    await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ currentPassword: user.password, newPassword: 'NewStr0ng!Pass9' });

    const sessions = await Session.findAll({ where: { userId: user.id } });
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);
  });
});

describe('SNE-TC-0950: a token issued before session tracking existed is not force-logged-out', () => {
  it('a JWT with no sessionId claim still passes protect()', async () => {
    const jwt = await import('jsonwebtoken');
    const user = await createUser();
    const legacyToken = jwt.default.sign({ id: user.id, tokenVersion: 0 }, process.env.JWT_SECRET, { expiresIn: '30d' });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${legacyToken}`);
    expect(res.status).toBe(200);
  });
});
