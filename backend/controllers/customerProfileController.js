import { Op } from 'sequelize';
import { User } from '../models/index.js';
import { tenantDb, memberFilter } from '../utils/tenantScope.js';
import { recordAdminAction } from '../utils/auditLog.js';

const findCustomer = (req) => User.findOne({
  where: { [Op.and]: [memberFilter(req.tenantId, ['customer']), { id: req.params.id }] },
  attributes: ['id', 'name', 'email'],
});

// @route GET /api/admin/customers/:id/profile   (customer.read)
export const getCustomerProfile = async (req, res) => {
  try {
    const customer = await findCustomer(req);
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    const profile = await tenantDb(req.tenantId).CustomerProfile.findByPk(customer.id);
    res.json({ paymentTermsDays: profile?.paymentTermsDays ?? null, creditLimit: profile?.creditLimit ?? null, notes: profile?.notes ?? '', groupId: profile?.groupId ?? null });
  } catch (error) {
    console.error('Error loading customer profile:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/admin/customers/:id/profile   body: { paymentTermsDays?, creditLimit?, notes?, groupId? }   (customer.manage)
export const setCustomerProfile = async (req, res) => {
  try {
    const customer = await findCustomer(req);
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    const { paymentTermsDays, creditLimit, notes, groupId } = req.body || {};
    const values = {};
    if (paymentTermsDays !== undefined) {
      if (paymentTermsDays !== null && !(Number.isInteger(paymentTermsDays) && paymentTermsDays >= 0 && paymentTermsDays <= 365)) return res.status(400).json({ message: 'paymentTermsDays must be 0 to 365 days, or null' });
      values.paymentTermsDays = paymentTermsDays;
    }
    if (creditLimit !== undefined) {
      if (creditLimit !== null && !(typeof creditLimit === 'number' && Number.isFinite(creditLimit) && creditLimit >= 0 && creditLimit <= 1000000000)) return res.status(400).json({ message: 'creditLimit must be a number, 0 or more, or null' });
      values.creditLimit = creditLimit;
    }
    if (notes !== undefined) {
      if (notes !== null && (typeof notes !== 'string' || notes.length > 2000)) return res.status(400).json({ message: 'notes must be text of at most 2000 characters' });
      values.notes = notes === null ? null : notes.trim();
    }
    if (groupId !== undefined) {
      if (groupId !== null) {
        // The group must belong to this workspace; another workspace's id finds nothing.
        const group = typeof groupId === 'string' ? await tenantDb(req.tenantId).CustomerGroup.findByPk(groupId) : null;
        if (!group) return res.status(400).json({ message: 'Unknown customer group' });
      }
      values.groupId = groupId;
    }
    if (!Object.keys(values).length) return res.status(400).json({ message: 'Nothing to change' });
    await tenantDb(req.tenantId).CustomerProfile.upsert({ userId: customer.id, ...values, updatedBy: req.user.id, updatedAt: new Date() });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'update_customer_profile', targetType: 'User', targetId: customer.id, details: { fields: Object.keys(values) } });
    res.json({ ok: true });
  } catch (error) {
    console.error('Error saving customer profile:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
