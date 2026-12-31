import httpClient from '../../../lib/httpClient.js';

export const peopleApi = {
  list: (params) => httpClient.get('/people', { params }),
  getById: (id) => httpClient.get(`/people/${id}`),
  getDossier: (id) => httpClient.get(`/people/${id}/dossier`),
  suggestCode: (params) => httpClient.get('/people/suggest-code', { params }),
  autocomplete: (params) => httpClient.get('/people/autocomplete', { params }),
  create: (payload) => httpClient.post('/people', payload),
  update: (id, payload) => httpClient.patch(`/people/${id}`, payload),
  softDelete: (id) => httpClient.delete(`/people/${id}`),
  restore: (id) => httpClient.post(`/people/${id}/restore`),
  getAccountStatus: (id) => httpClient.get(`/people/${id}/account-status`),
  resetAccountPassword: (id, newPassword) =>
    httpClient.post(`/people/${id}/reset-account-password`, { newPassword }),
  buildExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return `${base}/people/excel/export${suffix}`;
  },
};
