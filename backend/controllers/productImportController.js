import { tenantDb } from '../utils/tenantScope.js';
import { assertWithinPlan, sendPlanLimit } from '../utils/entitlements.js';
import { uniqueSlug } from '../utils/slug.js';
import { recordAdminAction } from '../utils/auditLog.js';
import { hasDevanagari, HINDI_NAME_MESSAGE } from '../utils/devanagari.js';

const MAX_ROWS = 500;
const text = (v, max = 500) => (v === undefined || v === null ? '' : String(v).trim().slice(0, max));
const parseBool = (v) => {
  const s = text(v).toLowerCase();
  if (s === '') return true;
  if (['true', 'yes', 'y', '1', 'in stock'].includes(s)) return true;
  if (['false', 'no', 'n', '0', 'out of stock'].includes(s)) return false;
  return null;
};

// @desc    Validate (dryRun) or import many products at once (issue #86: only
//          single-product creation existed). Every row is validated first; a
//          category/subcategory is matched by English name and is never
//          auto-created. Valid rows are imported, invalid ones are reported
//          per row and skipped.
// @route   POST /api/products/bulk   body: { rows: [...], dryRun?: boolean }
// @access  Private/Admin
export const bulkImportProducts = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { rows, dryRun } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: 'rows must be a non-empty array' });
    }
    if (rows.length > MAX_ROWS) {
      return res.status(400).json({ message: `Cannot import more than ${MAX_ROWS} rows at once` });
    }

    const categories = await db.Category.findAll({ attributes: ['id', 'nameEn'] });
    const subcategories = await db.Subcategory.findAll({ attributes: ['id', 'nameEn', 'categoryId'] });
    const catByName = new Map(categories.map((c) => [c.nameEn.trim().toLowerCase(), c]));

    const results = [];
    const valid = [];
    rows.forEach((raw, index) => {
      const row = index + 1;
      const errors = [];
      const nameEn = text(raw.nameEn);
      const nameHi = text(raw.nameHi);
      const price = Number(raw.price);
      const mrp = raw.mrp === undefined || raw.mrp === null || text(raw.mrp) === '' ? null : Number(raw.mrp);
      const inStock = parseBool(raw.inStock);

      if (!nameEn) errors.push('nameEn is required');
      if (!hasDevanagari(nameHi)) errors.push(`nameHi: ${HINDI_NAME_MESSAGE}`);
      if (!Number.isFinite(price) || price <= 0) errors.push('price must be a positive number');
      if (mrp !== null && (!Number.isFinite(mrp) || mrp < price)) errors.push('mrp must be a number at least equal to the price');
      if (inStock === null) errors.push('inStock must be yes/no (or blank for yes)');

      const category = catByName.get(text(raw.categoryName).toLowerCase());
      if (!category) errors.push(`category "${text(raw.categoryName)}" not found`);
      const subcategory = category
        ? subcategories.find((s) => s.categoryId === category.id && s.nameEn.trim().toLowerCase() === text(raw.subcategoryName).toLowerCase())
        : null;
      if (category && !subcategory) errors.push(`subcategory "${text(raw.subcategoryName)}" not found in "${category.nameEn}"`);

      if (errors.length) {
        results.push({ row, ok: false, errors });
      } else {
        results.push({ row, ok: true });
        valid.push({
          row, nameEn, nameHi, categoryId: category.id, subcategoryId: subcategory.id, price, mrp,
          sku: text(raw.sku, 100) || null, brand: text(raw.brand, 100) || null,
          detailsEn: text(raw.detailsEn, 2000) || null, detailsHi: text(raw.detailsHi, 2000) || null, inStock
        });
      }
    });

    const summary = { valid: valid.length, invalid: rows.length - valid.length };
    if (dryRun) {
      return res.json({ dryRun: true, ...summary, results });
    }

    try {
      await assertWithinPlan(req.tenantId, 'bulkImport');
      await assertWithinPlan(req.tenantId, 'product', { adding: valid.length });
    } catch (limitError) {
      if (sendPlanLimit(res, limitError)) return;
      throw limitError;
    }

    let imported = 0;
    for (const item of valid) {
      const { row, ...fields } = item;
      // Sequential on purpose: each create commits before the next slug is
      // chosen, so two same-named rows in one file get -2, -3 correctly.
      // eslint-disable-next-line no-await-in-loop
      const slug = await uniqueSlug(db.Product, fields.nameEn);
      // eslint-disable-next-line no-await-in-loop
      await db.Product.create({ ...fields, slug });
      imported += 1;
    }

    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id,
      action: 'bulk_import_products',
      targetType: 'Product',
      targetId: 'bulk',
      details: { imported, skipped: summary.invalid }
    });

    res.status(201).json({ dryRun: false, imported, ...summary, results });
  } catch (error) {
    console.error('Error importing products:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
