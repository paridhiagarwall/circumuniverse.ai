import { Op } from 'sequelize';
import { User, Order, OrderItem, Category, TenantMembership } from '../models/index.js';
import { tenantDb, memberFilter } from '../utils/tenantScope.js';
import { ROLES, ALL_PERMISSIONS, roleHas, legacyRole, isStaffRole, can } from '../utils/permissions.js';
import { assertWithinPlan, sendPlanLimit } from '../utils/entitlements.js';
import { recordAdminAction } from '../utils/auditLog.js';

// Same IST-anchoring convention getAnalytics uses — deliveryDate is stored as
// a plain YYYY-MM-DD string (see Checkout's date input), so today's IST date
// in that same format is all that's needed to match it.
const todayIST = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

// @desc    Counts for the admin dashboard landing page (issue #80: admin had
//          no summary of pending quotations, orders needing action, or
//          today's dispatch queue — just the same customer Home page)
// @route   GET /api/admin/dashboard-summary
// @access  Private/Admin
export const getDashboardSummary = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const orders = await db.Order.findAll({ include: [{ model: OrderItem, as: 'items' }] });
    const today = todayIST();

    const pendingQuotations = orders.filter((o) => (o.items || []).some((i) => i.price === null)).length;
    const needsDispatch = orders.filter((o) =>
      o.paymentStatus === 'Paid' && !['Dispatched', 'Delivered', 'Cancelled'].includes(o.status)
    ).length;
    const todayDispatchQueue = orders.filter((o) =>
      o.deliveryDate === today && !['Dispatched', 'Delivered', 'Cancelled'].includes(o.status)
    ).length;

    res.json({ pendingQuotations, needsDispatch, todayDispatchQueue });
  } catch (error) {
    console.error('Error fetching admin dashboard summary:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    List recent destructive admin actions (issue #171)
// @route   GET /api/admin/audit-log
// @access  Private/Admin
export const getAuditLog = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const pageSize = Math.min(Number(req.query.pageSize) || 50, 200);
    const page = Number(req.query.page) || 1;

    const { count, rows } = await db.AdminAuditLog.findAndCountAll({
      limit: pageSize,
      offset: (page - 1) * pageSize,
      order: [['createdAt', 'DESC']],
      include: [{ model: User, as: 'admin', attributes: ['name', 'email'] }]
    });

    res.json({ entries: rows, page, pages: Math.ceil(count / pageSize), total: count });
  } catch (error) {
    console.error('Error fetching audit log:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Search customers by name/email/phone (issue #93: "no single screen
//          shows one customer's full profile + order history + lifetime
//          value; admin has to filter the shared order list manually")
// @route   GET /api/admin/customers?search=...
// @access  Private/Admin
export const searchCustomers = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const search = (req.query.search || '').trim();
    if (search.length < 2) {
      return res.json({ customers: [] });
    }
    const customers = await User.findAll({
      where: {
        ...memberFilter(req.tenantId, ['customer']),
        [Op.or]: [
          { name: { [Op.iLike]: `%${search}%` } },
          { email: { [Op.iLike]: `%${search}%` } },
          { phone: { [Op.iLike]: `%${search}%` } },
          { companyName: { [Op.iLike]: `%${search}%` } }
        ]
      },
      attributes: ['id', 'name', 'email', 'phone', 'companyName'],
      limit: 20,
      order: [['name', 'ASC']]
    });
    res.json({ customers });
  } catch (error) {
    console.error('Error searching customers:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    One customer's full profile + order history + lifetime value
// @route   GET /api/admin/customers/:id
// @access  Private/Admin
export const getCustomerDetail = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const customer = await User.findOne({
      where: { [Op.and]: [memberFilter(req.tenantId, ['customer']), { id: req.params.id }] },
      attributes: ['id', 'name', 'email', 'phone', 'phoneCountry', 'companyName', 'businessType', 'gstNumber', 'address', 'createdAt']
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const orders = await db.Order.findAll({
      where: { userId: customer.id },
      attributes: ['id', 'status', 'paymentStatus', 'orderType', 'total', 'advance', 'createdAt'],
      order: [['createdAt', 'DESC']]
    });

    // advance is the real amount actually collected on an order at any point
    // in its lifecycle (set to the full total once paymentMethod is pay_now,
    // to Razorpay's own amount_paid for a scheduled order — see
    // applyPaymentMethod/finalizeOrderPayment) — unlike `total`, which is
    // only ever a price, summing it would count unpaid orders as if they
    // were real revenue.
    const lifetimeValue = orders.reduce((sum, o) => sum + o.advance, 0);

    const profile = await db.CustomerProfile.findByPk(customer.id);
    res.json({
      customer,
      profile: { paymentTermsDays: profile?.paymentTermsDays ?? null, creditLimit: profile?.creditLimit ?? null, notes: profile?.notes ?? '', groupId: profile?.groupId ?? null },
      orders,
      orderCount: orders.length,
      lifetimeValue
    });
  } catch (error) {
    console.error('Error fetching customer detail:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Search any user (customers and admins) for role management (issue #81:
//          promoting to admin was only possible via a raw SQL UPDATE)
// @route   GET /api/admin/users?search=...
// @access  Private/Admin
export const searchUsers = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const search = (req.query.search || '').trim();
    if (search.length < 2) {
      return res.json({ users: [] });
    }
    const users = await User.findAll({
      where: {
        ...memberFilter(req.tenantId),
        [Op.or]: [
          { name: { [Op.iLike]: `%${search}%` } },
          { email: { [Op.iLike]: `%${search}%` } },
          { phone: { [Op.iLike]: `%${search}%` } }
        ]
      },
      attributes: ['id', 'name', 'email', 'phone'],
      limit: 20,
      order: [['name', 'ASC']]
    });
    const memberships = await TenantMembership.findAll({
      where: { tenantId: req.tenantId, userId: users.map((u) => u.id) },
      attributes: ['userId', 'role', 'roleId']
    });
    const roleOf = Object.fromEntries(memberships.map((m) => [m.userId, m.role]));
    const roleIdOf = Object.fromEntries(memberships.map((m) => [m.userId, m.roleId]));
    // `role` stays the two-state value the UI understands; `workspaceRole` is the real one.
    res.json({
      users: users.map((u) => ({
        id: u.id, name: u.name, email: u.email, phone: u.phone,
        role: legacyRole(roleOf[u.id]), workspaceRole: roleOf[u.id], customRoleId: roleIdOf[u.id] || null
      }))
    });
  } catch (error) {
    console.error('Error searching users:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Promote a user to admin or demote back to user
// @route   PUT /api/admin/users/:id/role
// @access  Private/Admin
export const updateUserRole = async (req, res) => {
  try {
    // Accepts a workspace role, or the old two-state values the UI still sends
    // ('admin' stays admin, 'user' means customer).
    const requested = req.body.role === 'user' ? 'customer' : req.body.role;
    if (!ROLES.includes(requested)) {
      return res.status(400).json({ message: `role must be one of: ${ROLES.join(', ')}` });
    }
    // 'custom' names a workspace-defined role; it must exist in THIS workspace.
    let customRoleId = null;
    if (requested === 'custom') {
      const role = typeof req.body.roleId === 'string' ? await tenantDb(req.tenantId).TenantRole.findByPk(req.body.roleId) : null;
      if (!role) return res.status(400).json({ message: 'roleId must name a custom role of this workspace' });
      // A role cannot hand out more than its assigner holds.
      const notHeld = (role.permissions || []).find((p) => !can(req, p));
      if (notHeld) return res.status(403).json({ message: `You cannot assign a role with a permission you do not have: ${notHeld}` });
      customRoleId = role.id;
    } else {
      // Same rule for built-in roles: nobody assigns a role that can do more than they can.
      const notHeld = ALL_PERMISSIONS.find((p) => roleHas(requested, p) && !can(req, p));
      if (notHeld) return res.status(403).json({ message: `You cannot assign a role with a permission you do not have: ${notHeld}` });
    }
    // Self-change could leave the workspace with nobody able to manage it.
    if (req.params.id === req.user.id) {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }

    const target = await User.findOne({ where: { [Op.and]: [memberFilter(req.tenantId), { id: req.params.id }] } });
    if (!target) {
      return res.status(404).json({ message: 'User not found' });
    }
    const membership = await TenantMembership.findOne({ where: { userId: target.id, tenantId: req.tenantId } });

    // Only an owner may grant or change ownership.
    const callerIsOwner = req.membership.role === 'owner';
    if ((requested === 'owner' || membership.role === 'owner') && !callerIsOwner) {
      return res.status(403).json({ message: 'Only an owner can change ownership' });
    }

    const previousRole = membership.role;
    if (previousRole !== requested || (requested === 'custom' && membership.roleId !== customRoleId)) {
      if (previousRole === 'owner') {
        const owners = await TenantMembership.count({ where: { tenantId: req.tenantId, role: 'owner', status: 'active' } });
        if (owners <= 1) {
          return res.status(400).json({ message: 'A workspace must keep at least one owner' });
        }
      }
      if (isStaffRole(requested) && !isStaffRole(previousRole)) {
        try { await assertWithinPlan(req.tenantId, 'user'); } catch (limitError) {
          if (sendPlanLimit(res, limitError)) return;
          throw limitError;
        }
      }
      await membership.update({ role: requested, roleId: customRoleId });
      // Legacy column, kept in step for anything that still reads it.
      await target.update({ role: legacyRole(requested) });
      await recordAdminAction({
        tenantId: req.tenantId,
        adminId: req.user.id,
        action: 'change_user_role',
        targetType: 'User',
        targetId: target.id,
        // from/to keep the old two-state vocabulary so history reads consistently;
        // fromRole/toRole carry the real workspace roles.
        details: { email: target.email, from: legacyRole(previousRole), to: legacyRole(requested), fromRole: previousRole, toRole: requested, roleId: customRoleId }
      });
    }

    res.json({ id: target.id, name: target.name, email: target.email, role: legacyRole(requested), workspaceRole: requested });
  } catch (error) {
    console.error('Error updating user role:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    All products currently marked out of stock, for restocking decisions
//          (issue #84: inStock is a manual per-product flag with no view that
//          surfaces every out-of-stock product together)
// @route   GET /api/admin/out-of-stock
// @access  Private/Admin
export const getOutOfStock = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const products = await db.Product.findAll({
      where: { inStock: false, deletedAt: null },
      attributes: ['id', 'nameEn', 'sku', 'brand', 'price', 'updatedAt'],
      include: [{ model: Category, as: 'category', attributes: ['nameEn'] }],
      order: [['updatedAt', 'ASC']]
    });
    res.json({ products, total: products.length });
  } catch (error) {
    console.error('Error fetching out-of-stock products:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const DAY_MS = 24 * 60 * 60 * 1000;

// @desc    Quotation SLA / aging across all customers (issue #85: validity
//          existed but there was no admin view of quotations nearing expiry)
//          - awaitingQuote: custom items with no quote yet, oldest order first
//          - expiring: quotations given to a customer and still unanswered,
//            soonest expiry first; `lapsed` ones passed expiresAt but have not
//            yet been marked Expired by the next customer-side read
// @route   GET /api/admin/quotations/aging
// @access  Private/Admin
export const getQuotationAging = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const now = Date.now();

    const pendingItems = await db.OrderItem.findAll({
      where: { price: null },
      attributes: ['id', 'nameEn', 'qty'],
      include: [{
        model: Order, as: 'order', required: true,
        where: { status: { [Op.ne]: 'Cancelled' } },
        attributes: ['id', 'createdAt'],
        include: [{ model: User, as: 'user', attributes: ['name'] }]
      }]
    });
    const awaitingQuote = pendingItems
      .map((i) => ({
        orderItemId: i.id,
        orderId: i.order.id,
        item: i.nameEn,
        qty: i.qty,
        customer: i.order.user?.name || null,
        orderedAt: i.order.createdAt,
        ageDays: Math.floor((now - new Date(i.order.createdAt).getTime()) / DAY_MS)
      }))
      .sort((a, b) => new Date(a.orderedAt) - new Date(b.orderedAt));

    const provided = await db.Quotation.findAll({
      where: { status: 'Provided' },
      attributes: ['id', 'orderId', 'quotedAmount', 'version', 'expiresAt', 'createdAt'],
      include: [
        { model: OrderItem, as: 'orderItem', attributes: ['nameEn'] },
        { model: Order, as: 'order', attributes: ['id'], include: [{ model: User, as: 'user', attributes: ['name'] }] }
      ],
      order: [['expiresAt', 'ASC']]
    });
    const expiring = provided.map((q) => {
      const msLeft = new Date(q.expiresAt).getTime() - now;
      return {
        quotationId: q.id,
        orderId: q.orderId,
        item: q.orderItem?.nameEn || null,
        customer: q.order?.user?.name || null,
        quotedAmount: q.quotedAmount,
        version: q.version,
        expiresAt: q.expiresAt,
        daysLeft: Math.ceil(msLeft / DAY_MS),
        lapsed: msLeft <= 0
      };
    });

    res.json({ awaitingQuote, expiring });
  } catch (error) {
    console.error('Error fetching quotation aging:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
