import { test, expect } from '@playwright/test';

// Three buttons found with no onClick handler at all during an audit that
// followed the Invoice Print/Download fix (same class of bug): each either
// now does something real, or was removed because there was nothing real to
// wire it to.

async function registerAndLoginViaUI(page, prefix) {
  const email = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  await page.goto('/auth');
  await page.getByRole('button', { name: /^Register$/i }).click();
  await page.getByLabel(/full name/i).fill('Dead Button User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/mobile number/i).fill(phone);
  await page.getByLabel(/^password$/i).fill('Password123!');
  await page.getByLabel(/confirm password/i).fill('Password123!');
  await page.getByRole('button', { name: /^Register$/i }).click();
  await page.getByLabel(/verification code/i).fill('0000');
  await page.getByRole('button', { name: /verify email/i }).click();
  await expect(page).toHaveURL('http://localhost:5173/');
}

test.describe('Dead-button audit fixes', () => {
  test('Order Details "Contact Support" navigates to Help (was a no-op button)', async ({ page, request }) => {
    await registerAndLoginViaUI(page, 'deadbtn_order');
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };
    const products = await (await request.get('/api/products?pageSize=1', { headers })).json();
    const productId = products.products[0].id;
    const order = await (await request.post('/api/orders', { headers, data: { orderType: 'now', paymentMethod: 'pay_now', items: [{ type: 'product', productId, qty: 1 }] } })).json();

    await page.goto(`/order/${order.id}`);
    await page.getByRole('button', { name: /contact support/i }).click();
    await expect(page).toHaveURL(/\/help$/);
  });

  test('Change Password no longer shows the dead "Forgot Password? Reset via OTP" button (real reset flow already lives on /auth)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'deadbtn_pw');
    await page.goto('/account?section=password');
    await expect(page.getByRole('heading', { name: /change password/i })).toBeVisible();
    await expect(page.getByText(/reset via otp/i)).toHaveCount(0);
  });

  test('Product Details no longer shows a non-functional "Request a Sample" button; Add to Cart still works', async ({ page, request }) => {
    await registerAndLoginViaUI(page, 'deadbtn_sample');
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const headers = { Authorization: `Bearer ${token}` };
    const products = await (await request.get('/api/products?pageSize=1', { headers })).json();
    const productId = products.products[0].id;

    await page.goto(`/product/${productId}`);
    await expect(page.getByRole('button', { name: /request a sample/i })).toHaveCount(0);
    await page.getByRole('button', { name: /add to cart/i }).click();
    // The transient "Added to Cart" button label is gone — feedback is now
    // the persistent in-cart banner ("N unit added to your cart") plus the
    // qty stepper that replaces the Add to Cart button itself.
    await expect(page.getByText(/added to your cart/i)).toBeVisible();
  });
});
