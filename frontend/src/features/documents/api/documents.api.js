import httpClient from '../../../lib/httpClient.js';

export const documentsApi = {
  list: (params) => httpClient.get('/documents', { params }),
  suggestCode: (params) => httpClient.get('/documents/suggest-code', { params }),
  create: (payload) => httpClient.post('/documents', payload),
  update: (id, payload) => httpClient.patch(`/documents/${id}`, payload),
  softDelete: (id) => httpClient.delete(`/documents/${id}`),
  restore: (id) => httpClient.post(`/documents/${id}/restore`),
  buildExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/documents/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },
};
