import httpClient from '../../../lib/httpClient.js';

export const authApi = {
  login: (payload) => httpClient.post('/auth/login', payload),
  logout: () => httpClient.post('/auth/logout'),
  getMe: () => httpClient.get('/auth/me'),
  getMyWorkspace: (params) => httpClient.get('/auth/my-workspace', { params }),
  updateProfile: (payload) => httpClient.patch('/auth/profile', payload),
  uploadAvatar: (file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return httpClient.post('/auth/avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  changePassword: (payload) => httpClient.patch('/auth/change-password', payload),
  requestPasswordReset: (payload) => httpClient.post('/auth/forgot-password', payload),
  resetPasswordWithOtp: (payload) => httpClient.post('/auth/reset-password', payload),
};
