import httpClient from '../../../lib/httpClient.js';

export const ipEventsApi = {
  listAssets: (params) => httpClient.get('/ip-events/assets', { params }),
  suggestAssetCode: (params) => httpClient.get('/ip-events/assets/suggest-code', { params }),
  createAsset: (payload) => httpClient.post('/ip-events/assets', payload),
  updateAsset: (id, payload) => httpClient.patch(`/ip-events/assets/${id}`, payload),
  deleteAsset: (id) => httpClient.delete(`/ip-events/assets/${id}`),
  restoreAsset: (id) => httpClient.post(`/ip-events/assets/${id}/restore`),
  buildAssetsExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/ip-events/assets/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },

  listEvents: (params) => httpClient.get('/ip-events/events', { params }),
  suggestEventCode: (params) => httpClient.get('/ip-events/events/suggest-code', { params }),
  createEvent: (payload) => httpClient.post('/ip-events/events', payload),
  updateEvent: (id, payload) => httpClient.patch(`/ip-events/events/${id}`, payload),
  deleteEvent: (id) => httpClient.delete(`/ip-events/events/${id}`),
  restoreEvent: (id) => httpClient.post(`/ip-events/events/${id}/restore`),
  buildEventsExportUrl: (params = {}) => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return `${base}/ip-events/events/excel/export${qs.toString() ? `?${qs.toString()}` : ''}`;
  },
};
