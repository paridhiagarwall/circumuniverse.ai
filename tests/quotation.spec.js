import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';

// There's no admin-provisioning endpoint in the app (by design — no admin UI/role
// management this phase), so tests promote a freshly-registered user to admin the
// same way manual verification did throughout this project: a direct DB write against
// the same local Postgres instance the backend uses. No new dependency needed — psql
// is already relied on throughout this project's tooling.
const promoteToAdmin = (userId) => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"User\\" SET role='admin' WHERE id='${userId}';"`);
};

async function registerAndGetTokenAndId(request, name) {
  const email = `${name}_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  const res = await request.post('/api/auth/register', {
    data: { name, email, phone, password: 'Password123!' }
  });
  const body = await res.json();
  return { token: body.token, id: body.id, email };
}

test.describe('Admin Quotation Feature', () => {
  test('Full lifecycle: quote -> accept -> pay, correct amounts, survives refresh + relogin (scenarios 1-11)', async ({ request, page }) => {
    const customer = await registerAndGetTokenAndId(request, 'quo_cust');
    const admin = await registerAndGetTokenAndId(request, 'quo_admin');
    promoteToAdmin(admin.id);
    const adminLogin = await request.post('/api/auth/login', { data: { email: admin.email, password: 'Password123!' } });
    const adminToken = (await adminLogin.json()).token;

    const custHeaders = { Authorization: `Bearer ${customer.token}` };
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    // Customer creates a pure custom order -> Pending Quotation, nothing payable yet.
    const orderRes = await request.post('/api/orders', {
      headers: custHeaders,
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom Bracket', qty: 3 }] }
    });
    expect(orderRes.status()).toBe(201);
    const order = await orderRes.json();
    expect(order.paymentStatus).toBe('Pending Quotation');
    const itemId = order.items[0].id;

    // 1. Admin creates quotation
    const quoteRes = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, {
      headers: adminHeaders, data: { quotedAmount: 1000, adminNote: '3-day fabrication' }
    });
    expect(quoteRes.status()).toBe(201);
    const { quotation } = await quoteRes.json();
    expect(quotation.version).toBe(1);
    expect(quotation.status).toBe('Provided');

    // 2. Customer sees the quotation
    const historyRes = await request.get(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: custHeaders });
    const history = await historyRes.json();
    expect(history.length).toBe(1);
    expect(history[0].quotedAmount).toBe(1000);

    // 3+4. Customer accepts -> OrderItem.price updated
    const acceptRes = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${quotation.id}/accept`, { headers: custHeaders });
    expect(acceptRes.status()).toBe(200);
    const accepted = await acceptRes.json();
    expect(accepted.order.items[0].price).toBe(1000);

    // 5+6+7. Order becomes Payment Due, final amount = unit price x qty (Q6), GST via
    // the existing pipeline (no GST here since applyGst wasn't set — verifies existing
    // behavior is untouched, not a new quotation-specific GST rule).
    expect(accepted.order.paymentStatus).toBe('Payment Due');
    expect(accepted.order.total).toBe(3000); // 1000 * 3
    expect(accepted.order.gstAmount).toBe(0);
    expect(accepted.order.paymentEligible).toBe(true);

    // 8+9. Customer pays via the new endpoint; DB reflects it
    const payRes = await request.post(`/api/orders/${order.id}/pay`, { headers: custHeaders, data: { paymentMethod: 'pay_now' } });
    expect(payRes.status()).toBe(200);
    const paid = await payRes.json();
    expect(paid.paymentStatus).toBe('Paid');
    expect(paid.advance).toBe(3000);

    // 10+11. Refresh and re-login both show the same persisted state
    const refetch = await request.get(`/api/orders/${order.id}`, { headers: custHeaders });
    const refetched = await refetch.json();
    expect(refetched.paymentStatus).toBe('Paid');
    expect(refetched.total).toBe(3000);

    const relogin = await request.post('/api/auth/login', { data: { email: customer.email, password: 'Password123!' } });
    const relToken = (await relogin.json()).token;
    const afterRelogin = await request.get(`/api/orders/${order.id}`, { headers: { Authorization: `Bearer ${relToken}` } });
    const afterReloginBody = await afterRelogin.json();
    expect(afterReloginBody.paymentStatus).toBe('Paid');
    expect(afterReloginBody.total).toBe(3000);

    // Timeline reflects the full real lifecycle, not just frontend events
    const labels = afterReloginBody.timeline.map(t => t.label);
    expect(labels).toEqual(expect.arrayContaining([
      'Requirement Received', 'Quotation Provided', 'Quotation Accepted', 'Payment Initiated', 'Payment Paid'
    ]));
  });

  test('Reject -> admin revises -> previous quotation stays in history (scenarios 12-14)', async ({ request }) => {
    const customer = await registerAndGetTokenAndId(request, 'quo_rej_cust');
    const admin = await registerAndGetTokenAndId(request, 'quo_rej_admin');
    promoteToAdmin(admin.id);
    const adminLogin = await request.post('/api/auth/login', { data: { email: admin.email, password: 'Password123!' } });
    const adminToken = (await adminLogin.json()).token;
    const custHeaders = { Authorization: `Bearer ${customer.token}` };
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    const orderRes = await request.post('/api/orders', {
      headers: custHeaders, data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Reject Test', qty: 1 }] }
    });
    const order = await orderRes.json();
    const itemId = order.items[0].id;

    const q1Res = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: adminHeaders, data: { quotedAmount: 500 } });
    const q1 = (await q1Res.json()).quotation;

    const rejectRes = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${q1.id}/reject`, { headers: custHeaders });
    expect(rejectRes.status()).toBe(200);
    expect((await rejectRes.json()).order.paymentStatus).toBe('Pending Quotation');

    const q2Res = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: adminHeaders, data: { quotedAmount: 400 } });
    expect(q2Res.status()).toBe(201);
    const q2 = (await q2Res.json()).quotation;
    expect(q2.version).toBe(2);

    // 14. Previous (rejected) quotation is preserved, not deleted/overwritten
    const historyRes = await request.get(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: adminHeaders });
    const history = await historyRes.json();
    expect(history.length).toBe(2);
    const v1 = history.find(q => q.version === 1);
    const v2 = history.find(q => q.version === 2);
    expect(v1.status).toBe('Rejected');
    expect(v1.quotedAmount).toBe(500);
    expect(v2.status).toBe('Provided');
    expect(v2.quotedAmount).toBe(400);
  });

  test('Accepted quotation cannot be revised or re-accepted/rejected (scenario 15)', async ({ request }) => {
    const customer = await registerAndGetTokenAndId(request, 'quo_lock_cust');
    const admin = await registerAndGetTokenAndId(request, 'quo_lock_admin');
    promoteToAdmin(admin.id);
    const adminLogin = await request.post('/api/auth/login', { data: { email: admin.email, password: 'Password123!' } });
    const adminToken = (await adminLogin.json()).token;
    const custHeaders = { Authorization: `Bearer ${customer.token}` };
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    const orderRes = await request.post('/api/orders', {
      headers: custHeaders, data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Lock Test', qty: 1 }] }
    });
    const order = await orderRes.json();
    const itemId = order.items[0].id;

    const qRes = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: adminHeaders, data: { quotedAmount: 250 } });
    const q = (await qRes.json()).quotation;
    await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${q.id}/accept`, { headers: custHeaders });

    const reviseAttempt = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: adminHeaders, data: { quotedAmount: 999 } });
    expect(reviseAttempt.status()).toBe(400);

    const reRejectAttempt = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${q.id}/reject`, { headers: custHeaders });
    expect(reRejectAttempt.status()).toBe(400);
  });

  test('Expired quotation cannot be accepted (scenario 16)', async ({ request }) => {
    const customer = await registerAndGetTokenAndId(request, 'quo_exp_cust');
    const admin = await registerAndGetTokenAndId(request, 'quo_exp_admin');
    promoteToAdmin(admin.id);
    const adminLogin = await request.post('/api/auth/login', { data: { email: admin.email, password: 'Password123!' } });
    const adminToken = (await adminLogin.json()).token;
    const custHeaders = { Authorization: `Bearer ${customer.token}` };
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    const orderRes = await request.post('/api/orders', {
      headers: custHeaders, data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Expiry Test', qty: 1 }] }
    });
    const order = await orderRes.json();
    const itemId = order.items[0].id;

    const qRes = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: adminHeaders, data: { quotedAmount: 777 } });
    const q = (await qRes.json()).quotation;

    // Simulate the 7-day validity window having passed (test-only DB write).
    execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"Quotation\\" SET \\"expiresAt\\" = NOW() - INTERVAL '1 day' WHERE id='${q.id}';"`);

    const acceptAttempt = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${q.id}/accept`, { headers: custHeaders });
    expect(acceptAttempt.status()).toBe(400);

    const check = await request.get(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: custHeaders });
    const [latest] = await check.json();
    expect(latest.status).toBe('Expired');
  });

  test('Mixed product + custom order calculates the combined total correctly (scenario 17)', async ({ request }) => {
    const customer = await registerAndGetTokenAndId(request, 'quo_mix_cust');
    const admin = await registerAndGetTokenAndId(request, 'quo_mix_admin');
    promoteToAdmin(admin.id);
    const adminLogin = await request.post('/api/auth/login', { data: { email: admin.email, password: 'Password123!' } });
    const adminToken = (await adminLogin.json()).token;
    const custHeaders = { Authorization: `Bearer ${customer.token}` };
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    const products = await (await request.get('/api/products', { headers: custHeaders })).json();
    const product = products.products[0];

    const orderRes = await request.post('/api/orders', {
      headers: custHeaders,
      data: { orderType: 'now', items: [
        { type: 'product', productId: product.id, qty: 1 },
        { type: 'custom', nameEn: 'Mixed Custom', qty: 2 }
      ] }
    });
    const order = await orderRes.json();
    expect(order.total).toBe(product.price); // custom item contributes ₹0 until quoted
    expect(order.paymentEligible).toBe(false); // must NOT be payment-ready yet (Q5)

    // Confirm /pay is hard-blocked even though the priced portion alone is > 0
    const earlyPay = await request.post(`/api/orders/${order.id}/pay`, { headers: custHeaders, data: { paymentMethod: 'pay_now' } });
    expect(earlyPay.status()).toBe(400);
    expect((await earlyPay.json()).reason).toBe('unresolved_quotation');

    const customItem = order.items.find(i => i.type === 'custom');
    const qRes = await request.post(`/api/orders/${order.id}/items/${customItem.id}/quotations`, { headers: adminHeaders, data: { quotedAmount: 100 } });
    const q = (await qRes.json()).quotation;
    const acceptRes = await request.post(`/api/orders/${order.id}/items/${customItem.id}/quotations/${q.id}/accept`, { headers: custHeaders });
    const accepted = (await acceptRes.json()).order;

    expect(accepted.total).toBe(product.price + 100 * 2); // priced product + (unit x qty) quoted custom
    expect(accepted.paymentEligible).toBe(true);
  });

  test('RBAC: non-admin cannot quote, customers cannot see each other\'s quotations, admin cannot accept/reject (scenarios 18-20)', async ({ request }) => {
    const customerA = await registerAndGetTokenAndId(request, 'quo_rbac_a');
    const customerB = await registerAndGetTokenAndId(request, 'quo_rbac_b');
    const admin = await registerAndGetTokenAndId(request, 'quo_rbac_admin');
    promoteToAdmin(admin.id);
    const adminLogin = await request.post('/api/auth/login', { data: { email: admin.email, password: 'Password123!' } });
    const adminToken = (await adminLogin.json()).token;
    const headersA = { Authorization: `Bearer ${customerA.token}` };
    const headersB = { Authorization: `Bearer ${customerB.token}` };
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    const orderRes = await request.post('/api/orders', {
      headers: headersA, data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'RBAC Test', qty: 1 }] }
    });
    const order = await orderRes.json();
    const itemId = order.items[0].id;

    // 18. Non-admin cannot create a quotation
    const custQuoteAttempt = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: headersA, data: { quotedAmount: 100 } });
    expect(custQuoteAttempt.status()).toBe(403);

    const qRes = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: adminHeaders, data: { quotedAmount: 500 } });
    const q = (await qRes.json()).quotation;

    // 19. Customer B cannot see customer A's quotation
    const bViewAttempt = await request.get(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: headersB });
    expect(bViewAttempt.status()).toBe(403);
    const bAcceptAttempt = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${q.id}/accept`, { headers: headersB });
    expect(bAcceptAttempt.status()).toBe(403);

    // 20. Admin cannot accept/reject on the customer's behalf
    const adminAcceptAttempt = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${q.id}/accept`, { headers: adminHeaders });
    expect(adminAcceptAttempt.status()).toBe(403);
    const adminRejectAttempt = await request.post(`/api/orders/${order.id}/items/${itemId}/quotations/${q.id}/reject`, { headers: adminHeaders });
    expect(adminRejectAttempt.status()).toBe(403);

    // Admin CAN view (read-only), unlike customer B
    const adminViewOk = await request.get(`/api/orders/${order.id}/items/${itemId}/quotations`, { headers: adminHeaders });
    expect(adminViewOk.status()).toBe(200);
  });
});
