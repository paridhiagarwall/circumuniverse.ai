import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { app, createUser } from './helpers.js';

const UPLOADS_DIR = path.join(process.cwd(), 'uploads', 'requirements');
const REAL_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const REAL_PDF = Buffer.from('%PDF-1.4\n%x\n');
const FAKE = Buffer.from('#!/bin/sh\necho no\n');

const upload = (user, buf, filename, contentType) =>
  request(app).post('/api/uploads/product-image').set('Authorization', `Bearer ${user.token}`).attach('file', buf, { filename, contentType });

const created = [];
afterEach(async () => {
  for (const url of created.splice(0)) await fs.unlink(path.join(UPLOADS_DIR, path.basename(url))).catch(() => {});
});
const listFiles = () => fs.readdir(UPLOADS_DIR).then((f) => f.filter((x) => x !== '.gitkeep'));

describe('SNE-TC-1470: POST /api/uploads/product-image (#75)', () => {
  it('is admin-only', async () => {
    const customer = await createUser();
    const res = await upload(customer, REAL_PNG, 'a.png', 'image/png');
    expect(res.status).toBe(403);
  });

  it('accepts a real PNG from an admin and returns a servable url', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await upload(admin, REAL_PNG, 'photo.png', 'image/png');
    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/^\/api\/uploads\/requirements\/.+\.png$/);
    created.push(res.body.url);
  });

  it('rejects a PDF (not a browser-displayable photo) and leaves no file behind', async () => {
    const admin = await createUser({ role: 'admin' });
    const before = await listFiles();
    const res = await upload(admin, REAL_PDF, 'doc.pdf', 'application/pdf');
    expect(res.status).toBe(400);
    expect(await listFiles()).toEqual(before);
  });

  it('rejects content that does not match its extension', async () => {
    const admin = await createUser({ role: 'admin' });
    const before = await listFiles();
    const res = await upload(admin, FAKE, 'evil.png', 'image/png');
    expect(res.status).toBe(400);
    expect(await listFiles()).toEqual(before);
  });
});
