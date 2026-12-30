import httpClient from '../../../lib/httpClient.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export const systemAdminApi = {
  listUsers: (params) => httpClient.get('/system/users', { params }),
  createUser: (payload) => httpClient.post('/system/users', payload),
  updateUser: (id, payload) => httpClient.patch(`/system/users/${id}`, payload),
  resetPassword: (id, payload) => httpClient.post(`/system/users/${id}/reset-password`, payload),
  deleteUser: (id) => httpClient.delete(`/system/users/${id}`),
  restoreUser: (id) => httpClient.post(`/system/users/${id}/restore`),
  listAuditLogs: (params) => httpClient.get('/system/audit-logs', { params }),
  getStorageOverview: () => httpClient.get('/system/storage-overview'),
  runServerBackupNow: () => httpClient.post('/system/backup/run-now'),
  cleanupOrphanFiles: () => httpClient.post('/system/storage/cleanup-orphans'),
  trimRoutineAuthLogs: (retentionDays = 365) =>
    httpClient.post('/system/storage/trim-auth-logs', { retentionDays }),
  buildBackupDownloadUrl: () => `${API_BASE}/system/backup/export`,
  buildSavedBackupFileUrl: (fileName) =>
    `${API_BASE}/system/backup/files/${encodeURIComponent(fileName)}`,
};
