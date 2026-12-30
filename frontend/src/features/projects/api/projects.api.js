import httpClient from '../../../lib/httpClient.js';

export const projectsApi = {
  list: (params) => httpClient.get('/projects', { params }),
  getById: (id) => httpClient.get(`/projects/${id}`),
  suggestCode: (params) => httpClient.get('/projects/suggest-code', { params }),
  create: (payload) => httpClient.post('/projects', payload),
  update: (id, payload) => httpClient.patch(`/projects/${id}`, payload),
  softDelete: (id) => httpClient.delete(`/projects/${id}`),
  restore: (id) => httpClient.post(`/projects/${id}/restore`),
  propose: (payload) => httpClient.post('/projects/propose', payload),
  facultyReview: (id, payload) => httpClient.patch(`/projects/${id}/faculty-review`, payload),
  officeApprove: (id, payload) => httpClient.patch(`/projects/${id}/office-approve`, payload),
  toggleLock: (id) => httpClient.post(`/projects/${id}/toggle-lock`),
  buildExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/projects/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },
};

