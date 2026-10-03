import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, authed } from './helpers.js';
import { makeAttachmentSigner } from '../config/supabaseStorage.js';

const url = () => `/api/uploads/requirements/${crypto.randomUUID()}.png`;
const signed = (user, u) => authed(user.token)(request(app).get(`/api/uploads/signed-url?url=${encodeURIComponent(u)}`));

const cartWithAttachment = async (user, u) =>
  authed(user.token)(request(app).post('/api/cart')).send({ type: 'custom', nameEn: 'Special part', nameHi: 'x', qty: 1, orderType: 'now', attachmentUrl: u });

const orderWithAttachment = async (user, u) =>
  (await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
    .send({ orderType: 'later', items: [{ type: 'custom', nameEn: 'Special part', qty: 1, attachmentUrl: u }] })).body;

describe('SNE-TC-1600: signing storage URLs (pure)', () => {
  const prefix = 'https://proj.supabase.co/storage/v1/object/public/requirement-attachments/';
  const fakeClient = (result) => ({ storage: { from: (bucket) => ({ createSignedUrl: async (key, ttl) => { fakeClient.last = { bucket, key, ttl }; return result; } }) } });

  it('asks the bucket for a short-lived signed URL for the object key', async () => {
    const sign = makeAttachmentSigner({ client: fakeClient({ data: { signedUrl: 'https://signed.example/x?token=1' }, error: null }), bucket: 'requirement-attachments', publicPrefix: prefix });
    expect(await sign(`${prefix}abc-123.png`)).toBe('https://signed.example/x?token=1');
    expect(fakeClient.last).toEqual({ bucket: 'requirement-attachments', key: 'abc-123.png', ttl: 300 });
  });

  it('passes local-disk URLs and non-storage URLs through unchanged, and without a client', async () => {
    const sign = makeAttachmentSigner({ client: fakeClient({ data: { signedUrl: 'never' }, error: null }), bucket: 'b', publicPrefix: prefix });
    expect(await sign('/api/uploads/requirements/a.png')).toBe('/api/uploads/requirements/a.png');
    expect(await sign('https://elsewhere.example/a.png')).toBe('https://elsewhere.example/a.png');
    const noClient = makeAttachmentSigner({ client: null, bucket: 'b', publicPrefix: prefix });
    expect(await noClient(`${prefix}a.png`)).toBe(`${prefix}a.png`);
  });

  it('surfaces a storage error instead of returning a link that would not work', async () => {
    const sign = makeAttachmentSigner({ client: fakeClient({ data: null, error: new Error('Object not found') }), bucket: 'b', publicPrefix: prefix });
    await expect(sign(`${prefix}missing.png`)).rejects.toThrow('Object not found');
  });
});

describe('SNE-TC-1601: GET /api/uploads/signed-url (#141)', () => {
  it('needs login and a real attachment URL', async () => {
    const user = await createUser();
    expect((await request(app).get(`/api/uploads/signed-url?url=${encodeURIComponent(url())}`)).status).toBe(401);
    expect((await signed(user, 'https://evil.example/x.png')).status).toBe(400);
    expect((await signed(user, '')).status).toBe(400);
  });

  it('gives the owner a link to the attachment on their cart line and on their order', async () => {
    const owner = await createUser();
    const inCart = url();
    expect((await cartWithAttachment(owner, inCart)).status).toBe(201);
    const res = await signed(owner, inCart);
    expect(res.status).toBe(200);
    expect(res.body.url).toBe(inCart);

    const onOrder = url();
    await orderWithAttachment(owner, onOrder);
    expect((await signed(owner, onOrder)).status).toBe(200);
  });

  it("refuses another customer, answering exactly as for a file that does not exist", async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const u = url();
    await orderWithAttachment(owner, u);
    const forbidden = await signed(stranger, u);
    const missing = await signed(stranger, url());
    expect(forbidden.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(forbidden.body).toEqual(missing.body);
  });

  it("lets an admin open any customer's attachment", async () => {
    const owner = await createUser();
    const admin = await createUser({ role: 'admin' });
    const u = url();
    await orderWithAttachment(owner, u);
    expect((await signed(admin, u)).status).toBe(200);
  });
});
