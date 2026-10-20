import { test, expect } from '@playwright/test';
import { getDevOtp } from './helpers.js';

// Layout bugs are driven by CSS width, not the exact device model — these widths cover
// the real-world range across current iPhones and Samsung Galaxy phones (plus 320px as
// the smallest-supported floor), so passing at every width here is representative of
// "works on all iPhones and all Samsung phones," not just the specific models named.
const DEVICES = [
  { name: 'iPhone SE / mini-width floor', width: 320, height: 568 },
  { name: 'Galaxy S8/S9/S10', width: 360, height: 740 },
  { name: 'iPhone SE (2nd/3rd gen)', width: 375, height: 667 },
  { name: 'iPhone 12/13 mini', width: 375, height: 812 },
  { name: 'iPhone 12/13/14', width: 390, height: 844 },
  { name: 'Galaxy S22/S23', width: 393, height: 852 },
  { name: 'Galaxy A-series / Note20 / S23 Ultra', width: 412, height: 915 },
  { name: 'iPhone 14/15 Plus', width: 428, height: 926 },
  { name: 'iPhone 14/15 Pro Max', width: 430, height: 932 },
];

// One CSS-pixel viewport per generation/variant that is actually distinct — several
// models in the same generation share an identical reported CSS width (e.g. every
// base "S" model from S20-S25 is 360-wide; only the height differs, which does not
// change horizontal layout). Every S8-S25 base/Plus/Ultra/FE/Edge model maps to one
// of these rows, listed explicitly so coverage is traceable per model.
const SAMSUNG_S_SERIES_DEVICES = [
  { name: 'Galaxy S8 / S8+ / S9 / S9+', width: 360, height: 740 },
  { name: 'Galaxy S10 / S10e', width: 360, height: 760 },
  { name: 'Galaxy S10+ / S10 5G', width: 412, height: 869 },
  { name: 'Galaxy S20 / S20 FE', width: 360, height: 800 },
  { name: 'Galaxy S20+ / S21+ / S22+ / S23+ / S24+ / S25+', width: 384, height: 854 },
  { name: 'Galaxy S20 Ultra', width: 412, height: 915 },
  { name: 'Galaxy S21 / S21 FE', width: 360, height: 800 },
  { name: 'Galaxy S21 Ultra / S22 Ultra', width: 384, height: 854 },
  { name: 'Galaxy S22 / S23 / S23 FE / S24 / S25', width: 360, height: 780 },
  { name: 'Galaxy S23 Ultra', width: 412, height: 915 },
  { name: 'Galaxy S24 FE', width: 360, height: 800 },
  { name: 'Galaxy S24 Ultra / S25 Ultra', width: 412, height: 883 },
  { name: 'Galaxy S25 Edge', width: 384, height: 832 },
];

async function registerAndLogin(page, tag) {
  const email = `resp_${tag}_${Date.now()}@example.com`;
  const phone = ('9' + Math.floor(100000000 + Math.random() * 900000000)).toString();
  await page.goto('/auth');
  // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
  // only renders once 'Form' is selected.
  await page.getByRole('button', { name: /^Form$/i }).click();
  await page.getByRole('button', { name: /^Register$/i }).click();
  await page.getByLabel(/full name/i).fill('Responsive Test User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/mobile number/i).fill(phone);
  await page.getByLabel(/^password$/i).fill('Password123!');
  await page.getByLabel(/confirm password/i).fill('Password123!');
  await page.getByRole('button', { name: /^Register$/i }).click();
  await page.getByLabel(/verification code/i).fill(await getDevOtp(email));
  await page.getByRole('button', { name: /verify email/i }).click();
  await expect(page).toHaveURL('http://localhost:5173/');
}

const checkNoHorizontalOverflow = async (page, label) => {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      bodyScrollWidth: document.body.scrollWidth
    };
  });
  const tolerance = 2; // sub-pixel/scrollbar rounding
  const overflowAmount = Math.max(overflow.scrollWidth, overflow.bodyScrollWidth) - overflow.clientWidth;
  expect(overflowAmount, `${label}: horizontal overflow of ${overflowAmount}px (scrollWidth=${overflow.scrollWidth}, clientWidth=${overflow.clientWidth})`).toBeLessThanOrEqual(tolerance);
};

function defineResponsiveTests(deviceList, groupLabel) {
for (const device of deviceList) {
  test.describe(`Responsive [${groupLabel}] @ ${device.name} (${device.width}x${device.height})`, () => {
    test.use({ viewport: { width: device.width, height: device.height } });

    test('Auth page has no horizontal overflow', async ({ page }) => {
      await page.goto('/auth');
      await checkNoHorizontalOverflow(page, 'Auth (login)');
      // Auth defaults to the signup chatbot ('Chat' mode) — the classic form
      // only renders once 'Form' is selected.
      await page.getByRole('button', { name: /^Form$/i }).click();
      await page.getByRole('button', { name: /^Register$/i }).click();
      await checkNoHorizontalOverflow(page, 'Auth (register)');
    });

    test('Home, Catalogue, Cart, Orders, Analytics, Account, Help have no horizontal overflow', async ({ page }) => {
      await registerAndLogin(page, device.width);

      await page.goto('/');
      await checkNoHorizontalOverflow(page, 'Home');

      await page.goto('/catalogue');
      await checkNoHorizontalOverflow(page, 'Catalogue');

      await page.goto('/cart');
      await checkNoHorizontalOverflow(page, 'Cart (empty)');

      await page.goto('/orders');
      await checkNoHorizontalOverflow(page, 'My Orders (empty)');

      await page.goto('/analytics');
      await checkNoHorizontalOverflow(page, 'Analytics (zero-state)');

      await page.goto('/account');
      await checkNoHorizontalOverflow(page, 'Account Settings');

      await page.goto('/help');
      await checkNoHorizontalOverflow(page, 'Help');

      await page.goto('/user-guide');
      await checkNoHorizontalOverflow(page, 'User Guide');
    });

    test('Checkout flow has no horizontal overflow', async ({ page }) => {
      await registerAndLogin(page, `${device.width}co`);
      // BottomNav (the mobile nav, md:hidden) has no Catalogue entry — go direct by
      // URL here rather than through a nav click, since that's how a mobile user
      // would actually reach it too (e.g. via a Home page link).
      await page.goto('/catalogue');
      const addToCartButton = page.getByRole('button', { name: /add to cart/i }).first();
      await expect(addToCartButton).toBeVisible({ timeout: 10000 });
      // No force here: on very short viewports the first card's button can sit
      // partially under the fixed BottomNav before any scroll — a real tap right on
      // top of it would land on the nav instead. A plain click auto-scrolls the
      // element into unobstructed view first, matching how the app is actually meant
      // to be used (the user scrolls to browse products regardless).
      const addToCartResponse = page.waitForResponse(res => res.url().includes('/api/cart') && res.request().method() === 'POST');
      await addToCartButton.click();
      await addToCartResponse;

      // Cart button's text label is `hidden sm:inline` (Tailwind sm=640px) — every
      // phone width tested here is below that, so the accessible name locator would
      // never match. Navigate directly rather than depend on that label existing.
      await page.goto('/cart');
      await checkNoHorizontalOverflow(page, 'Requirement Cart (with item)');

      await page.getByRole('button', { name: /checkout|proceed/i }).click();
      await expect(page).toHaveURL(/.*\/checkout/);
      await checkNoHorizontalOverflow(page, 'Checkout (step 1)');
    });
  });
}
}

defineResponsiveTests(DEVICES, 'Mixed iPhone/Samsung');
defineResponsiveTests(SAMSUNG_S_SERIES_DEVICES, 'Samsung S-series');
