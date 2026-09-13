import { test, expect } from '@playwright/test';

// A business customer's GSTIN, once saved on their profile, should carry
// through to Checkout automatically instead of being retyped on every order,
// and an order it's applied to should be visibly identifiable afterwards as
// a business purchase. Also covers the format validation Account Settings'
// GSTIN field previously had none of at all (Checkout auto-filling an
// unvalidated saved value would otherwise silently apply ₹0 GST).

test.describe('Account Settings — GSTIN validation', () => {
  test('rejects a malformed GSTIN, accepts a valid one', async ({ page }) => {
    const testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    const testPassword = 'Password123!';
    const testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();

    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('GST User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');

    await page.goto('/account?section=profile');
    const gstInput = page.getByLabel(/GSTIN/i);
    await gstInput.fill('NOTAGSTIN');
    await gstInput.blur();
    await expect(page.getByText(/more characters needed|invalid gst format/i)).toBeVisible();

    await gstInput.fill('27AAPFU0939F1ZV');
    await gstInput.blur();
    await expect(page.getByText(/invalid gst format/i)).toHaveCount(0);

    // Save also requires country/state/city/pincode — PIN lookup fills the
    // rest, same auto-fill Checkout uses.
    await page.getByLabel(/PIN Code/i).fill('110001');
    await expect(page.getByText(/auto-filled/i)).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: /save changes/i }).click();
    await expect(page.getByText(/saved/i)).toBeVisible({ timeout: 5000 });
  });
});

test.describe('Checkout — GSTIN auto-fill from saved profile', () => {
  test('a saved profile GSTIN pre-fills and pre-applies GST at checkout; the order is badged Business afterwards', async ({ page }) => {
    const testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    const testPassword = 'Password123!';
    const testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();

    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('GST Checkout User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');

    // Save a GSTIN on the profile first.
    await page.goto('/account?section=profile');
    await page.getByLabel(/GSTIN/i).fill('27AAPFU0939F1ZV');
    await page.getByLabel(/PIN Code/i).fill('110001');
    await expect(page.getByText(/auto-filled/i)).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: /save changes/i }).click();
    await expect(page.getByText(/saved/i)).toBeVisible({ timeout: 5000 });

    // Add an item and go to Checkout.
    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    await expect(addToCartButton).toBeVisible({ timeout: 10000 });
    await addToCartButton.click({ force: true });
    await page.locator('header').getByRole('button', { name: /cart/i }).click();
    await page.getByRole('button', { name: /checkout|proceed/i }).click();
    await expect(page).toHaveURL(/.*\/checkout/);

    // GST toggle already on and the field already carries the saved GSTIN.
    await expect(page.getByText(/total with gst/i)).toBeVisible();
    await expect(page.getByLabel(/GST Number/i)).toHaveValue('27AAPFU0939F1ZV');

    // Fill the rest and place the order.
    await page.locator('input[name="name"]').first().fill('GST Checkout User');
    await page.locator('input[name="mobile"]').first().fill('9999999999');
    await page.locator('textarea[name="address"]').first().fill('123 Business Road');
    await page.getByRole('combobox').nth(1).selectOption({ label: 'Delhi' });
    const isSelect = await page.getByRole('combobox').nth(2).isVisible({ timeout: 1000 }).catch(() => false);
    if (isSelect) {
      await page.getByRole('combobox').nth(2).selectOption({ index: 1 }).catch(() => {});
    } else {
      await page.locator('input[name="city"]').first().fill('Testville').catch(() => {});
    }
    await page.locator('input[name="pincode"]').first().fill('110001');
    await page.getByRole('button', { name: /save.*review/i }).click();
    await expect(page.getByText('GSTIN').first()).toBeVisible();
    await page.getByRole('button', { name: /place order|pay/i }).click();
    await expect(page.getByText(/submitted/i)).toBeVisible({ timeout: 15000 });

    // The placed order shows up badged as a Business purchase.
    await page.goto('/orders');
    await expect(page.getByText(/business/i).first()).toBeVisible();
  });
});
