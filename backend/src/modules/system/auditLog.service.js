import { AuditLog } from './auditLog.model.js';
import { invalidateDashboardCache } from './dashboardCache.service.js';

export async function recordAudit(req, { action, module, targetId = null, targetCode = '', summary, changes = null, actorOverride = null }) {
  invalidateDashboardCache();
  try {
    const actor = actorOverride || req?.user || null;
    const ip =
      req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req?.socket?.remoteAddress ||
      '';

    await AuditLog.create({
      actorId: actor?.sub || actor?._id || null,
      actorUsername: actor?.username || 'system',
      actorFullName: actor?.fullName || 'Hệ thống',
      action,
      module,
      targetId: targetId ? String(targetId) : null,
      targetCode,
      summary,
      changes,
      ipAddress: ip,
    });
  } catch (err) {
    console.error('[AuditLog] Không thể ghi nhật ký:', err.message);
  }
}
