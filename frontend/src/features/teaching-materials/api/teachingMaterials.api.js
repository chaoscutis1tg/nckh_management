import httpClient from '../../../lib/httpClient.js';

export const teachingMaterialsApi = {
  list: (params) => httpClient.get('/teaching-materials', { params }),
  suggestCode: (params) => httpClient.get('/teaching-materials/suggest-code', { params }),
  create: (payload) => httpClient.post('/teaching-materials', payload),
  update: (id, payload) => httpClient.patch(`/teaching-materials/${id}`, payload),
  softDelete: (id) => httpClient.delete(`/teaching-materials/${id}`),
  restore: (id) => httpClient.post(`/teaching-materials/${id}/restore`),
  buildExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/teaching-materials/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },
};
