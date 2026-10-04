import { AdminAuditLog } from '../models/index.js';

// Records a destructive admin action (issue #171: "no server-side audit
// trail ... data is gone immediately with no recovery path"). `details`
// should capture enough of the row being removed (name, slug, etc.) to be
// useful after the fact, since the row itself won't exist to look up again.
//
// Logging failure must never block the admin action it's recording — an
// audit trail that could break the very operation it watches would be worse
// than no audit trail. Logged to the console so a failure is still visible.
export const recordAdminAction = async ({ adminId, tenantId, action, targetType, targetId, details }) => {
  try {
    // tenantId: pass req.tenantId. Omitted only by callers not yet converted to
    // tenant scoping, which fall back to the model's transitional default.
    await AdminAuditLog.create({ adminId, ...(tenantId !== undefined ? { tenantId } : {}), action, targetType, targetId, details });
  } catch (err) {
    console.error(`Failed to record admin audit log (${action} ${targetType} ${targetId}):`, err.message);
  }
};
