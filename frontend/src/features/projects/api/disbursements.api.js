import httpClient from '../../../lib/httpClient.js';

export const disbursementsApi = {
  list: (params) => httpClient.get('/disbursements', { params }),
  create: (payload) => httpClient.post('/disbursements', payload),
  approve: (id) => httpClient.patch(`/disbursements/${id}/approve`),
  disburse: (id, payload = {}) => httpClient.patch(`/disbursements/${id}/disburse`, payload),
  confirmReceipt: (id, payload) =>
    httpClient.patch(`/disbursements/${id}/confirm-receipt`, payload),
  reportIssue: (id, payload) => httpClient.patch(`/disbursements/${id}/report-issue`, payload),
  reject: (id, payload) => httpClient.patch(`/disbursements/${id}/reject`, payload),
  softDelete: (id) => httpClient.delete(`/disbursements/${id}`),
  buildExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/disbursements/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },
};
