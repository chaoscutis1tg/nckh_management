import httpClient from '../../../lib/httpClient.js';

export const systemOverviewApi = {
  getHealth: () => httpClient.get('/health'),
  getModules: () => httpClient.get('/modules'),
  getDashboardSummary: () => httpClient.get('/dashboard/summary'),
  getDashboardAnalytics: (forceRefresh = false) =>
    httpClient.get('/dashboard/analytics', {
      params: forceRefresh ? { refresh: '1' } : undefined,
    }),
  getOfficialReport: (params = {}) => httpClient.get('/official-report', { params }),
};
