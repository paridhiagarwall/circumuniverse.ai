import { test, expect } from '@playwright/test';

test.describe('Orders Flow', () => {
  let testEmail;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
    // Quick register & login
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Orders User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    
    await expect(page).toHaveURL('http://localhost:5173/');
    
    // Seed an order by going through checkout
    await page.goto('/catalogue');
    const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
    if (await addToCartButton.isVisible()) {
      await addToCartButton.click();
      await page.goto('/cart');
      const checkoutButton = page.getByRole('button', { name: /checkout|proceed/i });
      if (await checkoutButton.isVisible()) {
        await checkoutButton.click();
        
        const addressInput = page.getByLabel(/address/i).or(page.getByPlaceholder(/enter.*address/i));
        if (await addressInput.isVisible()) await addressInput.fill('123 Order St');
        
        const placeOrderButton = page.getByRole('button', { name: /place order|pay/i });
        if (await placeOrderButton.isVisible()) await placeOrderButton.click();
        
        // Wait for it to process
        await page.waitForTimeout(2000);
      }
    }
  });

  test('View Orders List (SNE-TC-0476, SNE-TC-0477)', async ({ page }) => {
    // Navigate to Orders (might be in TopBar or Account menu)
    // If there is an Orders link, click it. Otherwise go directly.
    await page.goto('/orders');
    
    // Ensure "My Orders" heading is visible
    await expect(page.getByRole('heading', { name: /my orders/i })).toBeVisible();
    
    // Ensure the order we just placed is in the list
    // Look for an order ID or a status like "Pending" or "Confirmed"
    const orderCard = page.locator('.bg-white.rounded-xl').first(); // Adjust selector as needed
    await expect(orderCard).toBeVisible();
    await expect(orderCard.getByText(/pending|processing|confirmed/i).first()).toBeVisible();
  });

  test('Order Details and Navigation (SNE-TC-0491, SNE-TC-0492)', async ({ page }) => {
    await page.goto('/orders');
    
    // Click on the first order to view details
    // Could be a link wrapping the order or a "View Details" button
    const viewDetailsButton = page.getByRole('button', { name: /view details/i }).first()
      .or(page.locator('a[href^="/orders/"]').first());
      
    if (await viewDetailsButton.isVisible()) {
      await viewDetailsButton.click();
      
      // Ensure we navigated to order details
      await expect(page).toHaveURL(/.*\/orders\/.+/);
      
      // Verify Order Details elements
      await expect(page.getByText(/order id/i)).toBeVisible();
      await expect(page.getByText(/delivery address/i)).toBeVisible();
      
      // Navigate back to Orders list
      const backButton = page.getByRole('button', { name: /back/i }).or(page.getByRole('link', { name: /back/i }));
      if (await backButton.isVisible()) {
        await backButton.click();
        await expect(page).toHaveURL(/.*\/orders/);
      }
    }
  });
});
