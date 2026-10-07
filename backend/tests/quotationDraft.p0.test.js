import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser } from './helpers.js';
import { Quotation } from '../models/index.js';

const setup = async () => {
  const user = await createUser();
  const admin = await createUser({ role: 'admin' });
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
    .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom part', qty: 1 }] });
  const url = `/api/orders/${res.body.id}/items/${res.body.items[0].id}/quotations`;
  return { user, admin, url, orderId: res.body.id };
};
const as = (m, url, who) => request(app)[m](url).set('Authorization', `Bearer ${who.token}`);

describe('Quotation drafts', () => {
  it('saves a draft that only staff can see and the customer cannot accept', async () => {
    const { user, admin, url } = await setup();
    const d = await as('post', url, admin).send({ quotedAmount: 100, draft: true });
    expect(d.status).toBe(201);
    expect(d.body.quotation.status).toBe('Draft');

    const staffList = await as('get', url, admin);
    expect(staffList.body.map(q => q.status)).toEqual(['Draft']);
    const customerList = await as('get', url, user);
    expect(customerList.body).toEqual([]);

    const accept = await as('post', `${url}/${d.body.quotation.id}/accept`, user);
    expect(accept.status).toBe(400);
  });

  it('saving again edits the open draft in place', async () => {
    const { admin, url } = await setup();
    const a = await as('post', url, admin).send({ quotedAmount: 100, draft: true });
    const b = await as('post', url, admin).send({ quotedAmount: 150, adminNote: 'new', draft: true });
    expect(b.body.quotation.id).toBe(a.body.quotation.id);
    expect(b.body.quotation.quotedAmount).toBe(150);
    expect(await Quotation.count({ where: { orderItemId: a.body.quotation.orderItemId } })).toBe(1);
  });

  it('a draft does not supersede the quotation the customer is looking at', async () => {
    const { user, admin, url } = await setup();
    const sent = await as('post', url, admin).send({ quotedAmount: 100 });
    await as('post', url, admin).send({ quotedAmount: 120, draft: true });
    const list = await as('get', url, user);
    expect(list.body.map(q => q.status)).toEqual(['Provided']);
    const accept = await as('post', `${url}/${sent.body.quotation.id}/accept`, user);
    expect(accept.status).toBe(200);
  });

  it('sending a draft publishes it, supersedes the previous one and logs the timeline', async () => {
    const { user, admin, url } = await setup();
    const first = await as('post', url, admin).send({ quotedAmount: 100 });
    const d = await as('post', url, admin).send({ quotedAmount: 120, draft: true });
    const send = await as('post', `${url}/${d.body.quotation.id}/send`, admin);
    expect(send.status).toBe(200);
    expect(send.body.quotation.status).toBe('Provided');
    expect(send.body.order.timeline.filter(t => t.status === 'quotation_provided').length).toBe(2);

    const list = await as('get', url, user);
    const byId = Object.fromEntries(list.body.map(q => [q.id, q.status]));
    expect(byId[first.body.quotation.id]).toBe('Superseded');
    expect(byId[d.body.quotation.id]).toBe('Provided');
  });

  it('only quotation staff can send, and a draft sends once', async () => {
    const { user, admin, url } = await setup();
    const d = await as('post', url, admin).send({ quotedAmount: 100, draft: true });
    const sendUrl = `${url}/${d.body.quotation.id}/send`;
    expect((await as('post', sendUrl, user)).status).toBe(403);
    expect((await as('post', sendUrl, admin)).status).toBe(200);
    expect((await as('post', sendUrl, admin)).status).toBe(400);
  });

  it('sending a quotation directly replaces an open draft', async () => {
    const { admin, url } = await setup();
    const d = await as('post', url, admin).send({ quotedAmount: 100, draft: true });
    const direct = await as('post', url, admin).send({ quotedAmount: 130 });
    expect(direct.body.quotation.status).toBe('Provided');
    expect((await Quotation.findByPk(d.body.quotation.id)).status).toBe('Superseded');
  });
});
