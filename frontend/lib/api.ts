import axios from 'axios';

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api',
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('ld_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('ld_token');
      localStorage.removeItem('ld_user');
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const getErr = (e: any, fallback = 'Something went wrong') =>
  e?.response?.data?.message ||
  e?.response?.data?.error ||
  (e?.response?.data?.errors
    ? Object.values(e.response.data.errors).flat().join(' ')
    : null) ||
  fallback;
  