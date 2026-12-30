import httpClient from '../../../lib/httpClient.js';

export const catalogsApi = {
  listUnits: (params) => httpClient.get('/catalogs/units', { params }),
  createUnit: (payload) => httpClient.post('/catalogs/units', payload),
  updateUnit: (id, payload) => httpClient.patch(`/catalogs/units/${id}`, payload),
  deleteUnit: (id) => httpClient.delete(`/catalogs/units/${id}`),
  restoreUnit: (id) => httpClient.post(`/catalogs/units/${id}/restore`),

  listItems: (params) => httpClient.get('/catalogs/items', { params }),
  createItem: (payload) => httpClient.post('/catalogs/items', payload),
  updateItem: (id, payload) => httpClient.patch(`/catalogs/items/${id}`, payload),
  deleteItem: (id) => httpClient.delete(`/catalogs/items/${id}`),
  restoreItem: (id) => httpClient.post(`/catalogs/items/${id}/restore`),
};
