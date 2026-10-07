import { tenantDb } from '../utils/tenantScope.js';
import { recordAdminAction } from '../utils/auditLog.js';

const cleanName = (v) => (typeof v === 'string' ? v.trim().slice(0, 60) : '');
const validPercent = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 50;

// @route GET /api/admin/customer-groups   (customer.read)
export const listCustomerGroups = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const [groups, profiles] = await Promise.all([
      db.CustomerGroup.findAll({ order: [['name', 'ASC']] }),
      db.CustomerProfile.findAll({ attributes: ['groupId'] }),
    ]);
    const counts = {};
    for (const p of profiles) if (p.groupId) counts[p.groupId] = (counts[p.groupId] || 0) + 1;
    res.json({ groups: groups.map((g) => ({ id: g.id, name: g.name, discountPercent: g.discountPercent, customers: counts[g.id] || 0 })) });
  } catch (error) {
    console.error('Error listing customer groups:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route POST /api/admin/customer-groups   body: { name, discountPercent }   (customer.manage)
export const createCustomerGroup = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const name = cleanName(req.body?.name);
    const discountPercent = req.body?.discountPercent ?? 0;
    if (name.length < 2) return res.status(400).json({ message: 'Group name must be at least 2 characters.' });
    if (!validPercent(discountPercent)) return res.status(400).json({ message: 'discountPercent must be a number from 0 to 50.' });
    if (await db.CustomerGroup.findOne({ where: { name } })) return res.status(409).json({ message: 'A group with this name already exists.' });
    const group = await db.CustomerGroup.create({ name, discountPercent });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'create_customer_group', targetType: 'CustomerGroup', targetId: group.id, details: { name, discountPercent } });
    res.status(201).json({ id: group.id, name: group.name, discountPercent: group.discountPercent, customers: 0 });
  } catch (error) {
    console.error('Error creating customer group:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/admin/customer-groups/:id   body: { name?, discountPercent? }   (customer.manage)
export const updateCustomerGroup = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const group = await db.CustomerGroup.findByPk(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    const values = {};
    if (req.body?.name !== undefined) {
      const name = cleanName(req.body.name);
      if (name.length < 2) return res.status(400).json({ message: 'Group name must be at least 2 characters.' });
      const clash = await db.CustomerGroup.findOne({ where: { name } });
      if (clash && clash.id !== group.id) return res.status(409).json({ message: 'A group with this name already exists.' });
      values.name = name;
    }
    if (req.body?.discountPercent !== undefined) {
      if (!validPercent(req.body.discountPercent)) return res.status(400).json({ message: 'discountPercent must be a number from 0 to 50.' });
      values.discountPercent = req.body.discountPercent;
    }
    if (!Object.keys(values).length) return res.status(400).json({ message: 'Nothing to change' });
    await group.update({ ...values, updatedAt: new Date() });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'update_customer_group', targetType: 'CustomerGroup', targetId: group.id, details: values });
    res.json({ id: group.id, name: group.name, discountPercent: group.discountPercent });
  } catch (error) {
    console.error('Error updating customer group:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route DELETE /api/admin/customer-groups/:id   (customer.manage) — members just lose the group
export const deleteCustomerGroup = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const group = await db.CustomerGroup.findByPk(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    await db.CustomerProfile.update({ groupId: null }, { where: { groupId: group.id } });
    await group.destroy();
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'delete_customer_group', targetType: 'CustomerGroup', targetId: group.id, details: { name: group.name } });
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting customer group:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
