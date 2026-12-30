import httpClient from '../../../lib/httpClient.js';

export const publicationsApi = {
  list: (params) => httpClient.get('/publications', { params }),
  suggestCode: (params) => httpClient.get('/publications/suggest-code', { params }),
  lookupDoi: (doi) => httpClient.get('/publications/lookup-doi', { params: { doi } }),
  create: (payload) => httpClient.post('/publications', payload),
  update: (id, payload) => httpClient.patch(`/publications/${id}`, payload),
  softDelete: (id) => httpClient.delete(`/publications/${id}`),
  restore: (id) => httpClient.post(`/publications/${id}/restore`),
  buildExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/publications/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },
};

