# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: navigation.spec.js >> Navigation and Localization >> Language Switch (EN to HI) and Persistence (SNE-TC-0186, SNE-TC-0187, SNE-TC-0189)
- Location: tests/navigation.spec.js:42:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/categories/i)
Expected: visible
Error: strict mode violation: getByText(/categories/i) resolved to 7 elements:
    1) <h2 class="text-lg md:text-xl font-bold text-slate-900">Categories</h2> aka getByRole('heading', { name: 'Categories' })
    2) <div class="text-xs font-medium transition-colors text-slate-500">4 subcategories</div> aka getByRole('button', { name: '🌾 Agriculture 4 subcategories' })
    3) <div class="text-xs font-medium transition-colors text-slate-500">3 subcategories</div> aka getByRole('button', { name: '🔩 Hardware 3 subcategories' })
    4) <div class="text-xs font-medium transition-colors text-slate-500">4 subcategories</div> aka getByRole('button', { name: '🚜 Auto Parts 4 subcategories' })
    5) <div class="text-xs font-medium transition-colors text-slate-500">3 subcategories</div> aka getByRole('button', { name: '🏗️ Construction 3' })
    6) <div class="text-xs font-medium transition-colors text-slate-500">2 subcategories</div> aka getByRole('button', { name: '⚡ Electrical 2 subcategories' })
    7) <div class="text-xs font-medium transition-colors text-slate-500">2 subcategories</div> aka getByRole('button', { name: '🔧 Plumbing 2 subcategories' })

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByText(/categories/i)

```

# Page snapshot

```yaml
- generic [ref=e2]:
  - banner [ref=e3]:
    - generic [ref=e4]:
      - generic [ref=e6] [cursor=pointer]:
        - generic [ref=e7]: SNE
        - generic [ref=e8]: Platform
      - navigation [ref=e9]:
        - button "Dashboard" [ref=e10] [cursor=pointer]
        - button "Home" [ref=e11] [cursor=pointer]
        - button "Catalogue" [ref=e12] [cursor=pointer]
        - button "My Orders" [ref=e13] [cursor=pointer]
        - button "Help" [ref=e14] [cursor=pointer]
      - generic [ref=e15]:
        - button "हिन्दी" [ref=e16] [cursor=pointer]
        - generic [ref=e21]:
          - button "Account" [ref=e22] [cursor=pointer]
          - button "Logout" [ref=e23] [cursor=pointer]
        - button "Requirements" [ref=e24] [cursor=pointer]
  - main [ref=e26]:
    - generic [ref=e27]:
      - generic [ref=e29]:
        - heading "What do you need?" [level=1] [ref=e30]
        - textbox "Search products, brands..." [ref=e36]
        - generic [ref=e37]:
          - button "Browse Products" [ref=e38] [cursor=pointer]
          - button "Add Requirement" [ref=e39] [cursor=pointer]
      - generic [ref=e40]:
        - button "My Orders" [ref=e41] [cursor=pointer]
        - button "My Bills" [ref=e47] [cursor=pointer]
        - button "Samples" [ref=e53] [cursor=pointer]
        - button "Offers" [ref=e60] [cursor=pointer]
        - button "Help" [ref=e67] [cursor=pointer]
      - generic [ref=e73]:
        - heading "Order Preference" [level=3] [ref=e74]
        - generic [ref=e75]:
          - button "⚡ Order Now Immediate dispatch" [ref=e76] [cursor=pointer]:
            - generic [ref=e77]: ⚡
            - generic [ref=e80]: Order Now
            - generic [ref=e81]: Immediate dispatch
          - button "🕐 Order for Later Schedule delivery" [ref=e82] [cursor=pointer]:
            - generic [ref=e83]: 🕐
            - generic [ref=e85]: Order for Later
            - generic [ref=e86]: Schedule delivery
      - generic [ref=e87]:
        - generic [ref=e88]:
          - heading "Categories" [level=2] [ref=e89]
          - button "View all" [ref=e90] [cursor=pointer]
        - generic [ref=e91]:
          - button "🌾 Agriculture 4 subcategories" [ref=e93] [cursor=pointer]:
            - generic [ref=e94]: 🌾
            - generic [ref=e95]:
              - generic [ref=e96]: Agriculture
              - generic [ref=e97]: 4 subcategories
          - button "🔩 Hardware 3 subcategories" [ref=e101] [cursor=pointer]:
            - generic [ref=e102]: 🔩
            - generic [ref=e103]:
              - generic [ref=e104]: Hardware
              - generic [ref=e105]: 3 subcategories
          - button "🚜 Auto Parts 4 subcategories" [ref=e109] [cursor=pointer]:
            - generic [ref=e110]: 🚜
            - generic [ref=e111]:
              - generic [ref=e112]: Auto Parts
              - generic [ref=e113]: 4 subcategories
          - button "🏗️ Construction 3 subcategories" [ref=e117] [cursor=pointer]:
            - generic [ref=e118]: 🏗️
            - generic [ref=e119]:
              - generic [ref=e120]: Construction
              - generic [ref=e121]: 3 subcategories
          - button "⚡ Electrical 2 subcategories" [ref=e125] [cursor=pointer]:
            - generic [ref=e126]: ⚡
            - generic [ref=e127]:
              - generic [ref=e128]: Electrical
              - generic [ref=e129]: 2 subcategories
          - button "🔧 Plumbing 2 subcategories" [ref=e133] [cursor=pointer]:
            - generic [ref=e134]: 🔧
            - generic [ref=e135]:
              - generic [ref=e136]: Plumbing
              - generic [ref=e137]: 2 subcategories
      - generic [ref=e140]:
        - generic [ref=e141]:
          - heading "Popular Products" [level=2] [ref=e142]
          - button "View all" [ref=e143] [cursor=pointer]
        - generic [ref=e144]:
          - generic [ref=e145] [cursor=pointer]:
            - generic [ref=e146]:
              - img "UPVC Pipe 4 inch 6M (Class 4)" [ref=e147]
              - generic [ref=e148]: Finolex
            - generic [ref=e149]:
              - heading "UPVC Pipe 4 inch 6M (Class 4)" [level=3] [ref=e150]
              - generic [ref=e151]:
                - generic [ref=e152]: ₹950
                - generic [ref=e153]: / Piece
              - button "+ Add to Requirement" [ref=e155]
          - generic [ref=e156] [cursor=pointer]:
            - generic [ref=e157]:
              - img "FR Wire 1.5mm 90m (Red)" [ref=e158]
              - generic [ref=e159]: Polycab
            - generic [ref=e160]:
              - heading "FR Wire 1.5mm 90m (Red)" [level=3] [ref=e161]
              - generic [ref=e162]:
                - generic [ref=e163]: ₹680
                - generic [ref=e164]: / Roll
              - button "+ Add to Requirement" [ref=e166]
          - generic [ref=e167] [cursor=pointer]:
            - generic [ref=e168]:
              - img "Monoblock Pump 0.5HP" [ref=e169]
              - generic [ref=e170]: CRI
            - generic [ref=e171]:
              - heading "Monoblock Pump 0.5HP" [level=3] [ref=e172]
              - generic [ref=e173]:
                - generic [ref=e174]: ₹2,200
                - generic [ref=e175]: / Piece
              - button "+ Add to Requirement" [ref=e177]
          - generic [ref=e178] [cursor=pointer]:
            - generic [ref=e179]:
              - img "Urea Fertilizer 45kg (Neem Coated)" [ref=e180]
              - generic [ref=e181]: IFFCO
            - generic [ref=e182]:
              - heading "Urea Fertilizer 45kg (Neem Coated)" [level=3] [ref=e183]
              - generic [ref=e184]:
                - generic [ref=e185]: ₹266
                - generic [ref=e186]: / Bag
              - button "+ Add to Requirement" [ref=e188]
          - generic [ref=e189] [cursor=pointer]:
            - generic [ref=e190]:
              - img "TMT Steel Bar Fe500 (12mm per kg)" [ref=e191]
              - generic [ref=e192]: TATA Steel
            - generic [ref=e193]:
              - heading "TMT Steel Bar Fe500 (12mm per kg)" [level=3] [ref=e194]
              - generic [ref=e195]:
                - generic [ref=e196]: ₹62
                - generic [ref=e197]: / Kg
              - button "+ Add to Requirement" [ref=e199]
          - generic [ref=e200] [cursor=pointer]:
            - img "Iron Nails 2 Inch (1kg)" [ref=e202]
            - generic [ref=e203]:
              - heading "Iron Nails 2 Inch (1kg)" [level=3] [ref=e204]
              - generic [ref=e205]:
                - generic [ref=e206]: ₹80
                - generic [ref=e207]: / Kg
              - button "+ Add to Requirement" [ref=e209]
  - contentinfo [ref=e210]:
    - generic [ref=e211]:
      - generic [ref=e212]:
        - generic [ref=e213]:
          - generic [ref=e214]: SNE
          - generic [ref=e215]: SNE Platform
        - paragraph [ref=e216]: India's premier B2B sourcing platform for local shopkeepers and small businesses.
        - generic [ref=e217]:
          - link "Facebook" [ref=e218] [cursor=pointer]:
            - /url: "#"
          - link "Twitter" [ref=e219] [cursor=pointer]:
            - /url: "#"
          - link "Instagram" [ref=e220] [cursor=pointer]:
            - /url: "#"
      - generic [ref=e221]:
        - heading "Quick Links" [level=4] [ref=e222]
        - list [ref=e223]:
          - listitem [ref=e224]:
            - link "Home" [ref=e225] [cursor=pointer]:
              - /url: /
          - listitem [ref=e226]:
            - link "Catalogue" [ref=e227] [cursor=pointer]:
              - /url: /catalogue
          - listitem [ref=e228]:
            - link "Requirements" [ref=e229] [cursor=pointer]:
              - /url: /cart
          - listitem [ref=e230]:
            - link "My Orders" [ref=e231] [cursor=pointer]:
              - /url: /orders
          - listitem [ref=e232]:
            - link "Dashboard" [ref=e233] [cursor=pointer]:
              - /url: /analytics
      - generic [ref=e234]:
        - heading "Contact Us" [level=4] [ref=e235]
        - generic [ref=e236]:
          - generic [ref=e237]: +91 88751 37569
          - generic [ref=e241]: support@sne.in
          - generic [ref=e246]: Sector 62, Noida, UP 201309
      - generic [ref=e251]:
        - heading "Why SNE?" [level=4] [ref=e252]
        - generic [ref=e253]:
          - generic [ref=e254]:
            - generic [ref=e255]: ✓
            - generic [ref=e256]: Direct from manufacturers
          - generic [ref=e257]:
            - generic [ref=e258]: ✓
            - generic [ref=e259]: Rural & semi-urban delivery
          - generic [ref=e260]:
            - generic [ref=e261]: ✓
            - generic [ref=e262]: Order Now or for Later
          - generic [ref=e263]:
            - generic [ref=e264]: ✓
            - generic [ref=e265]: Hindi & English support
    - generic [ref=e266]:
      - paragraph [ref=e267]: © 2026 SNE Platform. All rights reserved.
      - generic [ref=e268]:
        - link "Privacy" [ref=e269] [cursor=pointer]:
          - /url: "#"
        - link "Terms" [ref=e270] [cursor=pointer]:
          - /url: "#"
        - link "Refund Policy" [ref=e271] [cursor=pointer]:
          - /url: "#"
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Navigation and Localization', () => {
  4  |   let testEmail;
  5  |   const testPassword = 'Password123!';
  6  | 
  7  |   test.beforeEach(async ({ page }) => {
  8  |     testEmail = `test_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
  9  |     let testPhone = Math.floor(1000000000 + Math.random() * 9000000000).toString();
  10 |     // Quick register & login for navigation tests
  11 |     await page.goto('/auth');
  12 |     await page.getByRole('button', { name: /^Register$/i }).click();
  13 |     await page.getByLabel(/full name/i).fill('Nav User');
  14 |     await page.getByLabel('Email').fill(testEmail);
  15 |     await page.getByLabel(/mobile number/i).fill(testPhone);
  16 |     await page.getByLabel(/^password$/i).fill(testPassword);
  17 |     await page.getByLabel(/confirm password/i).fill(testPassword);
  18 |     await page.getByRole('button', { name: /^Register$/i }).click();
  19 |     
  20 |     // OTP
  21 |     await page.getByLabel(/verification code/i).fill('0000');
  22 |     await page.getByRole('button', { name: /verify email/i }).click();
  23 |     
  24 |     // Wait for redirect to home
  25 |     await expect(page).toHaveURL('http://localhost:5173/');
  26 |   });
  27 | 
  28 |   test('Home page loads and categories are visible (SNE-TC-0161, SNE-TC-0162)', async ({ page }) => {
  29 |     // Check for standard home elements
  30 |     await expect(page.getByText(/categories/i)).toBeVisible();
  31 |     await expect(page.getByText(/recent/i)).toBeVisible(); // Or whatever recent items section is called
  32 |     
  33 |     // Click on a category and verify navigation (SNE-TC-0212)
  34 |     // We assume there's a link or button for 'Agriculture' or similar in demo data. Let's just click the first category card.
  35 |     const firstCategory = page.locator('.grid > div').first(); // Assuming a grid layout for categories
  36 |     if (await firstCategory.isVisible()) {
  37 |       await firstCategory.click();
  38 |       await expect(page).toHaveURL(/.*\/catalogue.*/);
  39 |     }
  40 |   });
  41 | 
  42 |   test('Language Switch (EN to HI) and Persistence (SNE-TC-0186, SNE-TC-0187, SNE-TC-0189)', async ({ page }) => {
  43 |     // Initially English
> 44 |     await expect(page.getByText(/categories/i)).toBeVisible();
     |                                                 ^ Error: expect(locator).toBeVisible() failed
  45 |     
  46 |     // Find language toggle (usually "A/अ" or similar icon in top bar)
  47 |     const langToggle = page.getByRole('button', { name: /अ/i }).or(page.getByText(/अ/i));
  48 |     await langToggle.click();
  49 |     
  50 |     // Verify Hindi translation (e.g. 'श्रेणियां' for Categories)
  51 |     // We will just verify that the english word 'Categories' is gone, or 'श्रेणियां' appears
  52 |     await expect(page.getByText(/श्रेणियां/)).toBeVisible();
  53 |     
  54 |     // Refresh page and check persistence (SNE-TC-0189)
  55 |     await page.reload();
  56 |     await expect(page.getByText(/श्रेणियां/)).toBeVisible();
  57 |     
  58 |     // Switch back to English (SNE-TC-0188)
  59 |     const engToggle = page.getByRole('button', { name: /A/i }).or(page.getByText(/A/i));
  60 |     await engToggle.click();
  61 |     await expect(page.getByText(/categories/i)).toBeVisible();
  62 |   });
  63 | 
  64 |   test('Top Navigation Links (SNE-TC-0165, SNE-TC-0166, SNE-TC-0167)', async ({ page }) => {
  65 |     // Open cart
  66 |     await page.getByRole('link', { name: /cart/i }).or(page.locator('a[href="/cart"]')).click();
  67 |     await expect(page).toHaveURL(/.*\/cart/);
  68 |     
  69 |     // Open Account (Help, Orders etc might be in a dropdown or bottom nav)
  70 |     await page.getByRole('link', { name: /home/i }).or(page.locator('a[href="/"]')).click();
  71 |     await expect(page).toHaveURL('http://localhost:5173/');
  72 |     
  73 |     await page.getByRole('link', { name: /catalogue/i }).or(page.locator('a[href="/catalogue"]')).click();
  74 |     await expect(page).toHaveURL(/.*\/catalogue/);
  75 |   });
  76 | });
  77 | 
```