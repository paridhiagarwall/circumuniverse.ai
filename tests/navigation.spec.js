import { test, expect } from '@playwright/test';

test.describe('Navigation and Localization', () => {
  let testEmail;
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page }) => {
    testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
    let testPhone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
    // Quick register & login for navigation tests
    await page.goto('/auth');
    await page.getByRole('button', { name: /^Register$/i }).click();
    await page.getByLabel(/full name/i).fill('Nav User');
    await page.getByLabel('Email').fill(testEmail);
    await page.getByLabel(/mobile number/i).fill(testPhone);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByLabel(/confirm password/i).fill(testPassword);
    await page.getByRole('button', { name: /^Register$/i }).click();
    
    // OTP
    await page.getByLabel(/verification code/i).fill('0000');
    await page.getByRole('button', { name: /verify email/i }).click();
    
    // Wait for redirect to home
    await expect(page).toHaveURL('http://localhost:5173/');
  });

  test('Home page loads and categories are visible (SNE-TC-0161, SNE-TC-0162)', async ({ page }) => {
    // Check for standard home elements
    await expect(page.getByRole('heading', { name: /categories/i })).toBeVisible();
    // Popular Product only renders when the system has real eligible order history
    // (see getPopularProduct) — an environment with zero orders legitimately shows
    // no Popular Product section at all, so this must not be asserted unconditionally.

    // Click on a category and verify navigation (SNE-TC-0212)
    // We assume there's a link or button for 'Agriculture' or similar in demo data. Let's just click the first category card.
    const firstCategory = page.locator('div.rounded-xl.overflow-hidden.border').first(); 
    if (await firstCategory.isVisible()) {
      await firstCategory.getByRole('button').first().click(); // expand accordion
      const firstSubcat = firstCategory.locator('.flex-wrap > button').first();
      await expect(firstSubcat).toBeVisible();
      await firstSubcat.click();
      await expect(page).toHaveURL(/.*\/catalogue.*/);
    }
  });

  // Hindi is temporarily disabled (LangContext.jsx pinned to 'en', toggle removed from
  // TopBar/AccountSettings) — skip rather than delete, so this comes back the moment
  // the toggle is restored.
  test.skip('Language Switch (EN to HI) and Persistence (SNE-TC-0186, SNE-TC-0187, SNE-TC-0189)', async ({ page }) => {
    // Initially English
    await expect(page.getByRole('heading', { name: /categories/i })).toBeVisible();

    // Find language toggle
    const langToggle = page.getByRole('button', { name: /हिन्दी|HI/i }).first();
    await langToggle.click();

    // Verify Hindi translation (e.g. 'श्रेणियां' for Categories)
    // We will just verify that the english word 'Categories' is gone, or 'श्रेणियां' appears
    await expect(page.getByRole('heading', { name: /श्रेणियां/ })).toBeVisible();

    // Refresh page and check persistence (SNE-TC-0189)
    await page.reload();
    await expect(page.getByRole('heading', { name: /श्रेणियां/ })).toBeVisible();

    // Switch back to English (SNE-TC-0188)
    const engToggle = page.getByRole('button', { name: /English|EN/i }).or(page.getByText(/English|EN/i)).first();
    await engToggle.click();
    await expect(page.getByRole('heading', { name: /categories/i })).toBeVisible();
  });

  test('Top Navigation Links (SNE-TC-0165, SNE-TC-0166, SNE-TC-0167)', async ({ page }) => {
    // Scoped to the TopBar (<header>, implicit role=banner) — TopBar's nav items
    // are <button onClick={navigate}>, not real <a href> links, so an unscoped
    // a[href]/role=link locator can accidentally match the Footer's Quick Links
    // or the mobile-only BottomNav (md:hidden, invisible at desktop viewport)
    // instead of actually testing the top bar this test is named for.
    const topbar = page.getByRole('banner');

    // Open cart
    await topbar.getByRole('button', { name: /cart/i }).click();
    await expect(page).toHaveURL(/.*\/cart/);

    await topbar.getByRole('button', { name: /^home$/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');

    await topbar.getByRole('button', { name: /catalogue/i }).click();
    await expect(page).toHaveURL(/.*\/catalogue/);
  });

  test('Unknown route shows a fallback page (SNE-TC-0171)', async ({ page }) => {
    await page.goto('/this-page-does-not-exist');
    await expect(page.getByText(/page not found/i)).toBeVisible();
    await page.getByRole('button', { name: /go to home/i }).click();
    await expect(page).toHaveURL('http://localhost:5173/');
  });

  test('Bottom navigation (mobile) is hidden while logged out and visible while logged in (bug fix regression)', async ({ page }) => {
    // BottomNav previously had no logged-out guard at all (unlike TopBar/Footer,
    // which were already fixed) — every route it links to is behind
    // ProtectedRoute, so it showed a fully clickable dead-end nav bar on /auth.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    // BottomNav (Home/Dashboard/Catalogue) unmounts entirely (returns null)
    // rather than hiding via CSS while logged out — matched on its own
    // landmark rather than a specific item label, which has moved between
    // BottomNav and TopBar's profile dropdown across several since-merged PRs.
    const bottomNav = page.getByRole('navigation', { name: /bottom navigation/i });
    await expect(bottomNav).toBeVisible();

    // Logout opens an app-styled ConfirmDialog (not a native window.confirm())
    // — click the icon to open it, then its own confirm button to proceed.
    await page.locator('header').getByRole('button', { name: /logout|लॉग आउट/i }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: /log out|लॉग आउट/i }).click();
    await expect(page).toHaveURL(/.*\/auth.*/);
    await expect(bottomNav).toHaveCount(0);
  });

  test('Account and Dashboard are reachable on mobile widths (bug fix regression)', async ({ page }) => {
    // Dashboard is directly in BottomNav (md:hidden). Account was moved out of
    // BottomNav into TopBar's mobile profile dropdown once that dropdown shipped
    // (fix: remove BottomNav items duplicated in new profile dropdown) — it's
    // reached by opening the "Profile menu" button first, not a bottom-nav link.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();

    await page.locator('header').getByRole('button', { name: /profile menu/i }).click();
    await page.locator('header').getByRole('button', { name: /^account$/i }).click();
    await expect(page).toHaveURL(/.*\/account$/);

    const bottomNav = page.getByRole('navigation', { name: /bottom navigation/i });
    await bottomNav.getByRole('link', { name: /dashboard/i }).click();
    await expect(page).toHaveURL(/.*\/analytics$/);
  });

  test('A failing Popular Products API does not prevent Categories/Products from rendering (resilience regression)', async ({ page }) => {
    // Force /api/products/popular-list (what Home.jsx actually calls) to fail while
    // categories/products succeed normally — Home.jsx must use Promise.allSettled,
    // not Promise.all, so one unrelated failure can't take down the other two
    // independent data sources.
    await page.route('**/api/products/popular-list*', route => route.fulfill({ status: 500, body: JSON.stringify({ message: 'Server Error' }) }));

    await page.goto('/');

    // Categories (an entirely unrelated data source) must still render.
    await expect(page.getByRole('heading', { name: /categories/i })).toBeVisible();
    // Popular Products must gracefully show nothing rather than crash the page.
    await expect(page.getByText(/popular products/i)).toHaveCount(0);
  });
});
