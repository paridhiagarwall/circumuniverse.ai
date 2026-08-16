# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: catalogue.spec.js >> Product Catalogue >> Search and Filter (SNE-TC-0245, SNE-TC-0250)
- Location: tests/catalogue.spec.js:70:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: /add to cart/i }).first().or(getByText(/no products found/i))
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByRole('button', { name: /add to cart/i }).first().or(getByText(/no products found/i))

```

```yaml
- banner:
  - text: SNE Platform
  - navigation:
    - button "Dashboard"
    - button "Home"
    - button "Catalogue"
    - button "My Orders"
    - button "Help"
  - button "हिन्दी"
  - button "Account"
  - button "Logout"
  - button "Requirements"
- main:
  - heading "Catalogue" [level=1]
  - paragraph: 0 products
  - button "Order Now"
  - button "Order for Later"
  - textbox "Search products...": seed
  - button
  - button "Filter"
  - paragraph: 🔍
  - paragraph: No products match your filters
  - button "Clear filters"
- contentinfo:
  - text: SNE SNE Platform
  - paragraph: India's premier B2B sourcing platform for local shopkeepers and small businesses.
  - link "Facebook":
    - /url: "#"
  - link "Twitter":
    - /url: "#"
  - link "Instagram":
    - /url: "#"
  - heading "Quick Links" [level=4]
  - list:
    - listitem:
      - link "Home":
        - /url: /
    - listitem:
      - link "Catalogue":
        - /url: /catalogue
    - listitem:
      - link "Requirements":
        - /url: /cart
    - listitem:
      - link "My Orders":
        - /url: /orders
    - listitem:
      - link "Dashboard":
        - /url: /analytics
  - heading "Contact Us" [level=4]
  - text: +91 88751 37569 support@sne.in Sector 62, Noida, UP 201309
  - heading "Why SNE?" [level=4]
  - text: ✓ Direct from manufacturers ✓ Rural & semi-urban delivery ✓ Order Now or for Later ✓ Hindi & English support
  - paragraph: © 2026 SNE Platform. All rights reserved.
  - link "Privacy":
    - /url: "#"
  - link "Terms":
    - /url: "#"
  - link "Refund Policy":
    - /url: "#"
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Product Catalogue', () => {
  4  |   let testEmail;
  5  |   const testPassword = 'Password123!';
  6  | 
  7  |   test.beforeEach(async ({ page }) => {
  8  |     testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
  9  |     let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
  10 |     // Quick register & login
  11 |     await page.goto('/auth');
  12 |     await page.getByRole('button', { name: /^Register$/i }).click();
  13 |     await page.getByLabel(/full name/i).fill('Cat User');
  14 |     await page.getByLabel('Email').fill(testEmail);
  15 |     await page.getByLabel(/mobile number/i).fill(testPhone);
  16 |     await page.getByLabel(/^password$/i).fill(testPassword);
  17 |     await page.getByLabel(/confirm password/i).fill(testPassword);
  18 |     await page.getByRole('button', { name: /^Register$/i }).click();
  19 |     await page.getByLabel(/verification code/i).fill('0000');
  20 |     await page.getByRole('button', { name: /verify email/i }).click();
  21 |     
  22 |     await expect(page).toHaveURL('http://localhost:5173/');
  23 |     
  24 |     // Navigate to catalogue
  25 |     await page.goto('/catalogue');
  26 |   });
  27 | 
  28 |   test('View Catalogue and Product Lists (SNE-TC-0236, SNE-TC-0238)', async ({ page }) => {
  29 |     // Ensure search bar exists
  30 |     await expect(page.getByPlaceholder(/search/i)).toBeVisible();
  31 |     
  32 |     // Ensure product cards are rendered (we assume at least one demo product exists)
  33 |     // Looking for an 'Add to Cart' button is a good proxy for a product card
  34 |     const addToCartButtons = page.getByRole('button', { name: /add to cart/i });
  35 |     
  36 |     // Wait for network/data to load
  37 |     await expect(addToCartButtons.first()).toBeVisible({ timeout: 10000 });
  38 |   });
  39 | 
  40 |   test('View Product Details and Adjust Quantity (SNE-TC-0275, SNE-TC-0280)', async ({ page }) => {
  41 |     const productCard = page.locator('.bg-white.rounded-xl.shadow-sm').first(); // Assuming typical card styling
  42 |     
  43 |     if (await productCard.isVisible()) {
  44 |       // Click on the product image or title to open details
  45 |       // Some cards might use a Link surrounding the image
  46 |       await productCard.locator('img').first().click();
  47 |       
  48 |       // Wait for details modal or page
  49 |       // Look for a larger view, typically with specifications
  50 |       await expect(page.getByText(/specifications|description/i).first()).toBeVisible();
  51 |       
  52 |       // Test quantity adjustment (SNE-TC-0290)
  53 |       const plusButton = page.getByRole('button', { name: /\+/ });
  54 |       const minusButton = page.getByRole('button', { name: /-/ });
  55 |       
  56 |       if (await plusButton.isVisible()) {
  57 |         await plusButton.click();
  58 |         await plusButton.click();
  59 |         
  60 |         // Value should be 3 (assuming starting at 1)
  61 |         const qtyDisplay = page.locator('span.px-4'); // Typically where qty is shown between + and -
  62 |         await expect(qtyDisplay).toContainText('3');
  63 |         
  64 |         await minusButton.click();
  65 |         await expect(qtyDisplay).toContainText('2');
  66 |       }
  67 |     }
  68 |   });
  69 | 
  70 |   test('Search and Filter (SNE-TC-0245, SNE-TC-0250)', async ({ page }) => {
  71 |     // Type in search bar
  72 |     const searchInput = page.getByPlaceholder(/search/i);
  73 |     await searchInput.fill('seed');
  74 |     
  75 |     // Wait a bit for debounce or immediate filter
  76 |     await page.waitForTimeout(500);
  77 |     
  78 |     // Verify results updated (just ensure no crash and something is visible)
  79 |     // If no results, an empty state might show
  80 |     const emptyState = page.getByText(/no products found/i);
  81 |     const products = page.getByRole('button', { name: /add to cart/i });
  82 |     
  83 |     // Either it shows products or empty state
> 84 |     await expect(products.first().or(emptyState)).toBeVisible();
     |                                                   ^ Error: expect(locator).toBeVisible() failed
  85 |   });
  86 | });
  87 | 
```