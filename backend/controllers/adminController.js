import { Op } from 'sequelize';
import { AdminAuditLog, User, Order } from '../models/index.js';
import { recordAdminAction } from '../utils/auditLog.js';

// @desc    List recent destructive admin actions (issue #171)
// @route   GET /api/admin/audit-log
// @access  Private/Admin
export const getAuditLog = async (req, res) => {
  try {
    const pageSize = Math.min(Number(req.query.pageSize) || 50, 200);
    const page = Number(req.query.page) || 1;

    const { count, rows } = await AdminAuditLog.findAndCountAll({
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
    const search = (req.query.search || '').trim();
    if (search.length < 2) {
      return res.json({ customers: [] });
    }
    const customers = await User.findAll({
      where: {
        role: 'user',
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
    const customer = await User.findOne({
      where: { id: req.params.id, role: 'user' },
      attributes: ['id', 'name', 'email', 'phone', 'phoneCountry', 'companyName', 'businessType', 'gstNumber', 'address', 'createdAt']
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const orders = await Order.findAll({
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

    res.json({
      customer,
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
    const search = (req.query.search || '').trim();
    if (search.length < 2) {
      return res.json({ users: [] });
    }
    const users = await User.findAll({
      where: {
        [Op.or]: [
          { name: { [Op.iLike]: `%${search}%` } },
          { email: { [Op.iLike]: `%${search}%` } },
          { phone: { [Op.iLike]: `%${search}%` } }
        ]
      },
      attributes: ['id', 'name', 'email', 'phone', 'role'],
      limit: 20,
      order: [['name', 'ASC']]
    });
    res.json({ users });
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
    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: "role must be 'user' or 'admin'" });
    }
    // Self-demotion could leave the platform with no admin and no UI path back.
    if (req.params.id === req.user.id) {
      return res.status(400).json({ message: 'You cannot change your own role' });
    }

    const target = await User.findByPk(req.params.id);
    if (!target) {
      return res.status(404).json({ message: 'User not found' });
    }

    const previousRole = target.role;
    if (previousRole !== role) {
      await target.update({ role });
      await recordAdminAction({
        adminId: req.user.id,
        action: 'change_user_role',
        targetType: 'User',
        targetId: target.id,
        details: { email: target.email, from: previousRole, to: role }
      });
    }

    res.json({ id: target.id, name: target.name, email: target.email, role: target.role });
  } catch (error) {
    console.error('Error updating user role:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
