import { CartItem, Product } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { isOwnUploadUrl } from '../config/supabaseStorage.js';
import { loadTiers } from '../utils/priceTiers.js';

const MAX_QTY = 100000;
const isValidQty = (qty) => Number.isInteger(qty) && qty > 0 && qty <= MAX_QTY;
// Distinct from isValidQty's single generic message — an out-of-range qty
// (e.g. a mistyped extra digit) previously got the same "must be a whole
// number greater than 0" text as a genuinely malformed qty, which is
// confusing when the number IS whole and positive, just too large.
const qtyErrorMessage = (qty) =>
  !Number.isInteger(qty) || qty <= 0
    ? 'Quantity must be a whole number greater than 0'
    : `Quantity cannot exceed ${MAX_QTY.toLocaleString('en-IN')}`;

// @desc    Get user cart
// @route   GET /api/cart
// @access  Private
export const getCart = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const cartItems = await db.CartItem.findAll({
      where: { userId: req.user.id },
      include: [{ model: Product, as: 'product', attributes: ['image', 'unitEn', 'unitHi', 'type'] }],
      order: [['createdAt', 'DESC']]
    });

    // Catalog display fields (image, unit) live on Product, not CartItem — merge
    // them in at read time so they're never stale and never need duplicating.
    // Named productType, not type, to not collide with CartItem's own 'type'
    // column ('product' | 'custom' — catalogue item vs. freeform request).
    const tiers = await loadTiers(cartItems.map(i => i.productId));
    const withProductFields = cartItems.map(item => {
      const json = item.toJSON();
      const { product, ...rest } = json;
      // priceTiers lets the cart price a line as its quantity changes (issue #107).
      return { ...rest, image: product?.image, unitEn: product?.unitEn, unitHi: product?.unitHi, productType: product?.type || 'product', priceTiers: tiers[item.productId] || [] };
    });

    res.json(withProductFields);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Add item to cart
// @route   POST /api/cart
// @access  Private
export const addToCart = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { productId, type, nameEn, nameHi, price, qty, orderType, attachmentUrl } = req.body;

    if (!isValidQty(qty)) {
      return res.status(400).json({ message: qtyErrorMessage(qty) });
    }
    if (type !== 'product' && type !== 'custom') {
      return res.status(400).json({ message: "Type must be 'product' or 'custom'" });
    }
    // The cart is one combined list now — order type is chosen at checkout,
    // not per item (see CartItem.js). Still required (NOT NULL column,
    // frontend always sends 'now'), just no longer a meaningful enum choice.
    if (typeof orderType !== 'string' || !orderType.trim()) {
      return res.status(400).json({ message: 'orderType is required' });
    }

    // Only ever set by our own upload endpoint (POST /api/uploads/requirement),
    // never a client-supplied arbitrary URL — and only meaningful on custom items.
    if (attachmentUrl && (type !== 'custom' || !isOwnUploadUrl(attachmentUrl))) {
      return res.status(400).json({ message: 'Invalid attachment' });
    }

    if (type === 'product' && productId) {
      const product = await db.Product.findByPk(productId);
      if (!product || product.deletedAt || !product.inStock) {
        return res.status(400).json({ message: 'Product not available' });
      }
    }

    if (productId) {
      const existingItem = await db.CartItem.findOne({
        where: { userId: req.user.id, productId, orderType }
      });

      if (existingItem) {
        existingItem.qty += qty;
        await existingItem.save();
        return res.json(existingItem);
      }
    }

    const cartItem = await db.CartItem.create({
      userId: req.user.id,
      productId: productId || null,
      type,
      nameEn: nameEn || null,
      nameHi: nameHi || null,
      price: price || null,
      qty,
      orderType,
      attachmentUrl: attachmentUrl || null
    });

    res.status(201).json(cartItem);
  } catch (error) {
    console.error('Error adding to cart:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update cart item
// @route   PUT /api/cart/:id
// @access  Private
export const updateCartItem = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { qty } = req.body;

    if (!isValidQty(qty)) {
      return res.status(400).json({ message: qtyErrorMessage(qty) });
    }

    const cartItem = await db.CartItem.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });

    if (cartItem) {
      cartItem.qty = qty;
      await cartItem.save();
      res.json(cartItem);
    } else {
      res.status(404).json({ message: 'Item not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Remove item from cart
// @route   DELETE /api/cart/:id
// @access  Private
export const removeCartItem = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const cartItem = await db.CartItem.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });

    if (cartItem) {
      await cartItem.destroy();
      res.json({ message: 'Item removed from cart' });
    } else {
      res.status(404).json({ message: 'Item not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};
