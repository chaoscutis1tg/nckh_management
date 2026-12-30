import httpClient from '../../../lib/httpClient.js';

export const studentProjectsApi = {
  list: (params) => httpClient.get('/student-projects', { params }),
  getById: (id) => httpClient.get(`/student-projects/${id}`),
  suggestCode: (params) => httpClient.get('/student-projects/suggest-code', { params }),
  create: (payload) => httpClient.post('/student-projects', payload),
  update: (id, payload) => httpClient.patch(`/student-projects/${id}`, payload),
  softDelete: (id) => httpClient.delete(`/student-projects/${id}`),
  restore: (id) => httpClient.post(`/student-projects/${id}/restore`),
  propose: (payload) => httpClient.post('/student-projects/propose', payload),
  facultyReview: (id, payload) => httpClient.patch(`/student-projects/${id}/faculty-review`, payload),
  officeApprove: (id, payload) => httpClient.patch(`/student-projects/${id}/office-approve`, payload),
  toggleLock: (id) => httpClient.post(`/student-projects/${id}/toggle-lock`),
  buildExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/student-projects/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },
};

