import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUser, createUserIn, seedProduct, authed } from './helpers.js';
import { TenantMembership } from '../models/index.js';

let A; let B; let Suspended;

beforeAll(async () => {
  A = await createTenant({ name: `Discover Goods Co ${Date.now()}` });
  B = await createTenant({ name: `Discover Services Co ${Date.now()}` });
  Suspended = await createTenant({ status: 'suspended', name: `Discover Closed Co ${Date.now()}` });
  await seedProduct({ tenantId: A.id, type: 'product' });
  await seedProduct({ tenantId: B.id, type: 'service' });
});

describe('GET /api/businesses', () => {
  it('lists only open (trial/active) businesses with their public fields, nothing private', async () => {
    const res = await request(app).get('/api/businesses?pageSize=100');
    expect(res.status).toBe(200);
    const slugs = res.body.businesses.map((b) => b.slug);
    expect(slugs).toContain(A.slug);
    expect(slugs).toContain(B.slug);
    expect(slugs).not.toContain(Suspended.slug);
    const entry = res.body.businesses.find((b) => b.slug === A.slug);
    expect(Object.keys(entry).sort()).toEqual(
      ['industryTemplate', 'logoUrl', 'name', 'offersProducts', 'offersServices', 'primaryColor', 'slug', 'tagline'].sort()
    );
  });

  it('flags what each business sells, from real catalogue rows', async () => {
    const res = await request(app).get('/api/businesses?pageSize=100');
    const a = res.body.businesses.find((b) => b.slug === A.slug);
    const b = res.body.businesses.find((b2) => b2.slug === B.slug);
    expect(a).toMatchObject({ offersProducts: true, offersServices: false });
    expect(b).toMatchObject({ offersProducts: false, offersServices: true });
  });

  it('search filters by name, case-insensitively', async () => {
    const res = await request(app).get(`/api/businesses?search=${encodeURIComponent(A.name.toLowerCase())}`);
    expect(res.body.businesses.map((x) => x.slug)).toEqual([A.slug]);
  });

  it('is public — no auth required', async () => {
    const res = await request(app).get('/api/businesses');
    expect(res.status).toBe(200);
  });
});

describe('POST /api/workspaces/join', () => {
  it('requires authentication', async () => {
    expect((await request(app).post('/api/workspaces/join').send({ tenantSlug: A.slug })).status).toBe(401);
  });

  it('requires a tenantSlug', async () => {
    const user = await createUser();
    expect((await authed(user.token)(request(app).post('/api/workspaces/join')).send({})).status).toBe(400);
  });

  it('404s for an unknown or suspended business', async () => {
    const user = await createUser();
    expect((await authed(user.token)(request(app).post('/api/workspaces/join')).send({ tenantSlug: 'no-such-slug' })).status).toBe(404);
    expect((await authed(user.token)(request(app).post('/api/workspaces/join')).send({ tenantSlug: Suspended.slug })).status).toBe(404);
  });

  it('creates a customer membership for a business the user has never joined, and returns a usable token', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).post('/api/workspaces/join')).send({ tenantSlug: A.slug });
    expect(res.status).toBe(200);
    expect(res.body.workspace).toMatchObject({ slug: A.slug, role: 'customer' });
    expect(typeof res.body.token).toBe('string');

    const membership = await TenantMembership.findOne({ where: { userId: user.id, tenantId: A.id } });
    expect(membership).toMatchObject({ role: 'customer', status: 'active' });

    // The returned token actually works against the new workspace.
    const whoami = await authed(res.body.token)(request(app).get('/api/workspaces/current'));
    expect(whoami.status).toBe(200);
  });

  it('is idempotent: joining a business already joined does not duplicate the membership', async () => {
    const user = await createUser();
    await authed(user.token)(request(app).post('/api/workspaces/join')).send({ tenantSlug: A.slug });
    const second = await authed(user.token)(request(app).post('/api/workspaces/join')).send({ tenantSlug: A.slug });
    expect(second.status).toBe(200);
    expect(await TenantMembership.count({ where: { userId: user.id, tenantId: A.id } })).toBe(1);
  });

  it('reactivates a membership that had been deactivated, instead of erroring on the unique constraint', async () => {
    const user = await createUser();
    await authed(user.token)(request(app).post('/api/workspaces/join')).send({ tenantSlug: A.slug });
    await TenantMembership.update({ status: 'inactive' }, { where: { userId: user.id, tenantId: A.id } });

    const res = await authed(user.token)(request(app).post('/api/workspaces/join')).send({ tenantSlug: A.slug });
    expect(res.status).toBe(200);
    expect(await TenantMembership.count({ where: { userId: user.id, tenantId: A.id } })).toBe(1);
    const membership = await TenantMembership.findOne({ where: { userId: user.id, tenantId: A.id } });
    expect(membership.status).toBe('active');
  });

  it('a staff member of one workspace can still join another as a plain customer', async () => {
    const owner = await createUserIn(A.id, { role: 'owner' });
    const res = await authed(owner.token)(request(app).post('/api/workspaces/join')).send({ tenantSlug: B.slug });
    expect(res.status).toBe(200);
    expect(res.body.workspace.role).toBe('customer');
    const ownerMembership = await TenantMembership.findOne({ where: { userId: owner.id, tenantId: A.id } });
    expect(ownerMembership.role).toBe('owner'); // unaffected
  });
});
