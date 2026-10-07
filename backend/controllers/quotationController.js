import { Op } from 'sequelize';
import { recordAdminAction } from '../utils/auditLog.js';
import { ensureCharges, chargesOf } from '../utils/charges.js';
import {
  OrderItem, Timeline, User, sequelize
} from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { can, isStaffRole } from '../utils/permissions.js';
import {
  attachQuotationInfo, expireStaleQuotations, calculateGstAndTotal, sumPricedItems,
  QUOTATION_VALIDITY_DAYS
} from './orderController.js';

const isValidAmount = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;

// Loads the order + item and applies the ownership/existence checks shared by every
// quotation endpoint below. `requireOwnerOnly` excludes the admin view-all bypass —
// used for accept/reject, where an admin must not be able to act on a customer's behalf.
const loadOrderAndItem = async (req, res, { requireOwnerOnly = false } = {}) => {
  const db = tenantDb(req.tenantId);
  const { orderId, orderItemId } = req.params;

  const order = await db.Order.findByPk(orderId, { include: [{ model: OrderItem, as: 'items' }] });
  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return null;
  }

  const isOwner = order.userId === req.user.id;
  const isAdmin = can(req, 'order.read_all');
  const authorized = requireOwnerOnly ? isOwner : (isOwner || isAdmin);
  if (!authorized) {
    res.status(403).json({ message: 'Not authorized to access this order' });
    return null;
  }

  const item = order.items.find(i => i.id === orderItemId);
  if (!item) {
    res.status(404).json({ message: 'Order item not found' });
    return null;
  }
  if (item.type !== 'custom') {
    res.status(400).json({ message: 'Only custom/requirement items can be quoted' });
    return null;
  }

  return { order, item, isAdmin, isOwner };
};

// @desc    Create or revise a quotation for a custom order item
// @route   POST /api/orders/:orderId/items/:orderItemId/quotations
// @access  Private/Admin
export const createQuotation = async (req, res) => {
  const db = tenantDb(req.tenantId);
  let transaction = null;
  try {
    const { quotedAmount, adminNote } = req.body;
    // A draft is staff-only until sent (POST .../:quotationId/send): the customer
    // never sees it, and it supersedes nothing.
    const isDraft = req.body.draft === true;
    if (!isValidAmount(quotedAmount)) {
      return res.status(400).json({ message: 'quotedAmount must be a number greater than 0' });
    }

    const loaded = await loadOrderAndItem(req, res); // admin bypass allowed (isAdmin required below)
    if (!loaded) return;
    const { order, item } = loaded;

    if (item.price !== null) {
      return res.status(400).json({ message: 'This item already has a confirmed, accepted price and cannot be requoted.' });
    }

    await expireStaleQuotations(order.id);

    transaction = await sequelize.transaction();

    const latest = await db.Quotation.findOne({
      where: { orderItemId: item.id },
      order: [['version', 'DESC']],
      transaction
    });

    if (isDraft) {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + QUOTATION_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
      // Saving again edits the open draft in place instead of piling up versions.
      let draft = latest && latest.status === 'Draft' ? latest : null;
      if (draft) {
        await draft.update({ quotedAmount, adminNote: adminNote || null, quotedByUserId: req.user.id, updatedAt: now }, { transaction });
      } else {
        draft = await db.Quotation.create({
          orderId: order.id,
          orderItemId: item.id,
          version: (latest?.version || 0) + 1,
          quotedAmount,
          adminNote: adminNote || null,
          quotedByUserId: req.user.id,
          status: 'Draft',
          previousQuotationId: latest?.id || null,
          expiresAt
        }, { transaction });
      }
      await transaction.commit();
      await recordAdminAction({
        tenantId: req.tenantId,
        adminId: req.user.id,
        action: 'save_quotation_draft',
        targetType: 'Order',
        targetId: order.id,
        details: { quotedAmount, version: draft.version, orderItemId: item.id }
      });
      return res.status(201).json({ quotation: draft });
    }

    // Sending directly while a draft is open: the draft is replaced by this quotation.
    await db.Quotation.update({ status: 'Superseded' }, { where: { orderItemId: item.id, status: 'Draft' }, transaction });

    // Revision: whatever quotation is currently active gets superseded by the new one.
    // (If it had just expired, expireStaleQuotations above already moved it to
    // 'Expired' — this only touches a still-'Provided' quotation.)
    await db.Quotation.update({ status: 'Superseded' }, { where: { orderItemId: item.id, status: 'Provided' }, transaction });

    const now = new Date();
    const expiresAt = new Date(now.getTime() + QUOTATION_VALIDITY_DAYS * 24 * 60 * 60 * 1000);

    const quotation = await db.Quotation.create({
      orderId: order.id,
      orderItemId: item.id,
      version: (latest?.version || 0) + 1,
      quotedAmount,
      adminNote: adminNote || null,
      quotedByUserId: req.user.id,
      status: 'Provided',
      previousQuotationId: latest?.id || null,
      expiresAt
    }, { transaction });

    await db.Timeline.create({
      status: 'quotation_provided',
      label: 'Quotation Provided',
      labelHi: 'कोटेशन भेजा गया',
      done: true,
      date: now.toISOString(),
      orderId: order.id
    }, { transaction });

    await transaction.commit();

    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id,
      action: 'provide_quotation',
      targetType: 'Order',
      targetId: order.id,
      details: { quotedAmount, version: quotation.version, orderItemId: item.id }
    });

    const updatedOrder = await db.Order.findByPk(order.id, {
      include: [{ model: OrderItem, as: 'items' }, { model: Timeline, as: 'timeline' }]
    });

    res.status(201).json({ quotation, order: attachQuotationInfo(updatedOrder) });
  } catch (error) {
    if (transaction) await transaction.rollback();
    console.error('Error creating quotation:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Send a draft quotation to the customer — it becomes the active 'Provided' one
// @route   POST /api/orders/:orderId/items/:orderItemId/quotations/:quotationId/send
// @access  Private/Admin (quotation.write)
export const sendQuotation = async (req, res) => {
  const db = tenantDb(req.tenantId);
  let transaction = null;
  try {
    const loaded = await loadOrderAndItem(req, res);
    if (!loaded) return;
    const { order, item } = loaded;

    if (item.price !== null) {
      return res.status(400).json({ message: 'This item already has a confirmed, accepted price and cannot be requoted.' });
    }
    const draft = await db.Quotation.findOne({ where: { id: req.params.quotationId, orderItemId: item.id } });
    if (!draft) return res.status(404).json({ message: 'Quotation not found' });
    if (draft.status !== 'Draft') {
      return res.status(400).json({ message: `This quotation is ${draft.status.toLowerCase()}, not a draft.` });
    }

    transaction = await sequelize.transaction();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + QUOTATION_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
    // Claim the draft atomically: of two simultaneous sends, only one finds it still 'Draft'.
    const [claimed] = await db.Quotation.update(
      { status: 'Provided', expiresAt, quotedByUserId: req.user.id, updatedAt: now },
      { where: { id: draft.id, status: 'Draft' }, transaction }
    );
    if (!claimed) {
      await transaction.rollback();
      transaction = null;
      return res.status(400).json({ message: 'This draft was already sent or discarded.' });
    }
    await db.Quotation.update(
      { status: 'Superseded' },
      { where: { orderItemId: item.id, status: 'Provided', id: { [Op.ne]: draft.id } }, transaction }
    );
    await db.Timeline.create({
      status: 'quotation_provided', label: 'Quotation Provided', labelHi: 'कोटेशन भेजा गया',
      done: true, date: now.toISOString(), orderId: order.id
    }, { transaction });
    await transaction.commit();
    await draft.reload();

    await recordAdminAction({
      tenantId: req.tenantId,
      adminId: req.user.id,
      action: 'provide_quotation',
      targetType: 'Order',
      targetId: order.id,
      details: { quotedAmount: draft.quotedAmount, version: draft.version, orderItemId: item.id, fromDraft: true }
    });

    const updatedOrder = await db.Order.findByPk(order.id, {
      include: [{ model: OrderItem, as: 'items' }, { model: Timeline, as: 'timeline' }]
    });
    res.json({ quotation: draft, order: attachQuotationInfo(updatedOrder) });
  } catch (error) {
    if (transaction) await transaction.rollback();
    console.error('Error sending quotation:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Full version history for a custom order item's quotation
// @route   GET /api/orders/:orderId/items/:orderItemId/quotations
// @access  Private (order owner) / Admin (any order)
export const listQuotations = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const loaded = await loadOrderAndItem(req, res);
    if (!loaded) return;
    const { order, item } = loaded;

    await expireStaleQuotations(order.id);

    // Drafts are visible to staff who can write quotations only.
    const where = { orderItemId: item.id };
    if (!can(req, 'quotation.write')) where.status = { [Op.ne]: 'Draft' };
    const quotations = await db.Quotation.findAll({
      where,
      include: [{ model: User, as: 'quotedBy', attributes: ['name'] }],
      order: [['version', 'DESC']]
    });

    res.json(quotations);
  } catch (error) {
    console.error('Error listing quotations:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Customer accepts a quotation — locks OrderItem.price and recomputes totals
// @route   POST /api/orders/:orderId/items/:orderItemId/quotations/:quotationId/accept
// @access  Private (order owner only — not admin)
export const acceptQuotation = async (req, res) => {
  const db = tenantDb(req.tenantId);
  let transaction = null;
  try {
    const loaded = await loadOrderAndItem(req, res, { requireOwnerOnly: true });
    if (!loaded) return;
    const { order, item } = loaded;

    await expireStaleQuotations(order.id);

    const quotation = await db.Quotation.findOne({ where: { id: req.params.quotationId, orderItemId: item.id } });
    if (!quotation) {
      return res.status(404).json({ message: 'Quotation not found' });
    }
    if (quotation.status !== 'Provided') {
      return res.status(400).json({ message: `This quotation is ${quotation.status.toLowerCase()} and can no longer be accepted.` });
    }

    transaction = await sequelize.transaction();

    // Claim the response atomically: of two simultaneous accepts, only one finds the
    // quotation still 'Provided'; the other is told it is no longer open.
    const [claimed] = await db.Quotation.update({ status: 'Accepted', respondedAt: new Date() }, { where: { id: quotation.id, status: 'Provided' }, transaction });
    if (!claimed) {
      await transaction.rollback();
      transaction = null;
      return res.status(400).json({ message: 'This quotation is no longer open to be accepted.' });
    }
    await quotation.reload({ transaction });
    await item.update({ price: quotation.quotedAmount }, { transaction });

    const allItems = await db.OrderItem.findAll({ where: { orderId: order.id }, transaction });
    const subtotal = sumPricedItems(allItems);
    await ensureCharges(order, transaction);
    const { gstAmount, total } = calculateGstAndTotal(subtotal, order.gstNumber, chargesOf(order));

    const stillUnresolved = allItems.some(i => i.price === null);
    const orderUpdate = { total, gstAmount };
    if (!stillUnresolved && order.paymentStatus === 'Pending Quotation') {
      orderUpdate.paymentStatus = 'Payment Due';
      orderUpdate.paymentStatusHi = 'भुगतान बाकी';
    }
    await order.update(orderUpdate, { transaction });

    await db.Timeline.create({
      status: 'quotation_accepted',
      label: 'Quotation Accepted',
      labelHi: 'कोटेशन स्वीकृत',
      done: true,
      date: new Date().toISOString(),
      orderId: order.id
    }, { transaction });

    await transaction.commit();

    const updatedOrder = await db.Order.findByPk(order.id, {
      include: [{ model: OrderItem, as: 'items' }, { model: Timeline, as: 'timeline' }]
    });

    res.json({ quotation, order: attachQuotationInfo(updatedOrder) });
  } catch (error) {
    if (transaction) await transaction.rollback();
    console.error('Error accepting quotation:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Customer rejects a quotation — order returns to Pending Quotation, admin can revise
// @route   POST /api/orders/:orderId/items/:orderItemId/quotations/:quotationId/reject
// @access  Private (order owner only — not admin)
export const rejectQuotation = async (req, res) => {
  const db = tenantDb(req.tenantId);
  let transaction = null;
  try {
    const loaded = await loadOrderAndItem(req, res, { requireOwnerOnly: true });
    if (!loaded) return;
    const { order, item } = loaded;

    await expireStaleQuotations(order.id);

    const quotation = await db.Quotation.findOne({ where: { id: req.params.quotationId, orderItemId: item.id } });
    if (!quotation) {
      return res.status(404).json({ message: 'Quotation not found' });
    }
    if (quotation.status !== 'Provided') {
      return res.status(400).json({ message: `This quotation is ${quotation.status.toLowerCase()} and can no longer be rejected.` });
    }

    transaction = await sequelize.transaction();

    // Claim the response atomically: of two simultaneous rejects, only one finds the
    // quotation still 'Provided'; the other is told it is no longer open.
    const [claimed] = await db.Quotation.update({ status: 'Rejected', respondedAt: new Date() }, { where: { id: quotation.id, status: 'Provided' }, transaction });
    if (!claimed) {
      await transaction.rollback();
      transaction = null;
      return res.status(400).json({ message: 'This quotation is no longer open to be rejected.' });
    }
    await quotation.reload({ transaction });

    const now = new Date().toISOString();
    await db.Timeline.create({
      status: 'quotation_rejected', label: 'Quotation Rejected', labelHi: 'कोटेशन अस्वीकृत',
      done: true, date: now, orderId: order.id
    }, { transaction });
    await db.Timeline.create({
      status: 'pending_quotation', label: 'Pending Quotation', labelHi: 'कोटेशन लंबित',
      done: true, date: now, orderId: order.id
    }, { transaction });

    await transaction.commit();

    const updatedOrder = await db.Order.findByPk(order.id, {
      include: [{ model: OrderItem, as: 'items' }, { model: Timeline, as: 'timeline' }]
    });

    res.json({ quotation, order: attachQuotationInfo(updatedOrder) });
  } catch (error) {
    if (transaction) await transaction.rollback();
    console.error('Error rejecting quotation:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
