import httpClient from '../../../lib/httpClient.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export const conversionsApi = {
  listRules: (params) => httpClient.get('/conversions/rules', { params }),
  createRule: (payload) => httpClient.post('/conversions/rules', payload),
  updateRule: (id, payload) => httpClient.patch(`/conversions/rules/${id}`, payload),
  deleteRule: (id) => httpClient.delete(`/conversions/rules/${id}`),
  restoreRule: (id) => httpClient.post(`/conversions/rules/${id}/restore`),

  runDryRun: (payload) => httpClient.post('/conversions/dry-run', payload),
  finalizeYear: (payload) => httpClient.post('/conversions/finalize', payload),

  listLecturerSummary: (params) => httpClient.get('/conversions/lecturer-summary', { params }),
  listResults: (params) => httpClient.get('/conversions/results', { params }),

  buildExportExcelUrl: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, v);
    });
    const queryStr = qs.toString();
    return `${API_BASE}/conversions/excel/export${queryStr ? `?${queryStr}` : ''}`;
  },
};
