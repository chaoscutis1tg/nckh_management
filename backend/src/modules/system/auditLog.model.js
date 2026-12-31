import mongoose from 'mongoose';

export const AUDIT_ACTIONS = [
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'CHANGE_PASSWORD',
  'REQUEST_PASSWORD_RESET',
  'RESET_PASSWORD',
  'CREATE',
  'UPDATE',
  'SOFT_DELETE',
  'DEACTIVATE_REFERENCED',
  'RESTORE',
  'IMPORT_EXCEL',
  'UPLOAD_EVIDENCE',
  'ATTACH_CLOUD_LINK',
  'DELETE_EVIDENCE',
  'VERSION_UPGRADE',
  'DEACTIVATE_RULE',
  'FINALIZE_CONVERSION',
  'EXPORT_BACKUP',
  'AUTO_BACKUP',
  'STORAGE_MAINTENANCE',
  'CREATE_DISBURSEMENT',
  'APPROVE_DISBURSEMENT',
  'DISBURSE_PAYMENT',
  'CONFIRM_RECEIPT',
  'REJECT_DISBURSEMENT',
  'UPDATE_PROFILE',
  'SUBMIT_PROPOSAL',
  'FACULTY_REVIEW_PROPOSAL',
  'OFFICE_APPROVE_PROPOSAL',
  'TOGGLE_RECORD_LOCK',
  'SEND_REMINDER_EMAIL',
  'UNDO_ACTION',
  'RESTORE_BACKUP',
  'BULK_PROVISION_USERS',
  'UPDATE_SYSTEM_SETTINGS',
];

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    actorUsername: { type: String, trim: true, default: 'system' },
    actorFullName: { type: String, trim: true, default: 'Hệ thống' },
    action: {
      type: String,
      required: true,
      enum: AUDIT_ACTIONS,
      index: true,
    },
    module: {
      type: String,
      required: true,
      index: true,
    },
    targetId: {
      type: String,
      default: null,
      index: true,
    },
    targetCode: {
      type: String,
      default: '',
    },
    summary: {
      type: String,
      required: true,
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    ipAddress: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ module: 1, action: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
