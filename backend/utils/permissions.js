// Workspace roles and what each may do. Enforced on the server only (route
// middleware and the few ownership checks inside controllers); the UI hiding a
// button is a convenience, never a control. A user's role is the role of their
// active membership in the workspace they are acting in (req.membership).
//
// Static on purpose: custom per-tenant roles are a later extension, and keeping
// the table in one reviewed file makes "who can do what" easy to audit.

export const ROLES = ['owner', 'admin', 'manager', 'sales', 'inventory', 'finance', 'viewer', 'customer'];
export const STAFF_ROLES = ROLES.filter((r) => r !== 'customer');

const ALL = [
  'admin.access', 'dashboard.read',
  'product.write', 'category.write', 'price.write', 'stock.read', 'stock.write', 'hsn.write', 'catalogue.import',
  'order.read_all', 'order.update', 'order.refund',
  'quotation.write', 'customer.read', 'customer.manage',
  'supplier.read', 'supplier.manage', 'attribute.manage',
  'user.manage', 'settings.read', 'settings.write', 'audit.read', 'support.reply',
];

const ROLE_PERMISSIONS = {
  owner: ALL,
  admin: ALL,
  manager: ALL.filter((p) => !['user.manage', 'settings.write', 'audit.read', 'order.refund'].includes(p)),
  sales: ['admin.access', 'dashboard.read', 'stock.read', 'order.read_all', 'order.update', 'quotation.write', 'customer.read', 'customer.manage', 'support.reply'],
  inventory: ['admin.access', 'dashboard.read', 'product.write', 'attribute.manage', 'supplier.read', 'supplier.manage', 'stock.read', 'stock.write', 'catalogue.import', 'order.read_all', 'order.update'],
  finance: ['admin.access', 'dashboard.read', 'hsn.write', 'stock.read', 'order.read_all', 'order.refund', 'customer.read', 'customer.manage', 'supplier.read', 'settings.read'],
  viewer: ['admin.access', 'dashboard.read', 'stock.read', 'order.read_all', 'customer.read'],
  customer: [],
};

export const roleHas = (role, permission) => !!ROLE_PERMISSIONS[role]?.includes(permission);
export const isStaffRole = (role) => STAFF_ROLES.includes(role);

// The role name the existing frontend understands: any staff role is "admin",
// everyone else "user". (The UI still has only those two states.)
export const legacyRole = (role) => (isStaffRole(role) ? 'admin' : 'user');

// Roles that may be assigned through the admin API, and who may assign them.
export const ASSIGNABLE_BY_ADMIN = ROLES.filter((r) => r !== 'owner');

// Permission check for controllers that already have the request: can(req, 'order.read_all').
export const can = (req, permission) => !!req.membership && roleHas(req.membership.role, permission);
