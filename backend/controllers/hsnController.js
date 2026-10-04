import { tenantDb } from '../utils/tenantScope.js';
import { recordAdminAction } from '../utils/auditLog.js';

// @desc    productId -> HSN code for every product that has one
// @route   GET /api/admin/hsn
export const getHsnMap = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const rows = await db.ProductTax.findAll();
    res.json(Object.fromEntries(rows.map((r) => [r.productId, r.hsnCode])));
  } catch (error) {
    console.error('Error fetching HSN codes:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Set (or clear, with a blank value) a product's HSN code
// @route   PUT /api/admin/hsn/:productId   body: { hsnCode }
export const setHsn = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const hsnCode = typeof req.body.hsnCode === 'string' ? req.body.hsnCode.trim() : '';
    if (hsnCode && !/^\d{4}(\d{2}){0,2}$/.test(hsnCode)) {
      return res.status(400).json({ message: 'HSN code must be 4, 6 or 8 digits' });
    }
    const product = await db.Product.findByPk(req.params.productId);
    if (!product || product.deletedAt) return res.status(404).json({ message: 'Product not found' });

    if (hsnCode) await db.ProductTax.upsert({ productId: product.id, hsnCode });
    else await db.ProductTax.destroy({ where: { productId: product.id } });

    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id, action: 'set_hsn', targetType: 'Product', targetId: product.id,
      details: { nameEn: product.nameEn, hsnCode: hsnCode || null }
    });
    res.json({ productId: product.id, hsnCode: hsnCode || null });
  } catch (error) {
    console.error('Error saving HSN code:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
