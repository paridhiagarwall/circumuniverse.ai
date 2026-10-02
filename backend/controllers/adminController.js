import { AdminAuditLog, User } from '../models/index.js';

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
