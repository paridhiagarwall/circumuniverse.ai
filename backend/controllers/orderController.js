import { Op } from 'sequelize';
import crypto from 'node:crypto';
import { Order, OrderItem, OrderCharge, Timeline, Product, User, Category, Subcategory, Quotation, Payment, sequelize } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { ORDER_STATUSES, isOrderStatus, canTransition, ADMIN_SETTABLE_PAYMENT_STATUSES } from '../utils/orderState.js';
import { assertWithinPlan, sendPlanLimit } from '../utils/entitlements.js';
import { isValidMobileForCountry, mobileValidationMessage, normalizeNationalNumber } from '../utils/phoneValidation.js';
import { isOwnUploadUrl } from '../config/supabaseStorage.js';
import getRazorpayClient from '../config/razorpay.js';
import { recordAdminAction } from '../utils/auditLog.js';
import { getSetting, getPaymentCredentials } from '../utils/settings.js';
import { issueCreditNoteForRefund } from './invoiceController.js';
import { loadTiers } from '../utils/priceTiers.js';
import { unitPriceFor, loadCustomerPrices, loadGroupDiscount } from '../utils/pricing.js';
import { reserveStock, releaseStock, restoreStockForOrder, StockError } from '../utils/stock.js';
import { applyCharges, chargesOf, ensureCharges, computeCharges, loadChargeSettings, countDeliveredOrders } from '../utils/charges.js';
import { notifyOrderPlaced, notifyOrderStatusChanged, notifyPaymentReceived } from '../utils/orderNotifications.js';
import { can, isStaffRole } from '../utils/permissions.js';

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
export const calculateGstAndTotal = (subtotal, gstNumber, charges = { freight: 0, discountPercent: 0 }) => {
  const { gstAmount, total, discount, freight } = applyCharges(subtotal, charges, !!gstNumber);
  return { gstAmount, total, discount, freight };
};

// Timeline has no createdAt column (see models/Timeline.js) — every row sets
// its own `date` explicitly instead, and this include order is what actually
// keeps the tracking UI in real chronological order. Without it, Postgres
// returns rows in arbitrary physical order, which visibly scrambled events
// like "Payment Paid" rendering before "Payment Initiated". Rows with no date
// (done:false "what's next" placeholders) sort last — Postgres's ASC default
// is NULLS LAST.
const TIMELINE_ORDER = [[{ model: Timeline, as: 'timeline' }, 'date', 'ASC']];

// Removes a not-yet-happened placeholder step (e.g. "Remaining Payment
// Pending", "Ready to Dispatch") once the real event it was anticipating
// actually happens — otherwise it lingers, sorted after that real event by
// NULLS LAST, looking like a step still pending after the thing it was
// waiting for already occurred.
// orderId is globally unique and callers only pass the id of an order they already
// loaded inside their own workspace, so this needs no tenant filter of its own.
const clearPendingTimelineStep = (orderId, status, transaction) =>
  Timeline.destroy({ where: { orderId, status, done: false }, transaction });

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
  const { total } = calculateGstAndTotal(subtotal, order.gstNumber, chargesOf(order));
  if (total <= 0) return 'zero_payable_amount';
  // 'Advance Paid' means "still owes the remaining balance" for a scheduled
  // order — it must NOT block further payment. Only a fully-settled order
  // (paymentStatus 'Paid') is actually ineligible for more payment.
  if (order.paymentStatus === 'Paid') return 'already_paid';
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
        tenantId: q.tenantId,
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
  const db = tenantDb(req.tenantId);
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
      const existingOrder = await db.Order.findOne({
        where: { idempotencyKey, userId: req.user.id },
        include: [
          { model: OrderItem, as: 'items' },
          { model: Timeline, as: 'timeline' }
        ],
        order: TIMELINE_ORDER
      });
      if (existingOrder) {
        return res.status(200).json(attachQuotationInfo(existingOrder));
      }
    }

    // A replayed request returned above without creating anything, so it never
    // counts against the plan; only a genuinely new order does.
    try { await assertWithinPlan(req.tenantId, 'order'); } catch (limitError) {
      if (sendPlanLimit(res, limitError)) return;
      throw limitError;
    }

    let calculatedTotal = 0;
    const validatedItems = [];
    const tiersByProduct = await loadTiers(items.filter((i) => i.type === 'product').map((i) => i.productId));
    const customerPrices = await loadCustomerPrices(req.tenantId, req.user.id, items.filter((i) => i.type === 'product').map((i) => i.productId));
    const groupDiscountPercent = await loadGroupDiscount(req.tenantId, req.user.id);

    for (const item of items) {
      if (!isValidQty(item.qty)) {
        return res.status(400).json({ message: qtyErrorMessage(item.qty) });
      }

      if (item.type === 'product' && item.productId) {
        const product = await db.Product.findByPk(item.productId, {
          include: [
            { model: Category, as: 'category' },
            { model: Subcategory, as: 'subcategory' }
          ]
        });

        if (!product || product.deletedAt) {
          return res.status(404).json({ message: `Product not found: ${item.productId}` });
        }

        if (!product.inStock) {
          return res.status(400).json({ message: `Product is out of stock: ${product.nameEn}` });
        }

        // Quantity price breaks (issue #107): decided here from the product's own
        // tiers, never from a client-sent price. OrderItem.price stores the
        // unit price actually charged, so every later total recomputed from
        // the items stays consistent with it.
        const { unitPrice } = unitPriceFor({ basePrice: product.price, tiers: tiersByProduct[product.id], qty: item.qty, customerPrice: customerPrices[product.id], groupDiscountPercent });
        calculatedTotal += unitPrice * item.qty;

        validatedItems.push({
          productId: product.id,
          type: 'product',
          nameEn: product.nameEn,
          nameHi: product.nameHi,
          price: unitPrice,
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

    // Freight and the repeat-customer discount come from the owner's settings
    // (both off by default) and are decided here on the server, never taken
    // from the client; they are frozen on the order (OrderCharge).
    const chargeSettings = await loadChargeSettings(req.tenantId);
    const orderCharges = computeCharges({
      subtotal: calculatedTotal,
      freight: chargeSettings.freight,
      loyalty: chargeSettings.loyalty,
      deliveredCount: await countDeliveredOrders(req.user.id, req.tenantId)
    });
    const { gstAmount: calculatedGst, total: finalTotal } = calculateGstAndTotal(calculatedTotal, applyGst ? gstNumber : null, orderCharges);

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
      if (paymentMethod === 'pay_now' || paymentMethod === 'scheduled') {
        return res.status(400).json({ message: 'Payment cannot be initiated until pricing is confirmed. This order is pending quotation.' });
      }
      paymentStatus = 'Pending Quotation';
      paymentStatusHi = 'कोटेशन लंबित';
    } else {
      ({ advance: calculatedAdvance, paymentStatus, paymentStatusHi } = applyPaymentMethod(finalTotal, paymentMethod));
    }

    transaction = await sequelize.transaction();

    const order = await db.Order.create({
      userId: req.user.id,
      orderType,
      total: finalTotal,
      advance: calculatedAdvance,
      gstAmount: calculatedGst,
      // Every priced order pays via the Razorpay create->verify flow after
      // creation now, never instantly at creation — paymentMethod stays
      // null until that completes (see createRazorpayOrder).
      paymentMethod: paymentMethod || null,
      paymentStatus,
      paymentStatusHi,
      gstNumber: applyGst ? gstNumber : null,
      shippingAddress: shippingAddress || null,
      idempotencyKey: idempotencyKey || null,
      status: 'Pending',
      statusHi: 'लंबित',
      deliveryDate: shippingAddress?.deliveryDate || null
    }, { transaction });

    if (orderCharges.freight > 0 || orderCharges.discountPercent > 0) {
      await db.OrderCharge.create({ orderId: order.id, ...orderCharges }, { transaction });
    }

    for (const vItem of validatedItems) {
      vItem.orderId = order.id;
      await db.OrderItem.create(vItem, { transaction });
      if (vItem.productId) {
        await Product.increment('ordersCount', { by: 1, where: { id: vItem.productId }, transaction });
      }
    }

    // Tracked products only (issue #156/#157): atomically takes stock, or
    // throws StockError (rolled back below, answered as a 400) if it ran out
    // between the check above and now.
    await reserveStock(validatedItems, order.id, transaction);

    if (isPendingQuotation) {
      // Genuinely a bare requirement at this point — nothing priced, nothing
      // payable — so the quotation-oriented wording is accurate: an admin
      // still has to price it before this becomes a real payable order.
      await db.Timeline.create({
        status: 'pending',
        label: 'Requirement Received',
        labelHi: 'आवश्यकता प्राप्त हुई',
        done: true,
        date: new Date().toISOString(),
        orderId: order.id
      }, { transaction });

      await db.Timeline.create({
        status: 'processing',
        label: 'Quotation Shared',
        labelHi: 'कोटेशन भेजा गया',
        done: false,
        orderId: order.id
      }, { transaction });
    } else {
      // A priced catalog order (Order Now or Schedule for Later) — the
      // quotation-flow wording above doesn't apply, no quotation is involved.
      // Payment-lifecycle steps (Payment Initiated/Paid, etc.) get appended
      // by createRazorpayOrder/finalizeOrderPayment as they actually happen.
      await db.Timeline.create({
        status: 'order_placed',
        label: 'Order Placed',
        labelHi: 'ऑर्डर दिया गया',
        done: true,
        date: new Date().toISOString(),
        orderId: order.id
      }, { transaction });
    }

    await transaction.commit();

    // Fetch complete order with associations
    const createdOrder = await db.Order.findByPk(order.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' }
      ],
      order: TIMELINE_ORDER
    });

    // Gated by the customer's own notificationPrefs.orderUpdates (#129, #152) —
    // never allowed to fail order creation itself (see notifyOrderPlaced).
    await notifyOrderPlaced(req.user.id, createdOrder);

    res.status(201).json(attachQuotationInfo(createdOrder));
  } catch (error) {
    if (transaction) await transaction.rollback();
    if (error instanceof StockError) {
      return res.status(400).json({ message: error.message });
    }
    // Two truly-simultaneous requests carrying the same idempotencyKey can both pass
    // the pre-check above (neither commit has happened yet) and both attempt to
    // insert — UNIQUE(userId, idempotencyKey) then rejects the loser. Rather than
    // surface that as a raw 500, fall back to the same "return the existing order"
    // behavior the pre-check does for the non-racing case.
    if (error.name === 'SequelizeUniqueConstraintError' && req.body.idempotencyKey) {
      const existingOrder = await db.Order.findOne({
        where: { idempotencyKey: req.body.idempotencyKey, userId: req.user.id },
        include: [{ model: OrderItem, as: 'items' }, { model: Timeline, as: 'timeline' }],
        order: TIMELINE_ORDER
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
  const db = tenantDb(req.tenantId);
  try {
    const isAdmin = can(req, 'order.read_all');
    const where = isAdmin ? {} : { userId: req.user.id };

    // Admin-only filters (issue #83: the admin list had no search by customer,
    // order id, or date range). Customers only ever see their own orders, so
    // these are ignored for them rather than changing that behavior.
    if (isAdmin) {
      const search = (req.query.search || '').trim();
      if (search) {
        const like = { [Op.iLike]: `%${search}%` };
        where[Op.or] = [
          { id: like },
          { '$user.name$': like },
          { '$user.email$': like },
          { '$user.phone$': like }
        ];
      }
      const { from, to } = req.query;
      if (from || to) {
        where.createdAt = {};
        if (from) where.createdAt[Op.gte] = new Date(`${from}T00:00:00.000+05:30`);
        if (to) where.createdAt[Op.lte] = new Date(`${to}T23:59:59.999+05:30`);
      }
    }

    const orders = await db.Order.findAll({
      where,
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' },
        { model: OrderCharge, as: 'charges' },
        { model: User, as: 'user', attributes: ['name', 'phone', 'email'] }
      ],
      order: [['createdAt', 'DESC'], ...TIMELINE_ORDER]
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
  const db = tenantDb(req.tenantId);
  try {
    const order = await db.Order.findByPk(req.params.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' },
        { model: OrderCharge, as: 'charges' },
        { model: User, as: 'user', attributes: ['name', 'phone', 'email', 'companyName'] }
      ],
      order: TIMELINE_ORDER
    });

    if (order) {
      if (!can(req, 'order.read_all') && order.userId !== req.user.id) {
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
// verified signature) — both write the same shape of order.update + Timeline
// entries. Kept as one function so the two paths can never quietly drift apart.
// Unlike the old version, this does NOT derive advance/paymentStatus itself —
// callers compute and pass them, because they now come from two genuinely
// different sources of truth: payOrder still hand-computes via
// applyPaymentMethod (its own frozen, simulated behavior); verifyRazorpayPayment
// reads them from Razorpay's own order state (real amount_paid/amount_due),
// which is the only correct source once partial payments are involved — a
// hand-computed 20%/100% split can't know what's actually been paid so far.
// `extraFields` merges into the order.update (e.g. razorpayPaymentId).
// `writeInitiatedEvent` is false for the Razorpay path, which already logged
// its own "payment initiated" event when the Razorpay order was created —
// writing it again at verify time would misrepresent when payment actually started.
// `fullyPaid` picks the Timeline wording: for an Order Now order, "Payment
// Paid"; for a Schedule for Later order, "Partial Payment Paid" (with a
// "Remaining Payment Pending" placeholder for what's next) until the balance
// actually reaches zero, then "Full Payment Paid" — matching the two
// distinct lifecycles the business actually has, not one generic label for
// both. Once fully paid, a "Ready to Dispatch" placeholder is appended so
// the tracker always shows what's next until an admin marks it Dispatched.
const finalizeOrderPayment = async (order, { paymentMethod, advance, paymentStatus, paymentStatusHi, fullyPaid = true, extraFields = {}, writeInitiatedEvent = true }) => {
  const db = tenantDb(order.tenantId);
  await ensureCharges(order);
  const subtotal = sumPricedItems(order.items);
  const { gstAmount, total } = calculateGstAndTotal(subtotal, order.gstNumber, chargesOf(order));
  // Driven by paymentMethod (the mechanism actually used for THIS payment),
  // not order.orderType — they're always consistent in production (Checkout
  // keeps them aligned), but paymentMethod is what this function already
  // receives directly, so there's no reason to trust a second field for it.
  const isScheduled = paymentMethod === 'scheduled';

  // The order's own workflow status (badge shown on OrderDetails/MyOrders)
  // never advanced past "Pending" on its own — only an admin's manual
  // updateOrder call moved it, so a customer could see "Payment Paid" done
  // in the tracking timeline right next to a "PENDING" badge at the top of
  // the same page. Any real payment landing means the order has genuinely
  // moved past "just placed, nothing's happened yet."
  const statusAdvance = order.status === 'Pending'
    ? { status: 'Processing', statusHi: 'प्रोसेसिंग में' }
    : {};

  const transaction = await sequelize.transaction();
  try {
    await order.update({ total, gstAmount, advance, paymentMethod, paymentStatus, paymentStatusHi, ...statusAdvance, ...extraFields }, { transaction });

    const now = new Date().toISOString();
    if (writeInitiatedEvent) {
      await db.Timeline.create({
        status: 'payment_initiated', label: 'Payment Initiated', labelHi: 'भुगतान शुरू हुआ',
        done: true, date: now, orderId: order.id
      }, { transaction });
    }

    if (fullyPaid) {
      await db.Timeline.create(
        isScheduled
          ? { status: 'full_payment_paid', label: 'Full Payment Paid', labelHi: 'पूरा भुगतान हो गया', done: true, date: now, orderId: order.id }
          : { status: 'payment_paid', label: 'Payment Paid', labelHi: 'भुगतान हो गया', done: true, date: now, orderId: order.id },
        { transaction }
      );
      await clearPendingTimelineStep(order.id, 'remaining_payment_pending', transaction);
      await db.Timeline.create({
        status: 'ready_to_dispatch', label: 'Ready to Dispatch', labelHi: 'डिस्पैच के लिए तैयार',
        done: false, orderId: order.id
      }, { transaction });
    } else {
      await db.Timeline.create({
        status: 'partial_payment_paid', label: `Partial Payment Paid (₹${advance} of ₹${total})`, labelHi: `आंशिक भुगतान हुआ (₹${total} में से ₹${advance})`,
        done: true, date: now, orderId: order.id
      }, { transaction });
      await clearPendingTimelineStep(order.id, 'remaining_payment_pending', transaction);
      await db.Timeline.create({
        status: 'remaining_payment_pending', label: 'Remaining Payment Pending', labelHi: 'शेष भुगतान लंबित',
        done: false, orderId: order.id
      }, { transaction });
    }

    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }

  // Gated by notificationPrefs.paymentAlerts (#129, #152) — never allowed to
  // fail the payment itself, which has already been committed above.
  await notifyPaymentReceived(order.userId, order, { fullyPaid });

  return db.Order.findByPk(order.id, {
    include: [
      { model: OrderItem, as: 'items' },
      { model: Timeline, as: 'timeline' }
    ],
    order: TIMELINE_ORDER
  });
};

// @route   POST /api/orders/:id/pay
// @access  Private (order owner only)
export const payOrder = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { paymentMethod } = req.body;
    if (paymentMethod !== 'pay_now' && paymentMethod !== 'advance') {
      return res.status(400).json({ message: 'paymentMethod must be pay_now or advance' });
    }

    const order = await db.Order.findByPk(req.params.id, {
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

    await ensureCharges(order);
    const reason = getPaymentIneligibilityReason(order);
    if (reason) {
      return res.status(400).json({ message: PAYMENT_INELIGIBLE_MESSAGES[reason], reason });
    }

    const subtotal = sumPricedItems(order.items);
    const { total } = calculateGstAndTotal(subtotal, order.gstNumber, chargesOf(order));
    const { advance, paymentStatus, paymentStatusHi } = applyPaymentMethod(total, paymentMethod);

    const updatedOrder = await finalizeOrderPayment(order, { paymentMethod, advance, paymentStatus, paymentStatusHi, fullyPaid: true });
    res.json(attachQuotationInfo(updatedOrder));
  } catch (error) {
    console.error('Error paying for order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};


// Constant-time comparison of two hex digests (signatures).
const safeEqualHex = (a, b) => {
  const x = Buffer.from(String(a), 'utf8');
  const y = Buffer.from(String(b), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const reloadOrder = (db, id) => db.Order.findByPk(id, {
  include: [{ model: OrderItem, as: 'items' }, { model: Timeline, as: 'timeline' }, { model: OrderCharge, as: 'charges' }],
  order: TIMELINE_ORDER
});

// Applies one confirmed gateway payment to an order, exactly once. Used by both
// the customer's browser callback (verify) and the gateway's own webhook, so the
// order ends up the same whichever arrives first, and the second is harmless.
// A row in Payment, unique on the gateway's payment id, is claimed FIRST: if two
// confirmations race, only one wins and the other reports `duplicate`.
export const settleRazorpayPayment = async ({ order, creds, razorpayPaymentId, source, paymentMethod }) => {
  const claimOrderId = order.id;
  const method = paymentMethod || order.paymentMethod;
  const razorpayOrder = await getRazorpayClient(creds).orders.fetch(order.razorpayOrderId);
  const alreadyPaid = (await Payment.sum('amount', { where: { orderId: claimOrderId, status: 'captured' } })) || 0;
  const delta = Math.max(0, razorpayOrder.amount_paid - alreadyPaid);

  // Money arriving for an order that was cancelled or refunded must not reopen
  // it. It is recorded so an admin can see it and refund it.
  const closed = order.status === 'Cancelled' || order.status === 'Failed' || order.paymentStatus === 'Refunded';

  let claim;
  try {
    claim = await Payment.create({
      tenantId: order.tenantId, orderId: claimOrderId, provider: 'razorpay', providerOrderId: order.razorpayOrderId,
      providerPaymentId: razorpayPaymentId, amount: delta, status: 'captured', source,
      note: closed ? 'Received after the order was cancelled; needs a refund' : null,
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') return { duplicate: true, order: await reloadOrder(tenantDb(order.tenantId), claimOrderId) };
    throw error;
  }

  if (closed) {
    await recordAdminAction({
      tenantId: order.tenantId, adminId: order.userId, action: 'payment_after_close', targetType: 'Order', targetId: order.id,
      details: { razorpayPaymentId, amount: delta / 100, status: order.status },
    });
    return { duplicate: false, closed: true, order: await reloadOrder(tenantDb(order.tenantId), claimOrderId) };
  }

  const advance = razorpayOrder.amount_paid / 100;
  const fullyPaid = razorpayOrder.amount_due === 0;
  try {
    const updated = await finalizeOrderPayment(order, {
      paymentMethod: method, advance,
      paymentStatus: fullyPaid ? 'Paid' : 'Advance Paid',
      paymentStatusHi: fullyPaid ? 'भुगतान हो गया' : 'अग्रिम भुगतान हो गया',
      fullyPaid, extraFields: { razorpayPaymentId }, writeInitiatedEvent: false,
    });
    return { duplicate: false, order: updated };
  } catch (error) {
    // Release the claim so the same payment can be applied on a retry.
    await claim.destroy();
    throw error;
  }
};

// @desc    Start (or resume) a real (test-mode) Razorpay payment for an
//          order. Does NOT mark the order paid — only verifyRazorpayPayment
//          does that, once it's confirmed a real signature, not just a
//          client's say-so.
//
//          Two paymentMethods, matching the two order-type choices made at
//          checkout — not a free-standing payment-method picker:
//            'pay_now'   — Order Now: single full-amount Razorpay order.
//            'scheduled' — Schedule for Later: one Razorpay order created
//                          ONCE with Razorpay's native partial_payment
//                          feature (first_payment_min_amount = 20% of
//                          total), which Razorpay itself tracks amount_paid/
//                          amount_due on — NOT a mandate/recurring payment,
//                          just an ordinary order the customer pays into
//                          more than once. See plan doc for the validated
//                          Razorpay-architecture reasoning.
//
//          If this order already has a Razorpay order that isn't fully
//          paid yet (i.e. a scheduled order's first 20% already landed),
//          REUSE it rather than creating a second one — the remaining
//          balance must be collected against the same razorpay_order_id.
// @route   POST /api/orders/:id/razorpay/create
// @access  Private (order owner only)
export const createRazorpayOrder = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { paymentMethod } = req.body;
    if (paymentMethod !== 'pay_now' && paymentMethod !== 'scheduled') {
      return res.status(400).json({ message: 'paymentMethod must be pay_now or scheduled' });
    }

    const order = await db.Order.findByPk(req.params.id, {
      include: [{ model: OrderItem, as: 'items' }]
    });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (order.userId !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to pay for this order' });
    }

    // Customers pay into the business's own gateway account. A business that has
    // not connected one cannot take online payment (never the platform's account).
    const creds = await getPaymentCredentials(order.tenantId);
    if (!creds) {
      return res.status(409).json({ code: 'PAYMENTS_NOT_CONFIGURED', message: 'Online payment is not set up for this business yet.' });
    }
    const razorpay = getRazorpayClient(creds);

    await expireStaleQuotations(order.id);
    await ensureCharges(order);
    const reason = getPaymentIneligibilityReason(order);
    if (reason) {
      return res.status(400).json({ message: PAYMENT_INELIGIBLE_MESSAGES[reason], reason });
    }

    if (order.razorpayOrderId) {
      const existing = await razorpay.orders.fetch(order.razorpayOrderId);
      if (existing.amount_due > 0) {
        // A retry (pay_now, or the first 20% of a scheduled order that never
        // completed) vs. actually collecting what's left of a scheduled
        // order's 80% — order.advance is what Razorpay has *confirmed* paid
        // so far (set only by finalizeOrderPayment on a verified success),
        // so it's the correct signal for which of the two this is.
        const retryingFirstInstallment = paymentMethod === 'pay_now' || !(order.advance > 0);
        const initiatedLabel = paymentMethod === 'pay_now'
          ? { status: 'payment_initiated', label: 'Payment Initiated', labelHi: 'भुगतान शुरू हुआ' }
          : retryingFirstInstallment
          ? { status: 'partial_payment_initiated', label: 'Partial Payment Initiated', labelHi: 'आंशिक भुगतान शुरू हुआ' }
          : { status: 'remaining_payment_initiated', label: 'Remaining Payment Initiated', labelHi: 'शेष भुगतान शुरू हुआ' };
        await db.Timeline.create({ ...initiatedLabel, done: true, date: new Date().toISOString(), orderId: order.id });

        return res.json({
          razorpayOrderId: existing.id,
          amount: existing.amount_due, // remaining balance only, not the full order amount
          currency: existing.currency,
          keyId: creds.keyId
        });
      }
      // amount_due === 0 here would mean fully paid, but getPaymentIneligibilityReason
      // above already blocks that case — falling through to create a fresh order
      // is unreachable in practice, kept only as a defensive fallback.
    }

    await ensureCharges(order);
    const subtotal = sumPricedItems(order.items);
    const { total } = calculateGstAndTotal(subtotal, order.gstNumber, chargesOf(order));

    const createParams = {
      amount: Math.round(total * 100),
      currency: 'INR',
      receipt: order.id,
      notes: { orderId: order.id, paymentMethod }
    };
    let firstPaymentAmount = createParams.amount;
    if (paymentMethod === 'scheduled') {
      firstPaymentAmount = Math.round(total * 0.20 * 100);
      createParams.partial_payment = true;
      createParams.first_payment_min_amount = firstPaymentAmount;
    }

    const razorpayOrder = await razorpay.orders.create(createParams);

    await order.update({ razorpayOrderId: razorpayOrder.id, paymentMethod });
    // No existing razorpayOrderId means this is necessarily the first (and,
    // for pay_now, only) installment.
    await db.Timeline.create(
      paymentMethod === 'pay_now'
        ? { status: 'payment_initiated', label: 'Payment Initiated', labelHi: 'भुगतान शुरू हुआ', done: true, date: new Date().toISOString(), orderId: order.id }
        : { status: 'partial_payment_initiated', label: 'Partial Payment Initiated', labelHi: 'आंशिक भुगतान शुरू हुआ', done: true, date: new Date().toISOString(), orderId: order.id }
    );

    res.json({
      razorpayOrderId: razorpayOrder.id,
      amount: firstPaymentAmount,
      currency: razorpayOrder.currency,
      keyId: creds.keyId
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
  const db = tenantDb(req.tenantId);
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentMethod } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Missing payment verification fields' });
    }
    if (paymentMethod !== 'pay_now' && paymentMethod !== 'scheduled') {
      return res.status(400).json({ message: 'paymentMethod must be pay_now or scheduled' });
    }

    const order = await db.Order.findByPk(req.params.id, {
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

    const creds = await getPaymentCredentials(order.tenantId);
    if (!creds) {
      return res.status(409).json({ code: 'PAYMENTS_NOT_CONFIGURED', message: 'Online payment is not set up for this business yet.' });
    }
    const expectedSignature = crypto
      .createHmac('sha256', creds.keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    if (!safeEqualHex(expectedSignature, razorpay_signature)) {
      return res.status(400).json({ message: 'Payment signature verification failed' });
    }

    // The same payment can be confirmed twice (a double submit, or the gateway's
    // webhook arriving first). That is not an error: answer with the order as it
    // already stands, without applying the payment again.
    const already = await Payment.findOne({ where: { tenantId: order.tenantId, provider: 'razorpay', providerPaymentId: razorpay_payment_id } });
    if (already) {
      return res.json(attachQuotationInfo(await reloadOrder(db, order.id)));
    }

    // Never trust eligibility either, even past a verified signature — re-sweep
    // and re-check exactly as payOrder does, in case quotations expired or this
    // was already verified once (double submission) while checkout was open.
    await expireStaleQuotations(order.id);
    await ensureCharges(order);
    const reason = getPaymentIneligibilityReason(order);
    if (reason) {
      return res.status(400).json({ message: PAYMENT_INELIGIBLE_MESSAGES[reason], reason });
    }

    const { order: updatedOrder } = await settleRazorpayPayment({ order, creds, razorpayPaymentId: razorpay_payment_id, source: 'verify', paymentMethod });
    res.json(attachQuotationInfo(updatedOrder));
  } catch (error) {
    console.error('Error verifying Razorpay payment:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Move a scheduled order's dispatch date. Capped at 2 uses per
//          order (business rule) — after that, the customer needs to
//          contact support rather than self-serve indefinitely.
// @route   PUT /api/orders/:id/reschedule
// @access  Private (order owner only)
export const rescheduleOrder = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { deliveryDate } = req.body;
    if (!deliveryDate) {
      return res.status(400).json({ message: 'A new dispatch date is required' });
    }

    const order = await db.Order.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (order.userId !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to reschedule this order' });
    }
    if (order.orderType !== 'later') {
      return res.status(400).json({ message: 'Only scheduled orders have a dispatch date to reschedule' });
    }
    if (['Dispatched', 'Delivered', 'Cancelled'].includes(order.status)) {
      return res.status(400).json({ message: `Cannot reschedule an order that is already ${order.status}` });
    }
    if (order.rescheduleCount >= 2) {
      return res.status(400).json({ message: 'This order has already been rescheduled the maximum of 2 times' });
    }

    // Never trust the client's date floor alone — same reasoning as every
    // other server-side re-validation in this file.
    const todayIST = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    todayIST.setHours(0, 0, 0, 0);
    const newDate = new Date(deliveryDate);
    if (Number.isNaN(newDate.getTime()) || newDate <= todayIST) {
      return res.status(400).json({ message: 'The new dispatch date must be in the future' });
    }

    await order.update({ deliveryDate, rescheduleCount: order.rescheduleCount + 1 });
    await db.Timeline.create({
      status: 'rescheduled',
      label: `Dispatch Rescheduled to ${deliveryDate}`,
      labelHi: `डिस्पैच की तारीख बदली गई: ${deliveryDate}`,
      done: true, date: new Date().toISOString(), orderId: order.id
    });

    const updatedOrder = await db.Order.findByPk(order.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' }
      ],
      order: TIMELINE_ORDER
    });
    res.json(attachQuotationInfo(updatedOrder));
  } catch (error) {
    console.error('Error rescheduling order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Refund a cancelled order's captured advance — a manual,
//          case-by-case admin action, never automatic on cancellation.
//          Supports a partial amount (defaults to the full advance paid).
// @route   POST /api/orders/:id/refund
// @access  Private/Admin
export const refundOrder = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { amount } = req.body;

    const order = await db.Order.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (order.status !== 'Cancelled') {
      return res.status(400).json({ message: 'Only a cancelled order can be refunded' });
    }
    if (!order.razorpayPaymentId || !(order.advance > 0)) {
      return res.status(400).json({ message: 'There is no captured payment on this order to refund' });
    }
    if (order.paymentStatus === 'Refunded') {
      return res.status(400).json({ message: 'This order has already been refunded' });
    }

    const refundAmount = amount != null ? Number(amount) : order.advance;
    if (!(refundAmount > 0) || refundAmount > order.advance) {
      return res.status(400).json({ message: `Refund amount must be between 0 and the ₹${order.advance} already paid` });
    }

    const creds = await getPaymentCredentials(order.tenantId);
    if (!creds) {
      return res.status(409).json({ code: 'PAYMENTS_NOT_CONFIGURED', message: 'Online payment is not set up for this business, so it cannot be refunded here.' });
    }

    // Claim the refund atomically before touching the gateway: two admins clicking
    // at once (or a retry) can never both refund the same payment.
    const previousPaymentStatus = order.paymentStatus;
    const [claimed] = await db.Order.update(
      { paymentStatus: 'Refund in progress' },
      { where: { id: order.id, paymentStatus: { [Op.notIn]: ['Refunded', 'Refund in progress'] } } }
    );
    if (!claimed) {
      return res.status(409).json({ message: 'A refund for this order is already in progress or done' });
    }
    try {
      await getRazorpayClient(creds).payments.refund(order.razorpayPaymentId, { amount: Math.round(refundAmount * 100) });
    } catch (gatewayError) {
      await db.Order.update({ paymentStatus: previousPaymentStatus }, { where: { id: order.id } });
      throw gatewayError;
    }

    await order.update({ paymentStatus: 'Refunded', paymentStatusHi: 'रिफंड हो गया' });
    await db.Timeline.create({
      status: 'refunded',
      label: `Refunded ₹${refundAmount}`,
      labelHi: `₹${refundAmount} रिफंड हो गया`,
      done: true, date: new Date().toISOString(), orderId: order.id
    });
    await issueCreditNoteForRefund(order, refundAmount);
    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id,
      action: 'refund_order',
      targetType: 'Order',
      targetId: order.id,
      details: { amount: refundAmount }
    });

    const updatedOrder = await db.Order.findByPk(order.id, {
      include: [
        { model: OrderItem, as: 'items' },
        { model: Timeline, as: 'timeline' }
      ],
      order: TIMELINE_ORDER
    });
    res.json(attachQuotationInfo(updatedOrder));
  } catch (error) {
    console.error('Error refunding order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// Shared by updateOrder and bulkUpdateOrderStatus — never let an order ship
// before it's actually fully paid (the server-side enforcement of "hold the
// order until the remaining balance is paid" for scheduled orders; the UI is
// a suggestion only, this is the real gate). Cancelling is always allowed
// regardless of payment state. Returns { ok: false, status, message } on a
// rejected transition, or { ok: true, order } with the fully reloaded order.
const applyOrderStatusUpdate = async (order, { status, statusHi, paymentStatus }, adminId) => {
  const db = tenantDb(order.tenantId);
  if (status !== undefined && status !== null && !isOrderStatus(status)) {
    return { ok: false, status: 400, message: `Unknown order status "${status}". Use one of: ${ORDER_STATUSES.join(', ')}.` };
  }
  if (status && !canTransition(order.status, status)) {
    return { ok: false, status: 400, message: `An order that is ${order.status} cannot be moved to ${status}.` };
  }
  if (paymentStatus && paymentStatus !== order.paymentStatus && !ADMIN_SETTABLE_PAYMENT_STATUSES.includes(paymentStatus)) {
    return { ok: false, status: 400, message: `Payment status "${paymentStatus}" cannot be set by hand (refunds go through the refund action).` };
  }
  const dispatchingStatuses = ['Dispatched', 'Delivered'];
  const effectivePaymentStatus = paymentStatus || order.paymentStatus;
  if (status && dispatchingStatuses.includes(status) && effectivePaymentStatus !== 'Paid') {
    return { ok: false, status: 400, message: `Cannot mark an order ${status} until it is fully paid (currently ${effectivePaymentStatus}).` };
  }

  const statusChanged = status && status !== order.status;
  const paymentChanged = paymentStatus && paymentStatus !== order.paymentStatus;
  const before = { status: order.status, paymentStatus: order.paymentStatus };

  await order.update({
    status: status || order.status,
    statusHi: statusHi || order.statusHi,
    paymentStatus: paymentStatus || order.paymentStatus
  });

  // Issue #82: Timeline entries never said which admin made the change.
  if ((statusChanged || paymentChanged) && adminId) {
    await recordAdminAction({
      tenantId: order.tenantId,
      adminId,
      action: 'update_order',
      targetType: 'Order',
      targetId: order.id,
      details: {
        ...(statusChanged && { status: { from: before.status, to: status } }),
        ...(paymentChanged && { paymentStatus: { from: before.paymentStatus, to: paymentStatus } })
      }
    });
  }

  // A cancelled order gives its stock back (once; see restoreStockForOrder).
  if (statusChanged && status === 'Cancelled') {
    await restoreStockForOrder(order.id);
  }

  // Keep the customer-facing Timeline in sync with the status the admin just set —
  // without this, an order could show status: 'Delivered' while its own progress
  // timeline still says the second step never happened.
  if (statusChanged) {
    if (status === 'Dispatched') {
      // Supersedes the "what's next" placeholder written once payment
      // completed — otherwise it lingers after the real Dispatched entry.
      await clearPendingTimelineStep(order.id, 'ready_to_dispatch', null);
    }
    await db.Timeline.create({
      status: status.toLowerCase(),
      label: status,
      labelHi: statusHi || status,
      done: true,
      date: new Date().toISOString(),
      orderId: order.id
    });

    // Gated by notificationPrefs.orderUpdates (#129, #152) — never allowed
    // to fail the admin's status update itself.
    await notifyOrderStatusChanged(order.userId, status, order.id);
  }

  const updatedOrder = await db.Order.findByPk(order.id, {
    include: [
      { model: OrderItem, as: 'items' },
      { model: Timeline, as: 'timeline' }
    ],
    order: TIMELINE_ORDER
  });

  return { ok: true, order: updatedOrder };
};

// @desc    Update order status
// @route   PUT /api/orders/:id
// @access  Private/Admin
export const updateOrder = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { status, statusHi, paymentStatus } = req.body;

    const order = await db.Order.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const result = await applyOrderStatusUpdate(order, { status, statusHi, paymentStatus }, req.user.id);
    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }
    res.json(attachQuotationInfo(result.order));
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update status on several orders at once (issue #79: every status
//          change was one order at a time via OrderDetails, no bulk action
//          existed on the admin order list)
// @route   PUT /api/orders/bulk/status
// @access  Private/Admin
export const bulkUpdateOrderStatus = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const { orderIds, status, statusHi } = req.body;

    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      return res.status(400).json({ message: 'orderIds must be a non-empty array' });
    }
    if (orderIds.length > 100) {
      return res.status(400).json({ message: 'Cannot update more than 100 orders at once' });
    }
    if (!status) {
      return res.status(400).json({ message: 'status is required' });
    }

    const orders = await db.Order.findAll({ where: { id: { [Op.in]: orderIds } } });
    const foundIds = new Set(orders.map((o) => o.id));

    const results = await Promise.all(orders.map(async (order) => {
      const outcome = await applyOrderStatusUpdate(order, { status, statusHi }, req.user.id);
      return outcome.ok
        ? { id: order.id, ok: true }
        : { id: order.id, ok: false, message: outcome.message };
    }));

    for (const id of orderIds) {
      if (!foundIds.has(id)) {
        results.push({ id, ok: false, message: 'Order not found' });
      }
    }

    const updated = results.filter((r) => r.ok).length;
    res.json({ updated, failed: results.length - updated, results });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get aggregated analytics for the authenticated user's own orders,
//          optionally scoped to a date range
// @route   GET /api/orders/analytics/summary?from=yyyy-mm-dd&to=yyyy-mm-dd
// @access  Private
export const getAnalytics = async (req, res) => {
  const db = tenantDb(req.tenantId);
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

    const orders = await db.Order.findAll({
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
    // A "business purchase" is simply an order GST was applied to — the
    // customer supplied a GSTIN, same signal Invoice/MyOrders use to badge it.
    const businessOrders = orders.filter(o => o.gstNumber).length;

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
    const categories = await db.Category.findAll();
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
    const timelineEntries = totalOrders === 0 ? [] : await db.Timeline.findAll({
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
      immediateOrders, scheduledOrders, businessOrders,
      monthlyOrders, categorySpend, topProducts, recentActivity
    });
  } catch (error) {
    console.error('Error building analytics:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// deleteOrder was removed (issue #78): admin-gated DELETE /api/orders/:id was
// routed but had zero frontend caller, and hard-deleting an Order cascades to
// wipe its OrderItem/Timeline/Quotation rows with no confirmation and no
// audit trail — a financial/GST record, and orders are meant to be retained
// (see the Delete Account dialog in AccountSettings.jsx, PR #251).

// @desc    Customer cancels their own order inside the owner-configured window
//          (issue #98). Disabled until the window is set; never after dispatch.
//          Refunds stay admin case-by-case, exactly as for an admin cancel.
// @route   POST /api/orders/:id/cancel
// @access  Private (order owner)
export const cancelOwnOrder = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const order = await db.Order.findByPk(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.userId !== req.user.id) return res.status(403).json({ message: 'Not authorized to cancel this order' });

    const { windowHours } = await getSetting('cancellation', req.tenantId);
    if (windowHours === null || windowHours === undefined) {
      return res.status(403).json({ message: 'Online cancellation is not available. Please contact support.' });
    }
    if (!['Pending', 'Processing'].includes(order.status)) {
      return res.status(400).json({ message: `This order is ${order.status} and can no longer be cancelled.` });
    }
    const ageHours = (Date.now() - new Date(order.createdAt).getTime()) / (60 * 60 * 1000);
    if (ageHours > windowHours) {
      return res.status(400).json({ message: `The ${windowHours}-hour cancellation window for this order has passed. Please contact support.` });
    }

    const result = await applyOrderStatusUpdate(order, { status: 'Cancelled', statusHi: 'रद्द' }, null);
    if (!result.ok) return res.status(result.status).json({ message: result.message });
    res.json(attachQuotationInfo(result.order));
  } catch (error) {
    console.error('Error cancelling order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    What freight and discount would apply to this customer for a given
//          subtotal, so checkout can show the same numbers the server will charge
// @route   GET /api/orders/charges-preview?subtotal=N
export const getChargesPreview = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const subtotal = Number(req.query.subtotal);
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      return res.status(400).json({ message: 'subtotal must be a non-negative number' });
    }
    const settings = await loadChargeSettings(req.tenantId);
    const charges = computeCharges({ subtotal, freight: settings.freight, loyalty: settings.loyalty, deliveredCount: await countDeliveredOrders(req.user.id, req.tenantId) });
    const { discount } = applyCharges(subtotal, charges, false);
    res.json({ freight: charges.freight, discountPercent: charges.discountPercent, discount });
  } catch (error) {
    console.error('Error computing charges preview:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Change quantities (or remove lines) on an order that has not been
//          paid for yet (issue #117). Product lines only; custom/quoted lines
//          are fixed. Everything the order's total depends on is recomputed on
//          the server: tiered unit price for the new quantity, stock, freight,
//          discount and GST.
// @route   PUT /api/orders/:id/edit   body: { items: [{ orderItemId, qty }] }  (qty 0 removes)
// @access  Private (order owner)
export const editOrder = async (req, res) => {
  const db = tenantDb(req.tenantId);
  let transaction = null;
  try {
    const edits = req.body?.items;
    if (!Array.isArray(edits) || edits.length === 0) {
      return res.status(400).json({ message: 'items must be a non-empty array' });
    }
    for (const e of edits) {
      if (!e || typeof e.orderItemId !== 'string' || !Number.isInteger(e.qty) || e.qty < 0 || e.qty > MAX_QTY) {
        return res.status(400).json({ message: `Each change needs an orderItemId and a whole-number qty from 0 to ${MAX_QTY.toLocaleString('en-IN')}` });
      }
    }
    if (new Set(edits.map((e) => e.orderItemId)).size !== edits.length) {
      return res.status(400).json({ message: 'Each item can only appear once' });
    }

    transaction = await sequelize.transaction();
    // Locks the row so a payment starting at the same moment waits for this
    // (or this waits for it) instead of both acting on stale totals.
    const order = await db.Order.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order) { await transaction.rollback(); return res.status(404).json({ message: 'Order not found' }); }
    if (order.userId !== req.user.id) { await transaction.rollback(); return res.status(403).json({ message: 'Not authorized to edit this order' }); }
    if (order.status !== 'Pending' || order.paymentStatus !== 'Payment Due') {
      await transaction.rollback();
      return res.status(400).json({ message: 'This order can no longer be edited. Only unpaid orders that have not been processed can be changed.' });
    }
    if (order.razorpayOrderId) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Payment has already been started for this order, so it can no longer be edited. You can cancel it and place a new one.' });
    }

    const items = await db.OrderItem.findAll({ where: { orderId: order.id }, transaction });
    const byId = new Map(items.map((i) => [i.id, i]));
    for (const e of edits) {
      const item = byId.get(e.orderItemId);
      if (!item) { await transaction.rollback(); return res.status(400).json({ message: 'One of the items is not part of this order' }); }
      if (item.type !== 'product') { await transaction.rollback(); return res.status(400).json({ message: `${item.nameEn} is a custom item and cannot be edited here` }); }
    }
    const remaining = items.filter((i) => {
      const e = edits.find((x) => x.orderItemId === i.id);
      return !(e && e.qty === 0);
    });
    if (remaining.length === 0) {
      await transaction.rollback();
      return res.status(400).json({ message: 'An order needs at least one item. Cancel the order instead.' });
    }

    const tiers = await loadTiers(items.map((i) => i.productId));
    const customerPrices = await loadCustomerPrices(order.tenantId, order.userId, items.map((i) => i.productId));
    const groupDiscountPercent = await loadGroupDiscount(order.tenantId, order.userId);
    for (const e of edits) {
      const item = byId.get(e.orderItemId);
      if (e.qty === item.qty) continue;
      const delta = e.qty - item.qty;
      if (delta > 0) {
        const product = await db.Product.findByPk(item.productId, { transaction });
        if (!product || product.deletedAt) throw new StockError(`${item.nameEn} is no longer available, so its quantity cannot be increased.`);
        if (!product.inStock) throw new StockError(`Product is out of stock: ${product.nameEn}`);
        await reserveStock([{ productId: item.productId, qty: delta }], order.id, transaction, 'edit');
      } else {
        await releaseStock(item.productId, -delta, order.id, transaction, 'edit');
      }
      if (e.qty === 0) {
        await item.destroy({ transaction });
      } else {
        const product = await db.Product.findByPk(item.productId, { transaction });
        // Reprice from the product's current price and breaks for the new
        // quantity; a deleted product keeps the price already agreed.
        const unitPrice = product && !product.deletedAt
          ? unitPriceFor({ basePrice: product.price, tiers: tiers[item.productId], qty: e.qty, customerPrice: customerPrices[item.productId], groupDiscountPercent }).unitPrice
          : item.price;
        await item.update({ qty: e.qty, price: unitPrice }, { transaction });
      }
    }

    const updatedItems = await db.OrderItem.findAll({ where: { orderId: order.id }, transaction });
    const subtotal = sumPricedItems(updatedItems);
    const chargeSettings = await loadChargeSettings(req.tenantId);
    const charges = computeCharges({
      subtotal, freight: chargeSettings.freight, loyalty: chargeSettings.loyalty, deliveredCount: await countDeliveredOrders(req.user.id, req.tenantId)
    });
    if (charges.freight > 0 || charges.discountPercent > 0) {
      await db.OrderCharge.upsert({ orderId: order.id, ...charges }, { transaction });
    } else {
      await db.OrderCharge.destroy({ where: { orderId: order.id }, transaction });
    }
    const { gstAmount, total } = calculateGstAndTotal(subtotal, order.gstNumber, charges);
    await order.update({ total, gstAmount }, { transaction });

    await db.Timeline.create({
      status: 'order_edited', label: 'Order Edited', labelHi: 'ऑर्डर बदला गया', done: true,
      date: new Date().toISOString(), orderId: order.id
    }, { transaction });

    await transaction.commit();

    const fresh = await db.Order.findByPk(order.id, {
      include: [{ model: OrderItem, as: 'items' }, { model: Timeline, as: 'timeline' }, { model: OrderCharge, as: 'charges' }],
      order: TIMELINE_ORDER
    });
    res.json(attachQuotationInfo(fresh));
  } catch (error) {
    if (transaction) await transaction.rollback().catch(() => {});
    if (error instanceof StockError) return res.status(400).json({ message: error.message });
    console.error('Error editing order:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
