import { tenantDb } from '../utils/tenantScope.js';
import { TenantMembership } from '../models/index.js';
import { ALL_PERMISSIONS, ROLES, roleHas, can } from '../utils/permissions.js';
import { recordAdminAction } from '../utils/auditLog.js';

const MAX_ROLES = 20;
const cleanName = (v) => (typeof v === 'string' ? v.trim().slice(0, 40) : '');
const BUILT_IN_NAMES = ROLES.map((r) => r.toLowerCase());

// Checks a permission list. Returns { value } or { error }. A role always gets
// back-office access; nobody can grant a permission they do not hold themselves.
const checkPermissions = (req, input) => {
  if (!Array.isArray(input) || input.some((p) => typeof p !== 'string')) return { error: 'permissions must be a list of permission names' };
  const unknown = input.filter((p) => !ALL_PERMISSIONS.includes(p));
  if (unknown.length) return { error: `Unknown permission: ${unknown[0]}` };
  const value = [...new Set(['admin.access', ...input])];
  const notHeld = value.find((p) => !can(req, p));
  if (notHeld) return { error: `You cannot grant a permission you do not have: ${notHeld}` };
  return { value };
};

// @route GET /api/admin/roles   (user.manage)
export const listRoles = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const roles = await db.TenantRole.findAll({ order: [['name', 'ASC']] });
    const memberships = await TenantMembership.findAll({ where: { tenantId: req.tenantId, role: 'custom', status: 'active' }, attributes: ['roleId'] });
    const counts = {};
    for (const m of memberships) counts[m.roleId] = (counts[m.roleId] || 0) + 1;
    res.json({
      roles: roles.map((r) => ({ id: r.id, name: r.name, permissions: r.permissions, members: counts[r.id] || 0 })),
      permissions: ALL_PERMISSIONS,
      builtIn: Object.fromEntries(ROLES.filter((r) => !['custom', 'customer'].includes(r)).map((r) => [r, ALL_PERMISSIONS.filter((p) => roleHas(r, p))])),
    });
  } catch (error) {
    console.error('Error listing roles:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route POST /api/admin/roles   body: { name, permissions }   (user.manage)
export const createRole = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const name = cleanName(req.body?.name);
    if (name.length < 2) return res.status(400).json({ message: 'Role name must be at least 2 characters.' });
    if (BUILT_IN_NAMES.includes(name.toLowerCase())) return res.status(400).json({ message: 'That name is used by a built-in role.' });
    const checked = checkPermissions(req, req.body?.permissions ?? []);
    if (checked.error) return res.status(400).json({ message: checked.error });
    if (await db.TenantRole.count() >= MAX_ROLES) return res.status(400).json({ message: `A workspace can have at most ${MAX_ROLES} custom roles.` });
    if (await db.TenantRole.findOne({ where: { name } })) return res.status(409).json({ message: 'A role with this name already exists.' });
    const role = await db.TenantRole.create({ name, permissions: checked.value });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'create_role', targetType: 'TenantRole', targetId: role.id, details: { name, permissions: checked.value } });
    res.status(201).json({ id: role.id, name: role.name, permissions: role.permissions, members: 0 });
  } catch (error) {
    console.error('Error creating role:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/admin/roles/:id   body: { name?, permissions? }   (user.manage)
export const updateRole = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const role = await db.TenantRole.findByPk(req.params.id);
    if (!role) return res.status(404).json({ message: 'Role not found' });
    const values = {};
    if (req.body?.name !== undefined) {
      const name = cleanName(req.body.name);
      if (name.length < 2) return res.status(400).json({ message: 'Role name must be at least 2 characters.' });
      if (BUILT_IN_NAMES.includes(name.toLowerCase())) return res.status(400).json({ message: 'That name is used by a built-in role.' });
      const clash = await db.TenantRole.findOne({ where: { name } });
      if (clash && clash.id !== role.id) return res.status(409).json({ message: 'A role with this name already exists.' });
      values.name = name;
    }
    if (req.body?.permissions !== undefined) {
      const checked = checkPermissions(req, req.body.permissions);
      if (checked.error) return res.status(400).json({ message: checked.error });
      values.permissions = checked.value;
    }
    if (!Object.keys(values).length) return res.status(400).json({ message: 'Nothing to change' });
    await role.update({ ...values, updatedAt: new Date() });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'update_role', targetType: 'TenantRole', targetId: role.id, details: values });
    res.json({ id: role.id, name: role.name, permissions: role.permissions });
  } catch (error) {
    console.error('Error updating role:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route DELETE /api/admin/roles/:id   (user.manage) — refused while anyone holds it
export const deleteRole = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const role = await db.TenantRole.findByPk(req.params.id);
    if (!role) return res.status(404).json({ message: 'Role not found' });
    const members = await TenantMembership.count({ where: { tenantId: req.tenantId, roleId: role.id } });
    if (members > 0) return res.status(409).json({ message: `${members} member(s) still have this role. Move them to another role first.` });
    await role.destroy();
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'delete_role', targetType: 'TenantRole', targetId: role.id, details: { name: role.name } });
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting role:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
