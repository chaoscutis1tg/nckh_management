import httpClient from '../../../lib/httpClient.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export const systemAdminApi = {
  listUsers: (params) => httpClient.get('/system/users', { params }),
  createUser: (payload) => httpClient.post('/system/users', payload),
  updateUser: (id, payload) => httpClient.patch(`/system/users/${id}`, payload),
  resetPassword: (id, payload) => httpClient.post(`/system/users/${id}/reset-password`, payload),
  deleteUser: (id) => httpClient.delete(`/system/users/${id}`),
  restoreUser: (id) => httpClient.post(`/system/users/${id}/restore`),
  bulkProvisionUsers: (payload) => httpClient.post('/system/users/bulk-provision', payload),
  listAuditLogs: (params) => httpClient.get('/system/audit-logs', { params }),
  getStorageOverview: () => httpClient.get('/system/storage-overview'),
  runServerBackupNow: () => httpClient.post('/system/backup/run-now'),
  restoreSavedBackup: (fileName) =>
    httpClient.post(`/system/backup/restore-saved/${encodeURIComponent(fileName)}`),
  restoreUploadedBackup: (file) => {
    const fd = new FormData();
    fd.append('backupFile', file);
    return httpClient.post('/system/backup/restore-upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },
  cleanupOrphanFiles: () => httpClient.post('/system/storage/cleanup-orphans'),
  trimRoutineAuthLogs: (retentionDays = 365) =>
    httpClient.post('/system/storage/trim-auth-logs', { retentionDays }),
  buildBackupDownloadUrl: () => `${API_BASE}/system/backup/export`,
  buildSavedBackupFileUrl: (fileName) =>
    `${API_BASE}/system/backup/files/${encodeURIComponent(fileName)}`,
  getSystemSettings: () => httpClient.get('/system/settings'),
  updateSystemSettings: (payload) => httpClient.put('/system/settings', payload),
  sendTestSystemEmail: (to) => httpClient.post('/system/settings/test-email', { to }),
  getHealthMonitor: () => httpClient.get('/system/health-monitor'),
  getEmailTemplatesOverview: () => httpClient.get('/system/email-templates'),
  previewEmailTemplate: (payload) => httpClient.post('/system/email-templates/preview', payload),
  updateEmailTriggers: (payload) => httpClient.patch('/system/email-templates/triggers', payload),
  sendTemplateTestEmail: (payload) =>
    httpClient.post('/system/email-templates/send-test', payload),
  broadcastCampusEmail: (payload) =>
    httpClient.post('/system/email-templates/broadcast', payload),
};
