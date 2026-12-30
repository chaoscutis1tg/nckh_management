import httpClient from '../../../lib/httpClient.js';

export const systemOverviewApi = {
  getHealth: () => httpClient.get('/health'),
  getModules: () => httpClient.get('/modules'),
  getDashboardSummary: (academicYear = 'ALL') =>
    httpClient.get('/dashboard/summary', {
      params: academicYear && academicYear !== 'ALL' ? { academicYear } : undefined,
    }),
  getDashboardAnalytics: ({ forceRefresh = false, academicYear = 'ALL' } = {}) => {
    const params = {};
    if (forceRefresh) params.refresh = '1';
    if (academicYear && academicYear !== 'ALL') params.academicYear = academicYear;
    return httpClient.get('/dashboard/analytics', {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
  },
  getOfficialReport: (params = {}) => httpClient.get('/official-report', { params }),
  getEmailStatus: () => httpClient.get('/notifications/email-status'),
  sendDeadlineReminders: () => httpClient.post('/notifications/send-deadline-reminders'),
  sendDisbursementReminders: () => httpClient.post('/notifications/send-disbursement-reminders'),
};
