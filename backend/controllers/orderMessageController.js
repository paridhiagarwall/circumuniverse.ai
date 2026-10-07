import { Order, OrderMessage, User } from '../models/index.js';
import { tenantDb } from '../utils/tenantScope.js';
import { notifySupportReply } from '../utils/orderNotifications.js';
import { can, isStaffRole } from '../utils/permissions.js';

const MAX_BODY = 2000;

// Customer: only their own order. Admin: any order.
const loadAccessibleOrder = async (req, res) => {
  const db = tenantDb(req.tenantId);
  const order = await db.Order.findByPk(req.params.id, { attributes: ['id', 'userId'] });
  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return null;
  }
  if (!can(req, 'order.read_all') && order.userId !== req.user.id) {
    res.status(403).json({ message: 'Not authorized to view this order' });
    return null;
  }
  return order;
};

// @desc    The support thread for one order (issue #116: Help was a static
//          contact page; no way to ask a question tied to a specific order)
// @route   GET /api/orders/:id/messages
export const getOrderMessages = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const order = await loadAccessibleOrder(req, res);
    if (!order) return;
    const messages = await db.OrderMessage.findAll({
      where: { orderId: order.id },
      include: [{ model: User, as: 'sender', attributes: ['name'] }],
      order: [['createdAt', 'ASC']]
    });
    res.json(messages.map((m) => ({
      id: m.id,
      senderRole: m.senderRole,
      senderName: m.senderRole === 'admin' ? `${req.tenant?.name || 'Support'} Support` : (m.sender?.name || 'Customer'),
      body: m.body,
      createdAt: m.createdAt
    })));
  } catch (error) {
    console.error('Error fetching order messages:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Post to an order's support thread
// @route   POST /api/orders/:id/messages
export const postOrderMessage = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const order = await loadAccessibleOrder(req, res);
    if (!order) return;
    const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';
    if (!body) return res.status(400).json({ message: 'Message cannot be empty' });
    if (body.length > MAX_BODY) return res.status(400).json({ message: `Message is too long (max ${MAX_BODY} characters)` });

    const isAdmin = can(req, 'support.reply');
    const message = await db.OrderMessage.create({
      orderId: order.id, senderId: req.user.id, senderRole: isAdmin ? 'admin' : 'customer', body
    });

    // Only an admin reply emails the customer (their order-update preference
    // applies); a failed email never fails the post.
    if (isAdmin && order.userId !== req.user.id) {
      await notifySupportReply(order.userId, order.id);
    }
    res.status(201).json({ id: message.id, senderRole: message.senderRole, body: message.body, createdAt: message.createdAt });
  } catch (error) {
    console.error('Error posting order message:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Orders whose latest message is from the customer, i.e. awaiting a
//          support reply, oldest waiting first
// @route   GET /api/admin/support/unanswered
export const getUnansweredThreads = async (req, res) => {
  const db = tenantDb(req.tenantId);
  try {
    const all = await db.OrderMessage.findAll({
      attributes: ['orderId', 'senderRole', 'body', 'createdAt'],
      include: [{ model: Order, as: 'order', attributes: ['id'], include: [{ model: User, as: 'user', attributes: ['name'] }] }],
      order: [['createdAt', 'DESC']]
    });
    const seen = new Set();
    const threads = [];
    for (const m of all) {
      if (seen.has(m.orderId)) continue;
      seen.add(m.orderId);
      if (m.senderRole === 'customer') {
        threads.push({ orderId: m.orderId, customer: m.order?.user?.name || null, lastMessage: m.body.slice(0, 140), waitingSince: m.createdAt });
      }
    }
    threads.sort((a, b) => new Date(a.waitingSince) - new Date(b.waitingSince));
    res.json({ threads });
  } catch (error) {
    console.error('Error fetching unanswered threads:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
