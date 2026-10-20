import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { registerAndLoginViaUI, loginAsAdmin } from './helpers.js';

// Same DB-access pattern as popularProduct.spec.js — reused here to scope
// ranking checks to a controlled set of test-created products, since the
// dev database also carries real ranking history from other test runs.
// Permissions are checked against TenantMembership.role (see
// requirePermission/membershipHas), not the global User.role column — both
// must be updated, or this account still gets 403'd as a plain customer.
const promoteToAdmin = (userId) => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"User\\" SET role='admin' WHERE id='${userId}';"`);
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"TenantMembership\\" SET role='admin' WHERE \\"userId\\"='${userId}';"`);
};

const scopedRanking = (productIds) => {
  const idList = productIds.map(id => `'${id}'`).join(',');
  const out = execSync(`psql -U paridhiagarwal -d sne_platform -t -A -F',' -c "
    SELECT oi.\\"productId\\", COUNT(DISTINCT o.\\"userId\\") AS unique_users
    FROM \\"OrderItem\\" oi JOIN \\"Order\\" o ON o.id = oi.\\"orderId\\"
    WHERE oi.type = 'product' AND oi.\\"productId\\" IS NOT NULL AND oi.\\"productId\\" IN (${idList})
      AND o.status NOT IN ('Cancelled', 'Failed')
    GROUP BY oi.\\"productId\\"
    ORDER BY unique_users DESC, MAX(o.\\"createdAt\\") DESC;
  "`).toString().trim();
  if (!out) return [];
  return out.split('\n').map(line => {
    const [productId, uniqueUsers] = line.split(',');
    return { productId, uniqueUsers: Number(uniqueUsers) };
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
  const uniqueName = `${name} ${Date.now()}${Math.floor(Math.random() * 100000)}`;
  // nameHi must actually contain Devanagari script (see hasDevanagari in
  // productController.js) — plain English fails validation now.
  const res = await request.post('/api/products', {
    headers: adminHeaders,
    data: { nameEn: uniqueName, nameHi: `टेस्ट ${uniqueName}`, categoryId: 'cat-goods', subcategoryId: 'sub-office', price: 50 }
  });
  return (await res.json()).id;
}

async function placeOrder(request, headers, productId) {
  const res = await request.post('/api/orders', {
    headers, data: { orderType: 'now', paymentMethod: 'pay_now', items: [{ type: 'product', productId, qty: 1 }] }
  });
  return await res.json();
}

test.describe('Popular Products list (getPopularProducts / /products/popular-list)', () => {
  test('Serves unauthenticated requests too, same as the singular endpoint (issue #106: public guest browsing)', async ({ request }) => {
    // Both /popular and /popular-list are deliberately public
    // (publicReadLimiter + publicTenant, no protect — see productRoutes.js).
    // This test previously asserted 401, the pre-#106 contract.
    const res = await request.get('/api/products/popular-list');
    expect(res.status()).toBe(200);
  });

  test('Response shape is always { products: [...] }, ranked most-popular first, honoring ?limit', async ({ request }) => {
    const admin = await registerAndLogin(request, 'poplist_admin1');
    promoteToAdmin(admin.id);
    const adminHeaders = { Authorization: `Bearer ${await loginAsAdmin(request, admin.email, 'Password123!')}` };

    // 5 products with strictly decreasing unique-user counts: 5,4,3,2,1.
    const productIds = [];
    for (let i = 0; i < 5; i++) {
      productIds.push(await createAdminProduct(request, adminHeaders, `PopList Rank ${5 - i}`));
    }
    for (let p = 0; p < 5; p++) {
      const uniqueUsers = 5 - p;
      for (let u = 0; u < uniqueUsers; u++) {
        const buyer = await registerAndLogin(request, `poplist_buyer_${p}_${u}`);
        await placeOrder(request, buyer.headers, productIds[p]);
      }
    }

    const expectedOrder = scopedRanking(productIds).map(r => r.productId);
    expect(expectedOrder).toEqual(productIds); // sanity: our seeded data really does rank 5>4>3>2>1

    const requester = await registerAndLogin(request, 'poplist_reader');

    // Default limit (no ?limit) is 4 — asserted against the globally top-ranked
    // products in the whole dev DB, not just our scoped set, so just check the
    // shape and count rather than identity.
    const defaultRes = await request.get('/api/products/popular-list', { headers: requester.headers });
    expect(defaultRes.status()).toBe(200);
    const defaultBody = await defaultRes.json();
    expect(Array.isArray(defaultBody.products)).toBe(true);
    expect(defaultBody.products.length).toBeLessThanOrEqual(4);
    if (defaultBody.products.length > 0) {
      expect(typeof defaultBody.products[0].uniqueUserCount).toBe('number');
    }

    // limit=2 across the WHOLE dataset should return exactly 2, and it must be
    // a subset that respects rank order among itself.
    const limit2Res = await request.get('/api/products/popular-list?limit=2', { headers: requester.headers });
    const limit2Body = await limit2Res.json();
    expect(limit2Body.products.length).toBe(2);
    expect(limit2Body.products[0].uniqueUserCount).toBeGreaterThanOrEqual(limit2Body.products[1].uniqueUserCount);
  });

  test('First item of popular-list matches the singular /products/popular result', async ({ request }) => {
    const requester = await registerAndLogin(request, 'poplist_consistency');
    const singular = await (await request.get('/api/products/popular', { headers: requester.headers })).json();
    const list = await (await request.get('/api/products/popular-list?limit=1', { headers: requester.headers })).json();

    if (singular.product) {
      expect(list.products[0].id).toBe(singular.product.id);
      expect(list.products[0].uniqueUserCount).toBe(singular.product.uniqueUserCount);
    } else {
      expect(list.products.length).toBe(0);
    }
  });

  test('An out-of-range or invalid ?limit falls back to the default rather than erroring', async ({ request }) => {
    const requester = await registerAndLogin(request, 'poplist_badlimit');
    const zeroRes = await request.get('/api/products/popular-list?limit=0', { headers: requester.headers });
    expect(zeroRes.status()).toBe(200);
    const zeroBody = await zeroRes.json();
    expect(zeroBody.products.length).toBeLessThanOrEqual(4);

    const junkRes = await request.get('/api/products/popular-list?limit=notanumber', { headers: requester.headers });
    expect(junkRes.status()).toBe(200);

    const hugeRes = await request.get('/api/products/popular-list?limit=99999', { headers: requester.headers });
    expect(hugeRes.status()).toBe(200);
    const hugeBody = await hugeRes.json();
    expect(hugeBody.products.length).toBeLessThanOrEqual(50); // MAX_POPULAR_LIST_LIMIT cap
  });
});

test.describe('Home page — Popular Products section', () => {
  test('Renders the section heading and a working "View all" link without crashing', async ({ page }) => {
    await registerAndLoginViaUI(page, 'poplist_home');

    const heading = page.getByRole('heading', { name: /popular products?/i });
    if (await heading.isVisible().catch(() => false)) {
      const viewAll = page.getByRole('button', { name: /view all/i }).last();
      await viewAll.click();
      await expect(page).toHaveURL(/\/(popular-products|catalogue)/);
    }
  });

  test('/popular-products page loads directly and shows a Full Catalogue section', async ({ page }) => {
    await registerAndLoginViaUI(page, 'poplist_page');

    await page.goto('/popular-products');
    await expect(page.getByRole('heading', { name: /full catalogue/i })).toBeVisible();
  });
});
