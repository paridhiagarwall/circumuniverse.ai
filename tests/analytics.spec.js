import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { getISTDateString } from '../src/lib/dateFormat.js';

const setOrderCreatedAt = (orderId, isoDate) => {
  execSync(`psql -U paridhiagarwal -d sne_platform -c "UPDATE \\"Order\\" SET \\"createdAt\\"='${isoDate}' WHERE id='${orderId}';"`);
};

async function registerAndLoginViaUI(page, prefix) {
  const email = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  await page.goto('/auth');
  await page.getByRole('button', { name: /^Register$/i }).click();
  await page.getByLabel(/full name/i).fill('Analytics User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/mobile number/i).fill(phone);
  await page.getByLabel(/^password$/i).fill('Password123!');
  await page.getByLabel(/confirm password/i).fill('Password123!');
  await page.getByRole('button', { name: /^Register$/i }).click();
  await page.getByLabel(/verification code/i).fill('0000');
  await page.getByRole('button', { name: /verify email/i }).click();
  await expect(page).toHaveURL('http://localhost:5173/');
}

// StatCard renders as <div>{icon}<div>{value}</div><div>{label}</div></div> —
// read the whole card's innerText and pull the leading number out of it,
// rather than guessing exact whitespace/line-break layout between value and
// label nodes.
async function statCardValue(page, label) {
  const card = page.getByText(label, { exact: true }).locator('xpath=..');
  const text = (await card.innerText()).trim();
  const match = text.match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

test.describe('Analytics dashboard — date range filtering', () => {
  test('All Time vs This Month actually change Total Orders (period buttons were previously dead — bug fix regression)', async ({ page, request }) => {
    await registerAndLoginViaUI(page, 'ana_period');
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };

    const products = await (await request.get('/api/products?pageSize=1', { headers })).json();
    const productId = products.products[0].id;

    // One order now, one backdated to a year ago — well outside "This Month".
    await request.post('/api/orders', { headers, data: { orderType: 'now', paymentMethod: 'pay_now', items: [{ type: 'product', productId, qty: 1 }] } });
    const oldOrder = await (await request.post('/api/orders', { headers, data: { orderType: 'now', paymentMethod: 'pay_now', items: [{ type: 'product', productId, qty: 1 }] } })).json();
    setOrderCreatedAt(oldOrder.id, '2020-01-01T00:00:00Z');

    await page.goto('/analytics');
    await expect(page.getByRole('button', { name: /^All Time$/i })).toBeVisible();

    // "All Time" (default) must include both.
    await expect.poll(() => statCardValue(page, 'Total Orders')).toBe(2);

    await page.getByRole('button', { name: /^This Month$/i }).click();
    // Only the recent order falls in "This Month" — Total Orders drops to 1.
    await expect.poll(() => statCardValue(page, 'Total Orders'), { timeout: 10000 }).toBe(1);
  });

  test('Custom range date inputs cap at today (no future date selectable) and filter results', async ({ page, request }) => {
    await registerAndLoginViaUI(page, 'ana_custom');
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };
    const products = await (await request.get('/api/products?pageSize=1', { headers })).json();
    const productId = products.products[0].id;

    const order = await (await request.post('/api/orders', { headers, data: { orderType: 'now', paymentMethod: 'pay_now', items: [{ type: 'product', productId, qty: 1 }] } })).json();
    setOrderCreatedAt(order.id, '2024-06-15T10:00:00Z');

    await page.goto('/analytics');
    await page.getByRole('button', { name: /^Custom$/i }).click();

    const todayStr = getISTDateString();
    await expect(page.getByLabel('From', { exact: true })).toHaveAttribute('max', todayStr);
    await expect(page.getByLabel('To', { exact: true })).toHaveAttribute('max', todayStr);

    // A range that excludes the backdated order -> 0 orders.
    await page.getByLabel('From', { exact: true }).fill('2025-01-01');
    await page.getByLabel('To', { exact: true }).fill(todayStr);
    await expect.poll(() => statCardValue(page, 'Total Orders'), { timeout: 10000 }).toBe(0);

    // A range that includes it -> 1 order.
    await page.getByLabel('From', { exact: true }).fill('2024-01-01');
    await page.getByLabel('To', { exact: true }).fill('2024-12-31');
    await expect.poll(() => statCardValue(page, 'Total Orders'), { timeout: 10000 }).toBe(1);
  });
});
