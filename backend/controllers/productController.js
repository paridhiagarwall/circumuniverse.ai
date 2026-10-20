import { Op, QueryTypes } from 'sequelize';
import { ProductSpec, sequelize } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { assertWithinPlan, sendPlanLimit } from '../utils/entitlements.js';
import { validateAttributeInput, saveAttributeValues, attachAttributes, productIdsByAttribute } from '../utils/attributes.js';
import { uniqueSlug } from '../utils/slug.js';
import { hasDevanagari, HINDI_NAME_MESSAGE } from '../utils/devanagari.js';
import { recordAdminAction } from '../utils/auditLog.js';


const PRODUCT_TYPES = ['product', 'service'];

// A product must reference a category and subcategory of its own workspace, and
// the subcategory must belong to that category. Without this an admin could
// point a product at another tenant's category by guessing its id.
const checkTaxonomy = async (db, categoryId, subcategoryId) => {
  const category = await db.Category.findByPk(categoryId);
  if (!category) return 'Category not found';
  const subcategory = await db.Subcategory.findByPk(subcategoryId);
  if (!subcategory || subcategory.categoryId !== category.id) return 'Subcategory not found in this category';
  return null;
};

// @desc    Fetch all products with pagination, search, and filtering
// @route   GET /api/products
// @access  Private (any authenticated user)
export const getProducts = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const pageSize = Number(req.query.pageSize) || 10;
    const page = Number(req.query.page) || 1;
    const offset = (page - 1) * pageSize;
    const keyword = req.query.keyword || '';
    const categoryId = req.query.category || '';
    const subcategoryId = req.query.subcategory || '';
    const sort = req.query.sort || 'newest';

    const where = { deletedAt: null };
    if (keyword) {
      where[Op.or] = [
        { nameEn: { [Op.iLike]: `%${keyword}%` } },
        { nameHi: { [Op.iLike]: `%${keyword}%` } },
        { brand: { [Op.iLike]: `%${keyword}%` } }
      ];
    }
    if (categoryId) {
      where.categoryId = categoryId;
    }
    // Tighter than category alone — used by ProductDetails' related-products
    // section (issue #103) to stay within the same subcategory, not the
    // whole broader category.
    if (subcategoryId) {
      where.subcategoryId = subcategoryId;
    }

    // Optional filter on the workspace's own product fields: ?attr_vehicle_make=Tata
    // (flat names, because Express 5 does not parse nested query objects).
    const attributeFilters = Object.fromEntries(
      Object.entries(req.query).filter(([k]) => k.startsWith('attr_')).map(([k, v]) => [k.slice(5), v])
    );
    if (Object.keys(attributeFilters).length) {
      const ids = await productIdsByAttribute(req.tenantId, attributeFilters);
      if (ids !== null) where.id = ids;
    }

    let order = [['createdAt', 'DESC']];
    if (sort === 'price_asc') order = [['price', 'ASC']];
    if (sort === 'price_desc') order = [['price', 'DESC']];
    if (sort === 'popular') order = [['ordersCount', 'DESC']];

    let { count, rows } = await db.Product.findAndCountAll({
      where,
      limit: pageSize,
      offset,
      order,
      include: [{ model: ProductSpec, as: 'specs' }]
    });

    // Typo-tolerant fallback (issue #105): the exact substring search above
    // found nothing for this keyword. pg_trgm's % operator (similarity
    // threshold 0.3 by default) plus ranking by similarity() catches a
    // misspelling ("egine oil") that a plain ILIKE never would. Only runs
    // when there's a real keyword and the exact match drew a blank — a
    // keyword search that already found results never gets second-guessed
    // by a fuzzier, less precise one. This fallback doesn't support deep
    // pagination (an honest simplification, not a hidden one): it returns
    // its one best-effort page and reports pages: 1.
    let fuzzyMatch = false;
    if (keyword && rows.length === 0) {
      const categoryClause = categoryId ? 'AND "categoryId" = :categoryId' : '';
      const subcategoryClause = subcategoryId ? 'AND "subcategoryId" = :subcategoryId' : '';
      const fuzzyMatches = await sequelize.query(
        `SELECT "id",
                GREATEST(similarity("nameEn", :keyword), similarity("nameHi", :keyword), similarity(COALESCE("brand", ''), :keyword)) AS "score"
         FROM "Product"
         WHERE "deletedAt" IS NULL AND "tenantId" = :tenantId ${categoryClause} ${subcategoryClause}
           AND ("nameEn" % :keyword OR "nameHi" % :keyword OR COALESCE("brand", '') % :keyword)
         ORDER BY "score" DESC
         LIMIT :pageSize`,
        { replacements: { keyword, categoryId, subcategoryId, pageSize, tenantId: req.tenantId }, type: QueryTypes.SELECT }
      );
      if (fuzzyMatches.length > 0) {
        fuzzyMatch = true;
        const fuzzyIds = fuzzyMatches.map((m) => m.id);
        // WHERE id IN (...) doesn't preserve order — re-sort in JS to keep
        // the closest match first.
        const fuzzyProducts = await db.Product.findAll({ where: { id: fuzzyIds }, include: [{ model: ProductSpec, as: 'specs' }] });
        const byId = new Map(fuzzyProducts.map((p) => [p.id, p]));
        rows = fuzzyIds.map((id) => byId.get(id)).filter(Boolean);
        count = rows.length;
      }
    }

    res.json({
      products: await attachAttributes(req.tenantId, rows),
      page: fuzzyMatch ? 1 : page,
      pages: fuzzyMatch ? 1 : Math.ceil(count / pageSize),
      total: count,
      fuzzyMatch
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    The single product ordered by the highest number of DISTINCT users
//          system-wide, among eligible orders (status not Cancelled/Failed).
//          Ranking metric is COUNT(DISTINCT Order.userId) — never order count,
//          quantity, or revenue. Ties break on: unique users -> total eligible
//          orders for that product -> most recent eligible order. Computed
//          entirely in SQL; the frontend never sees raw order data for this.
// @route   GET /api/products/popular
// @access  Private (any authenticated user)
export const getPopularProduct = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    // INNER JOIN Product so a deleted product's orphaned OrderItem rows can
    // never occupy the LIMIT 1 slot ahead of a real, still-existing product
    // ranked just below it (see getPopularProducts' identical fix below).
    const ranked = await sequelize.query(`
      SELECT
        oi."productId" AS "productId",
        COUNT(DISTINCT o."userId") AS "uniqueUserCount",
        COUNT(DISTINCT o.id) AS "orderCount",
        MAX(o."createdAt") AS "lastOrderedAt"
      FROM "OrderItem" oi
      JOIN "Order" o ON o.id = oi."orderId" AND o."tenantId" = :tenantId
      JOIN "Product" p ON p.id = oi."productId" AND p."deletedAt" IS NULL AND p."tenantId" = :tenantId
      WHERE oi.type = 'product'
        AND oi."productId" IS NOT NULL
        AND o.status NOT IN ('Cancelled', 'Failed')
      GROUP BY oi."productId"
      ORDER BY "uniqueUserCount" DESC, "orderCount" DESC, "lastOrderedAt" DESC
      LIMIT 1
    `, { replacements: { tenantId: req.tenantId }, type: QueryTypes.SELECT });

    if (!ranked || ranked.length === 0) {
      return res.json({ product: null });
    }

    const { productId, uniqueUserCount, orderCount, lastOrderedAt } = ranked[0];
    const product = await db.Product.findByPk(productId, { include: [{ model: ProductSpec, as: 'specs' }] });

    if (!product) {
      // Product was deleted after being ordered — nothing valid to show.
      return res.json({ product: null });
    }

    res.json({
      product: {
        ...product.toJSON(),
        uniqueUserCount: Number(uniqueUserCount),
        orderCount: Number(orderCount),
        lastOrderedAt
      }
    });
  } catch (error) {
    console.error('Error computing popular product:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Ranked list of the top N popular products, by the same metric as
//          getPopularProduct above (COUNT DISTINCT userId across eligible
//          orders, system-wide — never order count, quantity, or revenue).
//          getPopularProduct itself is untouched by this: it's a separate,
//          deliberately single-item endpoint with its own dedicated test
//          coverage, kept exactly as-is rather than reshaped into a special
//          case of this one.
// @route   GET /api/products/popular-list?limit=4
// @access  Private (any authenticated user)
const MAX_POPULAR_LIST_LIMIT = 50;
export const getPopularProducts = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const requestedLimit = Number(req.query.limit);
    const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, MAX_POPULAR_LIST_LIMIT)
      : 4;

    // INNER JOIN Product (not just a later existence check on the ranked
    // productIds) so LIMIT only ever counts rows with a real product. A
    // deleted product can still have historical OrderItem rows referencing
    // it — without this join, one of those orphaned rows can occupy a slot
    // inside LIMIT, and the later "drop it, product's gone" filter then
    // returns fewer than `limit` products even though enough real ones exist
    // just past that slot.
    const ranked = await sequelize.query(`
      SELECT
        oi."productId" AS "productId",
        COUNT(DISTINCT o."userId") AS "uniqueUserCount",
        COUNT(DISTINCT o.id) AS "orderCount",
        MAX(o."createdAt") AS "lastOrderedAt"
      FROM "OrderItem" oi
      JOIN "Order" o ON o.id = oi."orderId" AND o."tenantId" = :tenantId
      JOIN "Product" p ON p.id = oi."productId" AND p."deletedAt" IS NULL AND p."tenantId" = :tenantId
      WHERE oi.type = 'product'
        AND oi."productId" IS NOT NULL
        AND o.status NOT IN ('Cancelled', 'Failed')
      GROUP BY oi."productId"
      ORDER BY "uniqueUserCount" DESC, "orderCount" DESC, "lastOrderedAt" DESC
      LIMIT :limit
    `, { replacements: { limit, tenantId: req.tenantId }, type: QueryTypes.SELECT });

    if (!ranked || ranked.length === 0) {
      return res.json({ products: [] });
    }

    const productIds = ranked.map(r => r.productId);
    const products = await db.Product.findAll({
      where: { id: { [Op.in]: productIds } },
      include: [{ model: ProductSpec, as: 'specs' }]
    });
    const byId = new Map(products.map(p => [p.id, p]));

    // Preserve the ranked order — findAll's [Op.in] doesn't guarantee it —
    // and drop any product deleted after being ordered, same as the
    // single-item endpoint does.
    const result = ranked
      .map(r => {
        const product = byId.get(r.productId);
        if (!product) return null;
        return {
          ...product.toJSON(),
          uniqueUserCount: Number(r.uniqueUserCount),
          orderCount: Number(r.orderCount),
          lastOrderedAt: r.lastOrderedAt
        };
      })
      .filter(Boolean);

    res.json({ products: result });
  } catch (error) {
    console.error('Error computing popular products list:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Fetch single product
// @route   GET /api/products/:id
// @access  Private (any authenticated user)
export const getProductById = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const product = await db.Product.findByPk(req.params.id, {
      include: [{ model: ProductSpec, as: 'specs' }]
    });

    if (product && !product.deletedAt) {
      res.json((await attachAttributes(req.tenantId, [product]))[0]);
    } else {
      res.status(404).json({ message: 'Product not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Create a product
// @route   POST /api/products
// @access  Private/Admin
export const createProduct = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { nameEn, nameHi, categoryId, subcategoryId, price, mrp, sku, brand, image, detailsEn, detailsHi, inStock, type } = req.body;

    if(!nameEn || !nameHi || !categoryId || !subcategoryId || price === undefined || price === null) {
        return res.status(400).json({ message: 'Missing required fields' });
    }
    if (type !== undefined && !PRODUCT_TYPES.includes(type)) {
        return res.status(400).json({ message: `type must be one of: ${PRODUCT_TYPES.join(', ')}` });
    }
    if (!hasDevanagari(nameHi)) {
        return res.status(400).json({ message: HINDI_NAME_MESSAGE });
    }
    if (Number.isNaN(Number(price)) || Number(price) <= 0) {
        return res.status(400).json({ message: 'Price must be a positive number' });
    }
    if (mrp !== undefined && mrp !== null && (Number.isNaN(Number(mrp)) || Number(mrp) < Number(price))) {
        return res.status(400).json({ message: 'MRP must be a number at least equal to the price' });
    }

    const taxonomyError = await checkTaxonomy(db, categoryId, subcategoryId);
    if (taxonomyError) return res.status(400).json({ message: taxonomyError });
    try { await assertWithinPlan(req.tenantId, 'product'); } catch (limitError) {
      if (sendPlanLimit(res, limitError)) return;
      throw limitError;
    }

    // Was nameEn.toLowerCase().replace(/ /g, '-') — threw an unhandled
    // SequelizeUniqueConstraintError (500) on two same-named products, and
    // never stripped punctuation. uniqueSlug() fixes both.
    const slug = await uniqueSlug(db.Product, nameEn);

    const attributeCheck = await validateAttributeInput(req.tenantId, req.body.attributes, { creating: true });
    if (attributeCheck.error) return res.status(400).json({ message: attributeCheck.error });

    const product = await sequelize.transaction(async (transaction) => {
      const created = await db.Product.create({
      slug,
      nameEn,
      nameHi,
      categoryId,
      subcategoryId,
      price,
      mrp: mrp || null,
      sku: sku || null,
      brand,
      image,
      detailsEn,
      detailsHi,
      type: type || 'product',
      inStock: inStock !== undefined ? inStock : true
      }, { transaction });
      await saveAttributeValues(req.tenantId, created.id, attributeCheck.values, transaction);
      return created;
    });

    res.status(201).json((await attachAttributes(req.tenantId, [product]))[0]);
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update a product
// @route   PUT /api/products/:id
// @access  Private/Admin
export const updateProduct = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { nameEn, nameHi, categoryId, subcategoryId, price, mrp, sku, brand, image, detailsEn, detailsHi, inStock, type } = req.body;

    if (type !== undefined && !PRODUCT_TYPES.includes(type)) {
      return res.status(400).json({ message: `type must be one of: ${PRODUCT_TYPES.join(', ')}` });
    }
    if (nameHi && !hasDevanagari(nameHi)) {
      return res.status(400).json({ message: HINDI_NAME_MESSAGE });
    }
    if (price !== undefined && (Number.isNaN(Number(price)) || Number(price) <= 0)) {
      return res.status(400).json({ message: 'Price must be a positive number' });
    }
    if (mrp !== undefined && mrp !== null && Number.isNaN(Number(mrp))) {
      return res.status(400).json({ message: 'MRP must be a number' });
    }

    const product = await db.Product.findByPk(req.params.id);

    if (product && !product.deletedAt) {
      const finalPrice = price !== undefined ? Number(price) : Number(product.price);
      if (mrp !== undefined && mrp !== null && Number(mrp) < finalPrice) {
        return res.status(400).json({ message: 'MRP must be a number at least equal to the price' });
      }
      const taxonomyError = await checkTaxonomy(db, categoryId || product.categoryId, subcategoryId || product.subcategoryId);
      if (taxonomyError) return res.status(400).json({ message: taxonomyError });
      const attributeCheck = await validateAttributeInput(req.tenantId, req.body.attributes);
      if (attributeCheck.error) return res.status(400).json({ message: attributeCheck.error });
      await sequelize.transaction(async (transaction) => {
      await product.update({
        nameEn: nameEn || product.nameEn,
        nameHi: nameHi || product.nameHi,
        categoryId: categoryId || product.categoryId,
        subcategoryId: subcategoryId || product.subcategoryId,
        price: price !== undefined ? price : product.price,
        mrp: mrp !== undefined ? mrp : product.mrp,
        sku: sku !== undefined ? sku : product.sku,
        brand: brand || product.brand,
        image: image || product.image,
        detailsEn: detailsEn || product.detailsEn,
        detailsHi: detailsHi || product.detailsHi,
        type: type !== undefined ? type : product.type,
        inStock: inStock !== undefined ? inStock : product.inStock
      }, { transaction });
      await saveAttributeValues(req.tenantId, product.id, attributeCheck.values, transaction);
      });
      res.json((await attachAttributes(req.tenantId, [product]))[0]);
    } else {
      res.status(404).json({ message: 'Product not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete a product
// @route   DELETE /api/products/:id
// @access  Private/Admin
export const deleteProduct = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const product = await db.Product.findByPk(req.params.id);

    if (product && !product.deletedAt) {
      await product.update({ deletedAt: new Date() });
      await recordAdminAction({
        tenantId: req.tenantId,
        adminId: req.user.id, action: 'delete_product', targetType: 'Product', targetId: product.id,
        details: { nameEn: product.nameEn, nameHi: product.nameHi, slug: product.slug, sku: product.sku }
      });
      res.json({ message: 'Product removed' });
    } else {
      res.status(404).json({ message: 'Product not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};
