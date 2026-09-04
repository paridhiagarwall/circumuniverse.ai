import { test, expect } from '@playwright/test';
// Default import, not `import * as` — under plain Node ESM (unlike Vite's
// bundler interop, which is what the app itself runs through) this CJS
// package puts readFile/etc. under the default export, not as named exports.
import XLSX from 'xlsx';
import {
  registerAndGetToken, registerAndLoginViaUI, loginViaUI, backdateOrderCreatedAt, testFiles
} from './helpers.js';
import { getISTDateString } from '../src/lib/dateFormat.js';

test.describe('Requirement attachment upload — client-side (SNE-TC-ATT-001 to 006)', () => {
  test('Rejects an unsupported file type with a clear inline error (SNE-TC-ATT-001)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'att_badtype');
    await page.goto('/add-requirement');
    await page.locator('input[type="file"]').setInputFiles(testFiles.invalidTxt);

    await expect(page.getByText(/Unsupported file type/i)).toBeVisible();
    // Rejected file must never enter the "selected" state
    await expect(page.getByText('notes.txt')).not.toBeVisible();
  });

  test('Rejects a file over the 10MB limit with a clear inline error (SNE-TC-ATT-002)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'att_toobig');
    await page.goto('/add-requirement');
    await page.locator('input[type="file"]').setInputFiles(testFiles.over10MB);

    await expect(page.getByText(/File is too large\. Max size is 10 MB\./i)).toBeVisible();
    await expect(page.getByText('too-big.jpg')).not.toBeVisible();
  });

  test('Accepts a valid JPG and shows a thumbnail preview with name and size (SNE-TC-ATT-003)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'att_validjpg');
    await page.goto('/add-requirement');
    await page.locator('input[type="file"]').setInputFiles(testFiles.validJpg);

    await expect(page.getByText('photo.jpg')).toBeVisible();
    await expect(page.getByText('2 KB')).toBeVisible();
    await expect(page.locator('form img')).toBeVisible();
    await expect(page.getByRole('button', { name: /remove file/i })).toBeVisible();
    await expect(page.getByText(/Unsupported file type|File is too large/i)).not.toBeVisible();
  });

  test('Accepts a valid PDF and shows a generic file icon, not an image preview (SNE-TC-ATT-004)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'att_validpdf');
    await page.goto('/add-requirement');
    await page.locator('input[type="file"]').setInputFiles(testFiles.validPdf);

    await expect(page.getByText('quote.pdf')).toBeVisible();
    await expect(page.locator('form img')).toHaveCount(0);
  });

  test('Remove clears the selected file and restores the upload prompt (SNE-TC-ATT-005)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'att_remove');
    await page.goto('/add-requirement');
    await page.locator('input[type="file"]').setInputFiles(testFiles.validJpg);
    await expect(page.getByText('photo.jpg')).toBeVisible();

    await page.getByRole('button', { name: /remove file/i }).click();
    await expect(page.getByText('photo.jpg')).not.toBeVisible();
    await expect(page.getByText(/Upload Product Photo/i)).toBeVisible();

    // Picker must accept a new selection right after a remove
    await page.locator('input[type="file"]').setInputFiles(testFiles.validPdf);
    await expect(page.getByText('quote.pdf')).toBeVisible();
  });

  test('Attachment is optional — submitting without one still succeeds (SNE-TC-ATT-006)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'att_none');
    await page.goto('/add-requirement');
    await page.getByPlaceholder(/E\.g\., 200 bags/i).fill('No attachment needed here.');
    await page.getByRole('button', { name: /Submit Your Suggestion/i }).click();

    await expect(page.getByText(/Submitted successfully!/i)).toBeVisible();
    // Lands directly on My Submitted Requirements — no extra click needed.
    await expect(page).toHaveURL('http://localhost:5173/account?section=requirements', { timeout: 5000 });
    await expect(page.getByRole('heading', { name: /My Submitted Requirements/i })).toBeVisible();

    const row = page.locator('tr', { hasText: 'No attachment needed here.' });
    await expect(row).toBeVisible();
    await expect(row.getByRole('link', { name: /View/i })).not.toBeVisible();
  });
});

test.describe('Requirement attachment upload — server-side / security (SNE-TC-ATT-007 to 012)', () => {
  test('API rejects an unsupported file type even bypassing the UI (SNE-TC-ATT-007)', async ({ request }) => {
    const { token } = await registerAndGetToken(request, 'att_api_badtype');
    const res = await request.post('/api/uploads/requirement', {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { file: testFiles.invalidTxt }
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).message).toMatch(/Unsupported file type/i);
  });

  test('API rejects a file over 10MB even bypassing the UI (SNE-TC-ATT-008)', async ({ request }) => {
    const { token } = await registerAndGetToken(request, 'att_api_toobig');
    const res = await request.post('/api/uploads/requirement', {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { file: testFiles.over10MB }
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).message).toMatch(/too large/i);
  });

  test('API accepts a file at exactly the 10MB boundary (SNE-TC-ATT-009)', async ({ request }) => {
    const { token } = await registerAndGetToken(request, 'att_api_exact10mb');
    const res = await request.post('/api/uploads/requirement', {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { file: testFiles.exactly10MB }
    });
    expect(res.status()).toBe(201);
    expect((await res.json()).url).toMatch(/^\/api\/uploads\/requirements\/.+\.jpg$/);
  });

  test('API rejects an upload with no auth token (SNE-TC-ATT-010)', async ({ request }) => {
    const res = await request.post('/api/uploads/requirement', {
      multipart: { file: testFiles.validJpg }
    });
    expect(res.status()).toBe(401);
  });

  test('Stored filename is always a fresh UUID, never the client-supplied path/name (SNE-TC-ATT-011)', async ({ request }) => {
    const { token } = await registerAndGetToken(request, 'att_traversal');
    const maliciousFile = { name: '../../../etc/passwd.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') };
    const res = await request.post('/api/uploads/requirement', {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { file: maliciousFile }
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    // A UUID under the fixed requirements/ prefix — a path-traversal-style
    // client filename can't escape the upload directory or overwrite another
    // file, since it's never used to build the actual stored path.
    expect(body.url).toMatch(/^\/api\/uploads\/requirements\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/);
    // The multipart layer itself strips path components from the field's
    // filename before our code ever sees it — originalName is the basename,
    // not the crafted path. A stronger guarantee than this test first assumed:
    // traversal is defended even earlier than our own UUID-based storage.
    expect(body.originalName).toBe('passwd.jpg');
  });

  test('Uploaded file is fetchable at its returned URL with no auth (documented tradeoff) (SNE-TC-ATT-012)', async ({ request }) => {
    const { token } = await registerAndGetToken(request, 'att_publicfetch');
    const uploadRes = await request.post('/api/uploads/requirement', {
      headers: { Authorization: `Bearer ${token}` }, multipart: { file: testFiles.validJpg }
    });
    const { url } = await uploadRes.json();

    // No Authorization header — this is intentional per app.js's comment
    // ("the URL itself, a random UUID filename, is the only thing gating
    // access"), so this confirms that documented behavior rather than
    // flagging it fresh.
    const fileRes = await request.get(url);
    expect(fileRes.status()).toBe(200);
    expect(fileRes.headers()['content-type']).toContain('image/jpeg');

    // A guessed/incremented filename must not resolve to anything.
    const guessedRes = await request.get('/api/uploads/requirements/00000000-0000-0000-0000-000000000000.jpg');
    expect(guessedRes.status()).toBe(404);
  });
});

test.describe('Profile sub-sections survive a page refresh (bug fix regression)', () => {
  // activeSection used to live only in component state (or, briefly, in
  // router location.state for the AddRequirement redirect) — a hard refresh
  // loses both, silently dropping the page back to the main settings list
  // instead of staying on whichever sub-section was open. Moved into the URL
  // (?section=...) so the URL itself is the source of truth.
  for (const [rowLabel, heading, param] of [
    ['Edit Profile', 'Edit Profile', 'profile'],
    ['Change Password', 'Change Password', 'password'],
    ['My Submitted Requirements', 'My Submitted Requirements', 'requirements'],
  ]) {
    test(`${rowLabel} stays open after a refresh`, async ({ page }) => {
      await registerAndLoginViaUI(page, `att_refresh_${param}`);
      await page.goto('/account');
      await page.getByRole('button', { name: new RegExp(rowLabel, 'i') }).click();
      await expect(page.getByRole('heading', { name: new RegExp(heading, 'i') })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/account\\?section=${param}$`));

      await page.reload();

      await expect(page).toHaveURL(new RegExp(`/account\\?section=${param}$`));
      await expect(page.getByRole('heading', { name: new RegExp(heading, 'i') })).toBeVisible();
    });
  }
});

test.describe('My Submitted Requirements: date filter + Excel export (SNE-TC-ATT-013 to 016)', () => {
  test('Date filter excludes a submission outside the selected range (SNE-TC-ATT-013)', async ({ page, request }) => {
    const { token, email, password } = await registerAndGetToken(request, 'att_datefilter');

    const recentRes = await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${token}` },
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Recent suggestion', qty: 1 }] }
    });
    expect(recentRes.status()).toBe(201);

    const oldRes = await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${token}` },
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Old suggestion', qty: 1 }] }
    });
    const oldOrder = await oldRes.json();
    backdateOrderCreatedAt(oldOrder.id, 30);

    await loginViaUI(page, email, password);
    await page.goto('/account');
    await page.getByRole('button', { name: /My Submitted Requirements/i }).click();

    await expect(page.getByText('Recent suggestion')).toBeVisible();
    await expect(page.getByText('Old suggestion')).toBeVisible();

    const from = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    await page.getByLabel('From').fill(from);

    await expect(page.getByText('Recent suggestion')).toBeVisible();
    await expect(page.getByText('Old suggestion')).not.toBeVisible();

    await page.getByRole('button', { name: /Clear/i }).click();
    await expect(page.getByText('Old suggestion')).toBeVisible();
  });

  test('Date filter inputs cap at today via the native max attribute (SNE-TC-ATT-014)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'att_futuredate');
    await page.goto('/account');
    await page.getByRole('button', { name: /My Submitted Requirements/i }).click();

    // The app computes "today" in IST, not UTC/local — same utility here so
    // this test doesn't itself become the thing that's wrong near IST
    // midnight (IST is UTC+5:30, so UTC's calendar date lags IST's for the
    // ~5.5hr window right after midnight IST).
    const todayStr = getISTDateString();
    await expect(page.getByLabel('From', { exact: true })).toHaveAttribute('max', todayStr);
    // Non-exact 'To' also substring-matches BottomNav's aria-label="Bottom
    // navigation" ("Bo[tto]m" contains "to") — exact avoids that collision.
    await expect(page.getByLabel('To', { exact: true })).toHaveAttribute('max', todayStr);
  });

  test('Export to Excel is disabled with nothing to export (SNE-TC-ATT-015)', async ({ page }) => {
    await registerAndLoginViaUI(page, 'att_emptyexport');
    await page.goto('/account');
    await page.getByRole('button', { name: /My Submitted Requirements/i }).click();

    await expect(page.getByText(/haven't submitted any custom requirements yet/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Export to Excel/i })).toBeDisabled();
  });

  test('Export to Excel downloads the submitted requirement with a working attachment hyperlink (SNE-TC-ATT-016)', async ({ page, request }) => {
    const { token, email, password } = await registerAndGetToken(request, 'att_export');
    const uploadRes = await request.post('/api/uploads/requirement', {
      headers: { Authorization: `Bearer ${token}` }, multipart: { file: testFiles.validJpg }
    });
    const { url: attachmentUrl } = await uploadRes.json();
    await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${token}` },
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Export test item', qty: 5, attachmentUrl }] }
    });

    await loginViaUI(page, email, password);
    await page.goto('/account');
    await page.getByRole('button', { name: /My Submitted Requirements/i }).click();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export to Excel/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^submitted-requirements-\d{4}-\d{2}-\d{2}\.xlsx$/);

    const filePath = await download.path();
    const wb = XLSX.readFile(filePath);
    const ws = wb.Sheets['Requirements'];
    const rows = XLSX.utils.sheet_to_json(ws);
    const row = rows.find(r => r.Requirement === 'Export test item');
    expect(row).toBeTruthy();
    expect(row.Quantity).toBe(5);
    expect(row.Attachment).toBe('View attachment');

    const cellAddr = Object.keys(ws).find(addr => ws[addr]?.v === 'View attachment');
    expect(ws[cellAddr]?.l?.Target).toContain(attachmentUrl);
  });

  test('Date column uses the readable "3rd Sep, 2026 07:30 AM IST" format, in both the table and the Excel export (SNE-TC-ATT-017)', async ({ page, request }) => {
    // Matches formatIST's output shape exactly: ordinal day, short month,
    // full year, 12-hour time, uppercase AM/PM, mandatory IST tag.
    const DATE_FORMAT_RE = /^\d{1,2}(st|nd|rd|th) [A-Z][a-z]{2}, \d{4} \d{2}:\d{2} (AM|PM) IST$/;

    const { token, email, password } = await registerAndGetToken(request, 'att_dateformat');
    await request.post('/api/orders', {
      headers: { Authorization: `Bearer ${token}` },
      data: { orderType: 'now', items: [{ type: 'custom', nameEn: 'Date Format Item', qty: 1 }] }
    });

    await loginViaUI(page, email, password);
    await page.goto('/account');
    await page.getByRole('button', { name: /My Submitted Requirements/i }).click();

    const row = page.getByRole('row').filter({ hasText: 'Date Format Item' });
    const dateCellText = await row.locator('td').nth(0).textContent();
    expect(dateCellText.trim()).toMatch(DATE_FORMAT_RE);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export to Excel/i }).click();
    const download = await downloadPromise;
    const filePath = await download.path();
    const wb = XLSX.readFile(filePath, { cellDates: false });
    const ws = wb.Sheets['Requirements'];
    const rows = XLSX.utils.sheet_to_json(ws);
    const exportedRow = rows.find(r => r.Requirement === 'Date Format Item');
    expect(exportedRow.Date).toMatch(DATE_FORMAT_RE);
  });
});
