import axios from 'axios';

const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

httpClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.message ||
      'Không thể kết nối tới máy chủ. Vui lòng thử lại.';
    return Promise.reject({
      status: error.response?.status,
      message,
      errors: error.response?.data?.errors || null,
    });
  }
);

export default httpClient;
