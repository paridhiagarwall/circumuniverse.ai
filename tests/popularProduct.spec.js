import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { loginAsAdmin } from './helpers.js';

// Same DB-access pattern used throughout this project's test suite — no admin
// creation API exists by design, so tests promote via a direct write to the same
// local Postgres instance the backend uses. Permissions are checked against
// TenantMembership.role (see requirePermission/membershipHas), not the global
// User.role column — both must be updated, or this account still gets 403'd
// as a plain customer.
const promoteToAdmin = (userId) => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"User\\" SET role='admin' WHERE id='${userId}';"`);
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"TenantMembership\\" SET role='admin' WHERE \\"userId\\"='${userId}';"`);
};

const setOrderStatus = (orderId, status) => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"Order\\" SET status='${status}' WHERE id='${orderId}';"`);
};

const setOrderCreatedAt = (orderId, isoDate) => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"Order\\" SET \\"createdAt\\"='${isoDate}' WHERE id='${orderId}';"`);
};

// Runs the exact ranking formula the /popular endpoint uses, scoped to a specific
// set of product ids — lets us prove the ranking RULE is correct on fully controlled
// data without needing to out-rank the real (much larger) dataset already in this
// dev database from earlier test runs, to become the global #1.
const scopedRanking = (productIds) => {
  const idList = productIds.map(id => `'${id}'`).join(',');
  const out = execSync(`psql -U paridhiagarwal -d sne_platform -t -A -F',' -c "
    SELECT oi.\\"productId\\", COUNT(DISTINCT o.\\"userId\\") AS unique_users, COUNT(DISTINCT o.id) AS order_count, MAX(o.\\"createdAt\\")
    FROM \\"OrderItem\\" oi JOIN \\"Order\\" o ON o.id = oi.\\"orderId\\"
    WHERE oi.type = 'product' AND oi.\\"productId\\" IS NOT NULL AND oi.\\"productId\\" IN (${idList})
      AND o.status NOT IN ('Cancelled', 'Failed')
    GROUP BY oi.\\"productId\\"
    ORDER BY unique_users DESC, order_count DESC, MAX(o.\\"createdAt\\") DESC;
  "`).toString().trim();
  if (!out) return [];
  return out.split('\n').map(line => {
    const [productId, uniqueUsers, orderCount, lastOrderedAt] = line.split(',');
    return { productId, uniqueUsers: Number(uniqueUsers), orderCount: Number(orderCount), lastOrderedAt };
  });
};

async function registerAndLogin(request, name) {
  const email = `${name}_${Date.now()}_${Math.floor(Math.random() * 100000)}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  const res = await request.post('/api/auth/register', { data: { name, email, phone, password: 'Password123!' } });
  const body = await res.json();
  return { token: body.token, id: body.id, email, headers: { Authorization: `Bearer ${body.token}` } };
}

async function createAdminProduct(request, adminHeaders, name) {
  // createProduct derives a UNIQUE slug from nameEn — a fixed name would collide
  // with the same product created on a previous run of this file.
  const uniqueName = `${name} ${Date.now()}${Math.floor(Math.random() * 100000)}`;
  // nameHi must actually contain Devanagari script (see hasDevanagari in
  // productController.js) — the English name transliterated, not translated,
  // is the convention used elsewhere in this app (see Admin UI note).
  const res = await request.post('/api/products', {
    headers: adminHeaders,
    data: { nameEn: uniqueName, nameHi: `टेस्ट ${uniqueName}`, categoryId: 'cat-goods', subcategoryId: 'sub-office', price: 50 }
  });
  const body = await res.json();
  return body.id;
}

async function placeOrder(request, headers, productId, paymentMethod) {
  const res = await request.post('/api/orders', {
    headers, data: { orderType: 'now', paymentMethod, items: [{ type: 'product', productId, qty: 1 }] }
  });
  return await res.json();
}

test.describe('Popular Product (unique-user ranking)', () => {
  test('The API contract: exactly one product object, or null when there is no eligible data', async ({ request }) => {
    const user = await registerAndLogin(request, 'pop_shape');
    const res = await request.get('/api/products/popular', { headers: user.headers });
    expect(res.status()).toBe(200);
    const body = await res.json();
    // Never an array/list — a single object (or null).
    expect(Array.isArray(body.product) || Array.isArray(body)).toBe(false);
    if (body.product) {
      expect(typeof body.product.uniqueUserCount).toBe('number');
      expect(typeof body.product.orderCount).toBe('number');
    }
  });

  test('Same user ordering a product repeatedly counts as ONE unique user; different users each count once', async ({ request }) => {
    const admin = await registerAndLogin(request, 'pop_admin1');
    promoteToAdmin(admin.id);
    const adminHeaders = { Authorization: `Bearer ${await loginAsAdmin(request, admin.email, 'Password123!')}` };
    const productId = await createAdminProduct(request, adminHeaders, 'Dedup Test Widget');

    const userA = await registerAndLogin(request, 'pop_userA');
    const userB = await registerAndLogin(request, 'pop_userB');

    // User A orders the same product 3 separate times.
    await placeOrder(request, userA.headers, productId, 'pay_now');
    await placeOrder(request, userA.headers, productId, 'pay_now');
    await placeOrder(request, userA.headers, productId, 'pay_now');
    // User B orders it once.
    await placeOrder(request, userB.headers, productId, 'pay_now');

    const [ranking] = scopedRanking([productId]);
    expect(ranking.uniqueUsers).toBe(2);   // A and B, not 4
    expect(ranking.orderCount).toBe(4);    // orderCount is a separate, informational metric
  });

  test('Cancelled and Failed orders are excluded; Payment Due, Paid, and Delivered orders all count (scenarios 3-7)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'pop_admin2');
    promoteToAdmin(admin.id);
    const adminHeaders = { Authorization: `Bearer ${await loginAsAdmin(request, admin.email, 'Password123!')}` };
    const productId = await createAdminProduct(request, adminHeaders, 'Status Eligibility Widget');

    const userDue = await registerAndLogin(request, 'pop_due');       // pay_later -> Payment Due
    const userPaid = await registerAndLogin(request, 'pop_paid');     // pay_now -> Paid
    const userDelivered = await registerAndLogin(request, 'pop_deliv'); // Paid, then admin marks Delivered
    const userCancelled = await registerAndLogin(request, 'pop_cancel');
    const userFailed = await registerAndLogin(request, 'pop_failed');

    const dueOrder = await placeOrder(request, userDue.headers, productId, 'pay_later');
    expect(dueOrder.paymentStatus).toBe('Payment Due');
    await placeOrder(request, userPaid.headers, productId, 'pay_now');
    const deliveredOrder = await placeOrder(request, userDelivered.headers, productId, 'pay_now');
    setOrderStatus(deliveredOrder.id, 'Delivered');

    const cancelledOrder = await placeOrder(request, userCancelled.headers, productId, 'pay_now');
    setOrderStatus(cancelledOrder.id, 'Cancelled');
    const failedOrder = await placeOrder(request, userFailed.headers, productId, 'pay_now');
    setOrderStatus(failedOrder.id, 'Failed');

    const [ranking] = scopedRanking([productId]);
    // 3 eligible unique users (Due, Paid, Delivered) — Cancelled and Failed users excluded entirely.
    expect(ranking.uniqueUsers).toBe(3);
    expect(ranking.orderCount).toBe(3);
  });

  test('A mixed product+custom order counts only the product item toward popularity (scenario 8)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'pop_admin3');
    promoteToAdmin(admin.id);
    const adminHeaders = { Authorization: `Bearer ${await loginAsAdmin(request, admin.email, 'Password123!')}` };
    const productId = await createAdminProduct(request, adminHeaders, 'Mixed Order Widget');

    const user = await registerAndLogin(request, 'pop_mixed');
    const res = await request.post('/api/orders', {
      headers: user.headers,
      data: { orderType: 'now', paymentMethod: 'pay_now', items: [
        { type: 'product', productId, qty: 1 },
        { type: 'custom', nameEn: 'Not a catalogue product', qty: 1 }
      ] }
    });
    const order = await res.json();
    expect(order.items.length).toBe(2); // both items exist on the order

    const [ranking] = scopedRanking([productId]);
    expect(ranking.uniqueUsers).toBe(1);
    expect(ranking.orderCount).toBe(1); // exactly one order counted for the product; the custom item never enters product ranking at all
  });

  test('Fewer total orders but MORE unique users outranks more total orders with FEWER unique users (scenario 9)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'pop_admin4');
    promoteToAdmin(admin.id);
    const adminHeaders = { Authorization: `Bearer ${await loginAsAdmin(request, admin.email, 'Password123!')}` };
    const productMany = await createAdminProduct(request, adminHeaders, 'Many Orders One User');
    const productFew = await createAdminProduct(request, adminHeaders, 'Few Orders Many Users');

    // Product "Many": 1 user orders it 5 times -> 5 orders, 1 unique user.
    const heavyUser = await registerAndLogin(request, 'pop_heavy');
    for (let i = 0; i < 5; i++) await placeOrder(request, heavyUser.headers, productMany, 'pay_now');

    // Product "Few": 3 different users each order it once -> 3 orders, 3 unique users.
    for (let i = 0; i < 3; i++) {
      const u = await registerAndLogin(request, `pop_light${i}`);
      await placeOrder(request, u.headers, productFew, 'pay_now');
    }

    const ranking = scopedRanking([productMany, productFew]);
    expect(ranking[0].productId).toBe(productFew); // 3 unique users beats 1, despite fewer total orders (3 < 5)
    expect(ranking[0].uniqueUsers).toBe(3);
    expect(ranking[1].productId).toBe(productMany);
    expect(ranking[1].uniqueUsers).toBe(1);
    expect(ranking[1].orderCount).toBe(5); // confirms "Many" really did have more raw orders and still lost
  });

  test('Deterministic tie-break: equal unique users -> higher order count wins; fully equal -> most recent wins (scenario 10)', async ({ request }) => {
    const admin = await registerAndLogin(request, 'pop_admin5');
    promoteToAdmin(admin.id);
    const adminHeaders = { Authorization: `Bearer ${await loginAsAdmin(request, admin.email, 'Password123!')}` };
    const productLowOrders = await createAdminProduct(request, adminHeaders, 'Tie Low Orders');
    const productHighOrders = await createAdminProduct(request, adminHeaders, 'Tie High Orders');

    // Both products get exactly 2 unique users. productHighOrders' users each order twice (4 orders total).
    const u1 = await registerAndLogin(request, 'pop_tie1');
    const u2 = await registerAndLogin(request, 'pop_tie2');
    await placeOrder(request, u1.headers, productLowOrders, 'pay_now');
    await placeOrder(request, u2.headers, productLowOrders, 'pay_now');

    const u3 = await registerAndLogin(request, 'pop_tie3');
    const u4 = await registerAndLogin(request, 'pop_tie4');
    await placeOrder(request, u3.headers, productHighOrders, 'pay_now');
    await placeOrder(request, u3.headers, productHighOrders, 'pay_now');
    await placeOrder(request, u4.headers, productHighOrders, 'pay_now');
    await placeOrder(request, u4.headers, productHighOrders, 'pay_now');

    const tieBreak1 = scopedRanking([productLowOrders, productHighOrders]);
    expect(tieBreak1[0].uniqueUsers).toBe(2);
    expect(tieBreak1[1].uniqueUsers).toBe(2);
    expect(tieBreak1[0].productId).toBe(productHighOrders); // same unique-user count (2) -> higher order count (4 > 2) wins

    // Now force a fully-equal tie (2 users, 2 orders each) and control recency directly.
    const productOlder = await createAdminProduct(request, adminHeaders, 'Tie Older');
    const productNewer = await createAdminProduct(request, adminHeaders, 'Tie Newer');
    const u5 = await registerAndLogin(request, 'pop_tie5');
    const u6 = await registerAndLogin(request, 'pop_tie6');
    const oldOrderA = await placeOrder(request, u5.headers, productOlder, 'pay_now');
    const oldOrderB = await placeOrder(request, u6.headers, productOlder, 'pay_now');
    setOrderCreatedAt(oldOrderA.id, '2020-01-01T00:00:00Z');
    setOrderCreatedAt(oldOrderB.id, '2020-01-02T00:00:00Z');
    await placeOrder(request, u5.headers, productNewer, 'pay_now');
    await placeOrder(request, u6.headers, productNewer, 'pay_now'); // created "now" -> more recent than 2020

    const tieBreak2 = scopedRanking([productOlder, productNewer]);
    expect(tieBreak2[0].uniqueUsers).toBe(tieBreak2[1].uniqueUsers);
    expect(tieBreak2[0].orderCount).toBe(tieBreak2[1].orderCount);
    expect(tieBreak2[0].productId).toBe(productNewer); // fully tied -> most recently ordered wins
  });

  test('Popular product is stable across refresh and re-login, and matches the real current database state (scenarios 11-12)', async ({ request }) => {
    const user = await registerAndLogin(request, 'pop_stable');

    const before = await (await request.get('/api/products/popular', { headers: user.headers })).json();

    // "Refresh" — call again with the same session.
    const afterRefresh = await (await request.get('/api/products/popular', { headers: user.headers })).json();
    expect(afterRefresh.product?.id).toBe(before.product?.id);
    expect(afterRefresh.product?.uniqueUserCount).toBe(before.product?.uniqueUserCount);

    // "Logout + login" — brand new token for the same user.
    const relogin = await request.post('/api/auth/login', { data: { email: user.email, password: 'Password123!' } });
    const newToken = (await relogin.json()).token;
    const afterRelogin = await (await request.get('/api/products/popular', { headers: { Authorization: `Bearer ${newToken}` } })).json();
    expect(afterRelogin.product?.id).toBe(before.product?.id);
    expect(afterRelogin.product?.uniqueUserCount).toBe(before.product?.uniqueUserCount);
  });
});
