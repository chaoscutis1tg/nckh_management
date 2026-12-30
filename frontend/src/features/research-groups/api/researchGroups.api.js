import httpClient from '../../../lib/httpClient.js';

export const researchGroupsApi = {
  list: (params) => httpClient.get('/research-groups', { params }),
  suggestCode: (params) => httpClient.get('/research-groups/suggest-code', { params }),
  create: (payload) => httpClient.post('/research-groups', payload),
  update: (id, payload) => httpClient.patch(`/research-groups/${id}`, payload),
  softDelete: (id) => httpClient.delete(`/research-groups/${id}`),
  restore: (id) => httpClient.post(`/research-groups/${id}/restore`),
  buildExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/research-groups/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },
};
