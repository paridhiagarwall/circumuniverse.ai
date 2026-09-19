import { test, expect } from '@playwright/test';
import { registerAndLoginViaUI } from './helpers.js';

test.describe('Invoice page actions', () => {
  test('Print button opens the browser print dialog (Save as PDF lives there); there is no separate, non-functional Download button', async ({ page, request }) => {
    await registerAndLoginViaUI(page, 'inv_user');

    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };
    const products = await (await request.get('/api/products?pageSize=1', { headers })).json();
    const productId = products.products[0].id;

    const orderRes = await request.post('/api/orders', {
      headers,
      data: { orderType: 'now', paymentMethod: 'pay_now', items: [
        { type: 'product', productId, qty: 1 }
      ] }
    });
    const order = await orderRes.json();
    expect(order.id).toBeTruthy();

    await page.goto(`/invoice/${order.id}`);
    await expect(page.getByText(order.id)).toBeVisible();

    // The old Download button had no onClick at all — it must be gone, not
    // just relabelled.
    await expect(page.getByRole('button', { name: /download/i })).toHaveCount(0);

    const printButton = page.getByRole('button', { name: /print/i });
    await expect(printButton).toBeVisible();

    let printCalled = false;
    await page.exposeFunction('__reportPrintCalled', () => { printCalled = true; });
    await page.evaluate(() => {
      window.print = () => window.__reportPrintCalled();
    });
    await printButton.click();
    await expect.poll(() => printCalled).toBe(true);
  });
});
