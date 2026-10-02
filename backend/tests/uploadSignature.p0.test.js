import { describe, it, expect } from 'vitest';
import request from 'supertest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { app, createUser } from './helpers.js';
import { matchesFileSignature } from '../utils/fileSignature.js';

const UPLOADS_DIR = path.join(process.cwd(), 'uploads', 'requirements');
const listUploadedFiles = () => fs.readdir(UPLOADS_DIR).then((files) => files.filter((f) => f !== '.gitkeep'));

// Minimal real headers for each format — not full valid files (no image/PDF
// body follows), but these are exactly the bytes matchesFileSignature()
// actually reads, so they're a true positive for "looks like a real X".
const REAL_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const REAL_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const REAL_PDF = Buffer.from('%PDF-1.4\n%fake-but-real-header\n');
const REAL_HEIC = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypheic')]);
const FAKE_SCRIPT_AS_JPEG = Buffer.from('#!/bin/sh\necho "not actually a jpeg"\n');

const upload = (user, buf, filename, contentType) =>
  request(app).post('/api/uploads/requirement').set('Authorization', `Bearer ${user.token}`).attach('file', buf, { filename, contentType });

describe('SNE-TC-1330: matchesFileSignature() unit behaviour', () => {
  it.each([
    ['.jpg', REAL_JPEG, true], ['.jpeg', REAL_JPEG, true], ['.mpo', REAL_JPEG, true],
    ['.png', REAL_PNG, true], ['.pdf', REAL_PDF, true], ['.heic', REAL_HEIC, true], ['.heif', REAL_HEIC, true],
    ['.jpg', REAL_PNG, false], ['.png', REAL_PDF, false], ['.pdf', REAL_JPEG, false], ['.heic', REAL_JPEG, false],
    ['.jpg', FAKE_SCRIPT_AS_JPEG, false],
  ])('%s with %s bytes -> %s', (ext, buf, expected) => {
    expect(matchesFileSignature(buf, ext)).toBe(expected);
  });

  it('an unrecognised extension never matches, whatever the content', () => {
    expect(matchesFileSignature(REAL_JPEG, '.exe')).toBe(false);
  });
});

describe('SNE-TC-1331: POST /api/uploads/requirement rejects content that does not match its extension (#140)', () => {
  it('accepts a real PDF named .pdf', async () => {
    const user = await createUser();
    const res = await upload(user, REAL_PDF, 'quote.pdf', 'application/pdf');
    expect(res.status).toBe(201);
    expect(res.body.url).toBeTruthy();
  });

  it('accepts a real JPEG named .jpg', async () => {
    const user = await createUser();
    const res = await upload(user, REAL_JPEG, 'photo.jpg', 'image/jpeg');
    expect(res.status).toBe(201);
  });

  it('rejects a script renamed to .jpg with a spoofed image Content-Type, even though the extension/MIME filter alone would have allowed it', async () => {
    const user = await createUser();
    const before = await listUploadedFiles();
    const res = await upload(user, FAKE_SCRIPT_AS_JPEG, 'totally-a-photo.jpg', 'image/jpeg');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/does not match/i);
    // The rejected file must not be left behind on disk.
    const after = await listUploadedFiles();
    expect(after.length).toBe(before.length);
  });

  it('rejects a PDF renamed to .png', async () => {
    const user = await createUser();
    const res = await upload(user, REAL_PDF, 'image.png', 'image/png');
    expect(res.status).toBe(400);
  });

  it('still rejects a genuinely unsupported extension before signature checking even runs', async () => {
    const user = await createUser();
    const res = await upload(user, FAKE_SCRIPT_AS_JPEG, 'malware.exe', 'application/octet-stream');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/unsupported file type/i);
  });

  it('requires authentication', async () => {
    const res = await request(app).post('/api/uploads/requirement').attach('file', REAL_JPEG, { filename: 'photo.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(401);
  });
});
