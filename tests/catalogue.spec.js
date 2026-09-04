import { test, expect } from '@playwright/test';

test.describe('Product Catalogue', () => {
  let testEmail;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    let testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    // Quick register & login
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Cat User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    
    await expect(page).toHaveURL('http://localhost:5173/');
    
    // Navigate to catalogue using TopBar to avoid hard reload race condition
    await page.getByRole('navigation').getByRole('button', { name: /catalogue|कैटलॉग/i }).first().click();
    await expect(page).toHaveURL(/.*\/catalogue/);
  });

  test('Catalogue APIs reject unauthenticated requests (Q2 regression)', async ({ page }) => {
    // A logged-out client (frontend hiding the catalogue behind a route is not enough —
    // the API itself must refuse to serve it). Use a fresh, unauthenticated request
    // context so no Authorization header is sent at all.
    const anonContext = await page.context().browser().newContext();
    const products = await anonContext.request.get('http://localhost:5173/api/products');
    expect(products.status()).toBe(401);

    const categories = await anonContext.request.get('http://localhost:5173/api/categories');
    expect(categories.status()).toBe(401);
    await anonContext.close();

    // A logged-in client must still see the catalogue normally.
    const token = await page.evaluate(() => localStorage.getItem('sne_token'));
    const authedProducts = await page.request.get('/api/products', { headers: { Authorization: `Bearer ${token}` } });
    expect(authedProducts.status()).toBe(200);
  });

  test('View Catalogue and Product Lists (SNE-TC-0236, SNE-TC-0238)', async ({ page }) => {
    // Ensure search bar exists
    await expect(page.getByPlaceholder(/search/i)).toBeVisible();
    
    // Ensure product cards are rendered (we assume at least one demo product exists)
    // Looking for an 'Add to Cart' button is a good proxy for a product card
    const addToCartButtons = page.getByRole('button', { name: /add to cart/i });
    
    // Wait for network/data to load
    await expect(addToCartButtons.first()).toBeVisible({ timeout: 10000 });
  });

  test('View Product Details and Adjust Quantity (SNE-TC-0275, SNE-TC-0280)', async ({ page }) => {
    const productCard = page.locator('.bg-white.rounded-xl.shadow-sm').first(); // Assuming typical card styling
    
    if (await productCard.isVisible()) {
      // Click on the product image or title to open details
      // Some cards might use a Link surrounding the image
      await productCard.locator('img').first().click();
      
      // Wait for details modal or page
      // Look for a larger view, typically with specifications
      await expect(page.getByText(/specifications|description/i).first()).toBeVisible();
      
      // Test quantity adjustment (SNE-TC-0290)
      const plusButton = page.getByRole('button', { name: /\+/ });
      const minusButton = page.getByRole('button', { name: /-/ });
      
      if (await plusButton.isVisible()) {
        await plusButton.click();
        await plusButton.click();
        
        // Value should be 3 (assuming starting at 1)
        const qtyDisplay = page.locator('span.px-4'); // Typically where qty is shown between + and -
        await expect(qtyDisplay).toContainText('3');
        
        await minusButton.click();
        await expect(qtyDisplay).toContainText('2');
      }
    }
  });

  test('Search and Filter (SNE-TC-0245, SNE-TC-0250)', async ({ page }) => {
    // Type in search bar
    const searchInput = page.getByPlaceholder(/search/i);
    await searchInput.fill('seed');
    
    // Wait a bit for debounce or immediate filter
    await page.waitForTimeout(500);
    
    // Verify results updated (just ensure no crash and something is visible)
    // If no results, an empty state might show
    const emptyState = page.getByText(/no products match/i);
    const products = page.getByRole('button', { name: /add to cart/i });
    
    // Either it shows products or empty state
    await expect(products.first().or(emptyState)).toBeVisible();
  });

  test('Product card shows a +/- quantity stepper after adding, not just an Add button (bug fix regression)', async ({ page }) => {
    // ProductCard's "already in cart?" check compared the CartItem row's own
    // id against the product's id — for a logged-in user's real (server-
    // persisted) cart, those are always different values (the product
    // reference lives on `.productId`, not `.id`), so the stepper never
    // showed: every click just re-hit "Add to Cart" instead of letting you
    // adjust or remove the quantity from the card itself.
    const card = page.getByTestId('product-card').first();
    await card.getByRole('button', { name: /add to cart/i }).click();

    const stepper = card.locator('span.font-bold');
    await expect(stepper).toHaveText('1');

    const plusButton = card.getByRole('button').last();
    await plusButton.click();
    await expect(stepper).toHaveText('2');

    const minusButton = card.getByRole('button').first();
    await minusButton.click();
    await expect(stepper).toHaveText('1');
  });
});
