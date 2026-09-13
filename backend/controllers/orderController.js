import { Op } from 'sequelize';
import crypto from 'node:crypto';
import { Order, OrderItem, Timeline, Product, User, Category, Subcategory, Quotation, sequelize } from '../models/index.js';
import { isValidMobileForCountry, mobileValidationMessage, normalizeNationalNumber } from '../utils/phoneValidation.js';
import { isOwnUploadUrl } from '../config/supabaseStorage.js';
import getRazorpayClient from '../config/razorpay.js';

const CATEGORY_COLORS = ['#2563eb', '#f97316', '#7c3aed', '#0891b2', '#16a34a', '#dc2626'];

// "03-09-2026" — this app's date format everywhere, dd-mm-yyyy. Used instead
// of toLocaleDateString('en-IN'), which renders dd/mm/yyyy (slashes).
const formatDMY = (date) => {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}-${m}-${date.getFullYear()}`;
};

const MONTH_LABELS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const QUOTATION_VALIDITY_DAYS = 7;

const MAX_QTY = 100000;
const isValidQty = (qty) => Number.isInteger(qty) && qty > 0 && qty <= MAX_QTY;
// See cartController.js's identical helper — an out-of-range qty needs a
// different message than a malformed one (not the same generic text).
const qtyErrorMessage = (qty) =>
  !Number.isInteger(qty) || qty <= 0
    ? 'Quantity must be a whole number greater than 0'
    : `Quantity cannot exceed ${MAX_QTY.toLocaleString('en-IN')}`;

// Single source of truth for GST + final total from a known priced subtotal. Used at
// order creation AND whenever a custom item's price is later confirmed via an accepted
// quotation (see quotationController.js) — deliberately just the original inline
// formula moved into one place, not a new or quotation-specific GST rule. GST election
// is represented the same way it always has been: gstNumber non-null means "opted in".
export const calculateGstAndTotal = (subtotal, gstNumber) => {
  const gstAmount = gstNumber ? subtotal * 0.18 : 0;
  return { gstAmount, total: subtotal + gstAmount };
};

// Single source of truth for how a chosen payment method maps to advance/paymentStatus.
// Used at order creation AND by the pay-an-existing-order endpoint below.
export const applyPaymentMethod = (finalTotal, paymentMethod) => {
  if (paymentMethod === 'pay_now') {
    return { advance: finalTotal, paymentStatus: 'Paid', paymentStatusHi: 'भुगतान हो गया' };
  }
  if (paymentMethod === 'advance') {
    return { advance: Math.round(finalTotal * 0.20), paymentStatus: 'Advance Paid', paymentStatusHi: 'अग्रिम भुगतान हो गया' };
  }
  return { advance: 0, paymentStatus: 'Payment Due', paymentStatusHi: 'भुगतान बाकी' };
};

// Sum of already-priced items only — mirrors the priced-items-only accumulation
// addOrderItems already does at creation time, just reading persisted rows instead.
export const sumPricedItems = (items) => items.reduce((sum, item) => sum + (item.price != null ? item.price * item.qty : 0), 0);

// Custom/requirement items are created with price: null (see addOrderItems) because
// there's no confirmed price until an admin quotes them and the customer accepts it.
// Surface that, plus whether the order can currently be paid, on every order response
// so the frontend never has to infer either from raw fields.
export const attachQuotationInfo = (orderInstance) => {
  const json = orderInstance.toJSON ? orderInstance.toJSON() : orderInstance;
  const items = json.items || [];
  const pendingQuotationItemsCount = items.filter(i => i.price === null).length;
  const hasPendingQuotationItems = pendingQuotationItemsCount > 0;
  const paymentEligible = !hasPendingQuotationItems
    && json.total > 0
    && json.paymentStatus !== 'Paid'
    && json.paymentStatus !== 'Advance Paid';
  return { ...json, pendingQuotationItemsCount, hasPendingQuotationItems, paymentEligible };
};

// Reads the DB independently rather than trusting anything the client sends — the
// authoritative gate used by POST /api/orders/:id/pay (see payOrder below).
export const getPaymentIneligibilityReason = (order) => {
  const items = order.items || [];
  if (items.some(i => i.price === null)) return 'unresolved_quotation';
  const subtotal = sumPricedItems(items);
  const { total } = calculateGstAndTotal(subtotal, order.gstNumber);
  if (total <= 0) return 'zero_payable_amount';
  if (order.paymentStatus === 'Paid' || order.paymentStatus === 'Advance Paid') return 'already_paid';
  return null;
};

const PAYMENT_INELIGIBLE_MESSAGES = {
  unresolved_quotation: 'This order has custom item(s) still awaiting a quotation or acceptance.',
  zero_payable_amount: 'There is nothing to pay on this order yet.',
  already_paid: 'This order has already been paid.'
};

// Lazily transitions any quotation past its 7-day validity window to 'Expired' and
// logs it on the Order timeline. Called wherever quotation state is read or acted on
// (list/accept/reject/pay/order detail) so expiry is always reflected even though
// there's no background job scheduler in this app to sweep it proactively.
export const expireStaleQuotations = async (orderId, transaction) => {
  const stale = await Quotation.findAll({ where: { orderId, status: 'Provided' }, transaction });
  const now = new Date();
  for (const q of stale) {
    if (new Date(q.expiresAt) < now) {
      await q.update({ status: 'Expired' }, { transaction });
      await Timeline.create({
        status: 'quotation_expired',
        label: 'Quotation Expired',
        labelHi: 'कोटेशन समाप्त हो गया',
        done: true,
        date: now.toISOString(),
        orderId
      }, { transaction });
    }
  }
};

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
export const addOrderItems = async (req, res) => {
  let transaction = null;
  try {
    const { orderType, items, shippingAddress, applyGst, gstNumber, paymentMethod, idempotencyKey } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: 'No order items' });
    }

    // Independently re-validate the shipping mobile number against the shipping
    // country — Checkout.jsx already validates this client-side, but a request hitting
    // this API directly must not be able to bypass it. Only enforced when both fields
    // are actually present, so this doesn't invent a new required-field rule for any
    // caller that omits shippingAddress/mobile entirely.
    if (shippingAddress?.mobile && shippingAddress?.country) {
      const shippingCountry = shippingAddress.country.trim().toUpperCase();
      const shippingMobile = normalizeNationalNumber(shippingAddress.mobile.trim(), shippingCountry);
      if (!isValidMobileForCountry(shippingMobile, shippingCountry)) {
        return res.status(400).json({ message: mobileValidationMessage(shippingCountry) });
      }
      // Persist the clean national number, not whatever raw string was submitted
      // (e.g. one containing a redundantly re-typed country code).
      shippingAddress.mobile = shippingMobile;
    }

    // Idempotency: if this key was already used, return the existing order
    if (idempotencyKey) {
      const existingOrder = await Order.findOne({
        where: { idempotencyKey, userId: req.user.id },
        include: [
          { model: OrderItem, as: 'items' },
          { model: Timeline, as: 'timeline' }
        ]
      });
      if (existingOrder) {
        return res.status(200).json(attachQuotationInfo(existingOrder));
      }
    }

    let calculatedTotal = 0;
    const validatedItems = [];

    for (const item of items) {
      if (!isValidQty(item.qty)) {
        return res.status(400).json({ message: qtyErrorMessage(item.qty) });
      }

      if (item.type === 'product' && item.productId) {
        const product = await Product.findByPk(item.productId, {
          include: [
            { model: Category, as: 'category' },
            { model: Subcategory, as: 'subcategory' }
          ]
        });

        if (!product) {
          return res.status(404).json({ message: `Product not found: ${item.productId}` });
        }

        if (!product.inStock) {
          return res.status(400).json({ message: `Product is out of stock: ${product.nameEn}` });
        }

        calculatedTotal += product.price * item.qty;

        validatedItems.push({
          productId: product.id,
          type: 'product',
          nameEn: product.nameEn,
          nameHi: product.nameHi,
          price: product.price,
          qty: item.qty,
          // Derived from the product's own category link, not trusted from the
          // client — the cart never carries this (CartItem has no such column),
          // so client-supplied catName/subcatName would always be undefined.
          catName: product.category?.nameEn,
          subcatName: product.subcategory?.nameEn
        });
      } else {
        validatedItems.push({
          productId: null,
          type: 'custom',
          nameEn: item.nameEn,
          nameHi: item.nameHi,
          price: null,
          qty: item.qty,
          catName: item.catName,
          subcatName: item.subcatName,
          attachmentUrl: isOwnUploadUrl(item.attachmentUrl) ? item.attachmentUrl : null
        });
      }
    }

    const { gstAmount: calculatedGst, total: finalTotal } = calculateGstAndTotal(calculatedTotal, applyGst ? gstNumber : null);

    // An order with no priced items yet (pure custom/requirement items) has nothing
    // confirmed to pay — it must not be represented as a ₹0 "Payment Due" order, and
    // payment cannot be initiated until an admin provides a quotation the customer
    // accepts. Orders that mix priced + custom items still bill normally for the
    // priced portion; calculatedTotal above already excludes unpriced custom items.
    const hasUnpricedItems = validatedItems.some(item => item.price === null);
    const isPendingQuotation = calculatedTotal === 0 && hasUnpricedItems;

    let calculatedAdvance = 0;
    let paymentStatus = 'Payment Due';
    let paymentStatusHi = 'भुगतान बाकी';

    if (isPendingQuotation) {
      if (paymentMethod === 'pay_now' || paymentMethod === 'advance') {
        return res.status(400).json({ message: 'Payment cannot be initiated until pricing is confirmed. This order is pending quotation.' });
      }
      paymentStatus = 'Pending Quotation';
      paymentStatusHi = 'कोटेशन लंबित';
    } else {
      ({ advance: calculatedAdvance, paymentStatus, paymentStatusHi } = applyPaymentMethod(finalTotal, paymentMethod));
    }

    transaction = await sequelize.transaction();

    const order = await Order.create({
      userId: req.user.id,
      orderType,
      total: finalTotal,
      advance: calculatedAdvance,
      gstAmount: calculatedGst,
      paymentMethod: paymentMethod || 'Bank Transfer',
      paymentStatus,
      paymentStatusHi,
      gstNumber: applyGst ? gstNumber : null,
      shippingAddress: shippingAddress || null,
      idempotencyKey: idempotencyKey || null,
      status: 'Pending',
      statusHi: 'लंबित',
      deliveryDate: shippingAddress?.deliveryDate || null
    }, { transaction });

    for (const vItem of validatedItems) {
      vItem.orderId = order.id;
      await OrderItem.create(vItem, { transaction });
      if (vItem.productId) {
        await Product.increment('ordersCount', { by: 1, where: { id: vItem.productId }, transaction });
      }
    }

    await Timeline.create({
      status: 'pending',
      label: 'Requirement Received',
      labelHi: 'आवश्यकता प्राप्त हुई',
      done: true,
      date: new Date().toISOString(),
      orderId: order.id
    }, { transaction });

    await Timeline.create({
      status: 'processing',
      label: 'Quotation Shared',
      labelHi: 'कोटेशन भेजा गया',
      done: false,
      orderId: order.id
    }, { transaction });

    await transaction.commit();
    
    // Fetch complete order with associations
    const createdOrder = await Order.findByPk(order.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' }
      ]
    });

    res.status(201).json(attachQuotationInfo(createdOrder));
  } catch (error) {
    if (transaction) await transaction.rollback();
    // Two truly-simultaneous requests carrying the same idempotencyKey can both pass
    // the pre-check above (neither commit has happened yet) and both attempt to
    // insert — UNIQUE(userId, idempotencyKey) then rejects the loser. Rather than
    // surface that as a raw 500, fall back to the same "return the existing order"
    // behavior the pre-check does for the non-racing case.
    if (error.name === 'SequelizeUniqueConstraintError' && req.body.idempotencyKey) {
      const existingOrder = await Order.findOne({
        where: { idempotencyKey: req.body.idempotencyKey, userId: req.user.id },
        include: [{ model: OrderItem, as: 'items' }, { model: Timeline, as: 'timeline' }]
      });
      if (existingOrder) {
        return res.status(200).json(attachQuotationInfo(existingOrder));
      }
    }
    console.error('Error creating order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get all orders (admin gets all, user gets own)
// @route   GET /api/orders
// @access  Private
export const getOrders = async (req, res) => {
  try {
    const where = req.user.role === 'admin' ? {} : { userId: req.user.id };
    
    const orders = await Order.findAll({
      where,
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' },
        { model: User, as: 'user', attributes: ['name', 'phone'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json(orders.map(attachQuotationInfo));
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Private
export const getOrderById = async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' },
        { model: User, as: 'user', attributes: ['name', 'phone', 'email', 'companyName'] }
      ]
    });

    if (order) {
      if (req.user.role !== 'admin' && order.userId !== req.user.id) {
        return res.status(403).json({ message: 'Not authorized to view this order' });
      }
      res.json(attachQuotationInfo(order));
    } else {
      res.status(404).json({ message: 'Order not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Pay for an existing order (e.g. one that started as Pending Quotation and
//          has since had all its custom items quoted and accepted). Order creation
//          (addOrderItems) is the only other place payment gets set — both funnel
//          through the same calculateGstAndTotal/applyPaymentMethod helpers.
// Shared by payOrder (instant, simulated) and verifyRazorpayPayment (gated on a
// verified signature) — both recompute total/gst/advance from persisted
// OrderItem rows the same way, then write identical Timeline entries. Kept as
// one function so the two paths can never quietly drift apart.
// `extraFields` merges into the order.update (e.g. razorpayPaymentId).
// `writeInitiatedEvent` is false for the Razorpay path, which already logged
// its own "payment initiated" event when the Razorpay order was created —
// writing it again at verify time would misrepresent when payment actually started.
const finalizeOrderPayment = async (order, paymentMethod, { extraFields = {}, writeInitiatedEvent = true } = {}) => {
  const subtotal = sumPricedItems(order.items);
  const { gstAmount, total } = calculateGstAndTotal(subtotal, order.gstNumber);
  const { advance, paymentStatus, paymentStatusHi } = applyPaymentMethod(total, paymentMethod);

  const transaction = await sequelize.transaction();
  try {
    await order.update({ total, gstAmount, advance, paymentMethod, paymentStatus, paymentStatusHi, ...extraFields }, { transaction });

    const now = new Date().toISOString();
    if (writeInitiatedEvent) {
      await Timeline.create({
        status: 'payment_initiated', label: 'Payment Initiated', labelHi: 'भुगतान शुरू हुआ',
        done: true, date: now, orderId: order.id
      }, { transaction });
    }
    await Timeline.create({
      status: 'payment_paid', label: 'Payment Paid', labelHi: 'भुगतान हो गया',
      done: true, date: now, orderId: order.id
    }, { transaction });

    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }

  return Order.findByPk(order.id, {
    include: [
      { model: OrderItem, as: 'items' },
      { model: Timeline, as: 'timeline' }
    ]
  });
};

// @route   POST /api/orders/:id/pay
// @access  Private (order owner only)
export const payOrder = async (req, res) => {
  try {
    const { paymentMethod } = req.body;
    if (paymentMethod !== 'pay_now' && paymentMethod !== 'advance') {
      return res.status(400).json({ message: 'paymentMethod must be pay_now or advance' });
    }

    const order = await Order.findByPk(req.params.id, {
      include: [{ model: OrderItem, as: 'items' }]
    });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (order.userId !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to pay for this order' });
    }

    // Never trust client-side eligibility — sweep expired quotations first, then
    // independently recompute from persisted OrderItem rows.
    await expireStaleQuotations(order.id);

    const reason = getPaymentIneligibilityReason(order);
    if (reason) {
      return res.status(400).json({ message: PAYMENT_INELIGIBLE_MESSAGES[reason], reason });
    }

    const updatedOrder = await finalizeOrderPayment(order, paymentMethod);
    res.json(attachQuotationInfo(updatedOrder));
  } catch (error) {
    console.error('Error paying for order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Start a real (test-mode) Razorpay payment for an order — creates a
//          Razorpay order for whatever amount this paymentMethod implies, but
//          does NOT mark the order paid. Only verifyRazorpayPayment does that,
//          once it's confirmed a real signature, not just a client's say-so.
// @route   POST /api/orders/:id/razorpay/create
// @access  Private (order owner only)
export const createRazorpayOrder = async (req, res) => {
  try {
    const { paymentMethod } = req.body;
    if (paymentMethod !== 'pay_now' && paymentMethod !== 'advance') {
      return res.status(400).json({ message: 'paymentMethod must be pay_now or advance' });
    }

    const order = await Order.findByPk(req.params.id, {
      include: [{ model: OrderItem, as: 'items' }]
    });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (order.userId !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to pay for this order' });
    }

    await expireStaleQuotations(order.id);
    const reason = getPaymentIneligibilityReason(order);
    if (reason) {
      return res.status(400).json({ message: PAYMENT_INELIGIBLE_MESSAGES[reason], reason });
    }

    const subtotal = sumPricedItems(order.items);
    const { total } = calculateGstAndTotal(subtotal, order.gstNumber);
    const { advance } = applyPaymentMethod(total, paymentMethod);
    const payableAmount = paymentMethod === 'pay_now' ? total : advance;

    // Razorpay amounts are integer paise, not rupees.
    const razorpayOrder = await getRazorpayClient().orders.create({
      amount: Math.round(payableAmount * 100),
      currency: 'INR',
      receipt: order.id,
      notes: { orderId: order.id, paymentMethod }
    });

    await order.update({ razorpayOrderId: razorpayOrder.id });
    await Timeline.create({
      status: 'payment_initiated', label: 'Payment Initiated', labelHi: 'भुगतान शुरू हुआ',
      done: true, date: new Date().toISOString(), orderId: order.id
    });

    res.json({
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID
    });
  } catch (error) {
    console.error('Error creating Razorpay order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Verify a completed Razorpay (test-mode) checkout and, only if the
//          signature is genuine, mark the order paid. This is the ONLY place
//          that ever trusts a Razorpay payment — the frontend's own "success"
//          callback is never sufficient on its own, since a malicious client
//          could call this route directly claiming any payment succeeded.
// @route   POST /api/orders/:id/razorpay/verify
// @access  Private (order owner only)
export const verifyRazorpayPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentMethod } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Missing payment verification fields' });
    }
    if (paymentMethod !== 'pay_now' && paymentMethod !== 'advance') {
      return res.status(400).json({ message: 'paymentMethod must be pay_now or advance' });
    }

    const order = await Order.findByPk(req.params.id, {
      include: [{ model: OrderItem, as: 'items' }]
    });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (order.userId !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to pay for this order' });
    }
    if (!order.razorpayOrderId || order.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({ message: 'This payment does not match a Razorpay order created for this order' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ message: 'Payment signature verification failed' });
    }

    // Never trust eligibility either, even past a verified signature — re-sweep
    // and re-check exactly as payOrder does, in case quotations expired or this
    // was already verified once (double submission) while checkout was open.
    await expireStaleQuotations(order.id);
    const reason = getPaymentIneligibilityReason(order);
    if (reason) {
      return res.status(400).json({ message: PAYMENT_INELIGIBLE_MESSAGES[reason], reason });
    }

    const updatedOrder = await finalizeOrderPayment(order, paymentMethod, {
      extraFields: { razorpayPaymentId: razorpay_payment_id },
      writeInitiatedEvent: false
    });
    res.json(attachQuotationInfo(updatedOrder));
  } catch (error) {
    console.error('Error verifying Razorpay payment:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update order status
// @route   PUT /api/orders/:id
// @access  Private/Admin
export const updateOrder = async (req, res) => {
  try {
    const { status, statusHi, paymentStatus } = req.body;

    const order = await Order.findByPk(req.params.id);
    if (order) {
      const statusChanged = status && status !== order.status;

      await order.update({
        status: status || order.status,
        statusHi: statusHi || order.statusHi,
        paymentStatus: paymentStatus || order.paymentStatus
      });

      // Keep the customer-facing Timeline in sync with the status the admin just set —
      // without this, an order could show status: 'Delivered' while its own progress
      // timeline still says the second step never happened.
      if (statusChanged) {
        await Timeline.create({
          status: status.toLowerCase(),
          label: status,
          labelHi: statusHi || status,
          done: true,
          date: new Date().toISOString(),
          orderId: order.id
        });
      }

      const updatedOrder = await Order.findByPk(order.id, {
        include: [
          { model: OrderItem, as: 'items' },
          { model: Timeline, as: 'timeline' }
        ]
      });

      res.json(attachQuotationInfo(updatedOrder));
    } else {
      res.status(404).json({ message: 'Order not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get aggregated analytics for the authenticated user's own orders,
//          optionally scoped to a date range
// @route   GET /api/orders/analytics/summary?from=yyyy-mm-dd&to=yyyy-mm-dd
// @access  Private
export const getAnalytics = async (req, res) => {
  try {
    const { from, to } = req.query;
    const where = { userId: req.user.id };
    if (from || to) {
      // Both are IST calendar dates (this app's one-and-only timezone rule) —
      // the explicit +05:30 offset anchors each boundary to IST midnight
      // regardless of the server's own local timezone.
      where.createdAt = {};
      if (from) where.createdAt[Op.gte] = new Date(`${from}T00:00:00.000+05:30`);
      if (to) where.createdAt[Op.lte] = new Date(`${to}T23:59:59.999+05:30`);
    }

    const orders = await Order.findAll({
      where,
      include: [{ model: OrderItem, as: 'items' }],
      order: [['createdAt', 'DESC']]
    });

    const totalOrders = orders.length;
    const delivered = orders.filter(o => o.status === 'Delivered').length;
    const cancelled = orders.filter(o => o.status === 'Cancelled').length;
    const failed = orders.filter(o => o.status === 'Failed').length;
    const activeOrders = totalOrders - delivered - cancelled - failed;

    const totalSpent = orders.reduce((s, o) => s + o.total, 0);
    const gstPaid = orders.reduce((s, o) => s + (o.gstAmount || 0), 0);
    const advancePaid = orders
      .filter(o => o.paymentStatus === 'Advance Paid')
      .reduce((s, o) => s + (o.advance || 0), 0);
    const paidAmount = orders.reduce((s, o) => {
      if (o.paymentStatus === 'Paid') return s + o.total;
      if (o.paymentStatus === 'Advance Paid') return s + (o.advance || 0);
      return s;
    }, 0);
    const pendingDues = totalSpent - paidAmount;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalSpent / totalOrders) : 0;

    const immediateOrders = orders.filter(o => o.orderType === 'now').length;
    const scheduledOrders = orders.filter(o => o.orderType === 'later').length;

    // Delivery timing has no dedicated "delivered at" timestamp in the schema yet,
    // so these stay real-but-zero until that data exists rather than being estimated.
    const onTimeDeliveries = 0;
    const lateDeliveries = 0;
    const avgDeliveryDays = 0;

    // Last 6 months, oldest first, real counts/spend from this user's orders
    const now = new Date();
    const monthlyOrders = [];
    for (let i = 5; i >= 0; i--) {
      const bucket = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthOrders = orders.filter(o => {
        const d = new Date(o.createdAt);
        return d.getFullYear() === bucket.getFullYear() && d.getMonth() === bucket.getMonth();
      });
      monthlyOrders.push({
        month: MONTH_LABELS_EN[bucket.getMonth()],
        count: monthOrders.length,
        spent: monthOrders.reduce((s, o) => s + o.total, 0)
      });
    }

    // Category spend, keyed by the catName recorded on each order item
    const categories = await Category.findAll();
    const catByName = new Map(categories.map(c => [c.nameEn, c]));
    const categoryAgg = new Map();
    for (const order of orders) {
      for (const item of order.items) {
        const key = item.catName || 'Other';
        if (!categoryAgg.has(key)) categoryAgg.set(key, { spent: 0, orderIds: new Set() });
        const agg = categoryAgg.get(key);
        agg.spent += (item.price || 0) * item.qty;
        agg.orderIds.add(order.id);
      }
    }
    const categorySpend = Array.from(categoryAgg.entries())
      .map(([name, agg], idx) => {
        const cat = catByName.get(name);
        return {
          nameEn: name,
          nameHi: cat?.nameHi || name,
          spent: agg.spent,
          orders: agg.orderIds.size,
          color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
          icon: cat?.icon || '📦'
        };
      })
      .sort((a, b) => b.spent - a.spent);

    // Top products, keyed by product id (falling back to name for custom items)
    const productAgg = new Map();
    for (const order of orders) {
      for (const item of order.items) {
        const key = item.productId || item.nameEn;
        if (!key) continue;
        if (!productAgg.has(key)) {
          productAgg.set(key, { nameEn: item.nameEn, nameHi: item.nameHi, timesOrdered: 0, totalQty: 0, lastOrdered: order.createdAt });
        }
        const agg = productAgg.get(key);
        agg.timesOrdered += 1;
        agg.totalQty += item.qty;
        if (new Date(order.createdAt) > new Date(agg.lastOrdered)) agg.lastOrdered = order.createdAt;
      }
    }
    const topProducts = Array.from(productAgg.values())
      .sort((a, b) => b.timesOrdered - a.timesOrdered || b.totalQty - a.totalQty)
      .slice(0, 3)
      .map(p => ({ ...p, lastOrdered: formatDMY(new Date(p.lastOrdered)) }));

    // Recent activity, sourced from real Timeline entries across this user's orders
    const timelineEntries = totalOrders === 0 ? [] : await Timeline.findAll({
      where: { orderId: orders.map(o => o.id), done: true },
      order: [['date', 'DESC']],
      limit: 4
    });
    const orderById = new Map(orders.map(o => [o.id, o]));
    const recentActivity = timelineEntries
      .filter(t => orderById.has(t.orderId))
      .map(t => {
        const order = orderById.get(t.orderId);
        const shortId = order.id.slice(0, 8);
        return {
          messageEn: `${t.label} — Order #${shortId}`,
          messageHi: `${t.labelHi} — ऑर्डर #${shortId}`,
          date: t.date ? formatDMY(new Date(t.date)) : '',
          color: order.status === 'Cancelled' ? '#6b7280' : order.status === 'Delivered' ? '#16a34a' : '#2563eb',
          icon: order.status === 'Cancelled' ? '❌' : order.status === 'Delivered' ? '✅' : '📦'
        };
      });

    res.json({
      totalOrders, activeOrders, delivered, cancelled, failed,
      totalSpent, paidAmount, pendingDues, advancePaid, savedAmount: 0, gstPaid, avgOrderValue,
      onTimeDeliveries, lateDeliveries, avgDeliveryDays,
      immediateOrders, scheduledOrders,
      monthlyOrders, categorySpend, topProducts, recentActivity
    });
  } catch (error) {
    console.error('Error building analytics:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete order
// @route   DELETE /api/orders/:id
// @access  Private/Admin
export const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id);

    if (order) {
      await order.destroy();
      res.json({ message: 'Order removed' });
    } else {
      res.status(404).json({ message: 'Order not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};
