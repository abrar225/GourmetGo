import axios from 'axios';
import Cookies from 'js-cookie';
import { clearAuthTokens, setAccessToken } from './authCookies';

function normalizeApiBaseUrl(rawUrl: string | undefined): string {
  const value = rawUrl?.trim();
  if (!value) {
    // In development, fall back gracefully. In production builds, this will
    // surface as an obvious error rather than silently hitting localhost.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('[GourmeGo] NEXT_PUBLIC_API_URL is not set. Cannot start the app without a backend URL.');
    }
    return 'http://localhost:8000/api';
  }

  const withoutTrailingSlash = value.replace(/\/+$/, '');
  if (/\/api(\/v\d+)?$/i.test(withoutTrailingSlash)) {
    return withoutTrailingSlash;
  }

  return `${withoutTrailingSlash}/api`;
}

const API_BASE_URL = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractResults<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) {
    return payload as T[];
  }

  if (payload && typeof payload === 'object' && Array.isArray((payload as { results?: unknown[] }).results)) {
    return (payload as { results: T[] }).results;
  }

  return [];
}

export function isNetworkError(error: unknown): boolean {
  return axios.isAxiosError(error) && !error.response;
}

export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }

  if (!error.response) {
    return 'Unable to reach the GourmeGo backend right now.';
  }

  const payload = error.response.data as
    | {
        error?: string | { message?: string; details?: Record<string, unknown> };
        detail?: string;
        non_field_errors?: string[];
        [key: string]: unknown;
      }
    | undefined;

  if (typeof payload?.error === 'string' && payload.error.trim()) {
    return payload.error;
  }

  if (payload?.error && typeof payload.error === 'object' && payload.error.message) {
    return payload.error.message;
  }

  if (Array.isArray(payload?.non_field_errors) && payload.non_field_errors.length > 0) {
    return payload.non_field_errors[0];
  }

  if (payload && typeof payload === 'object') {
    for (const value of Object.values(payload)) {
      if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'string') {
        return value[0];
      }
    }
  }

  return payload?.detail || fallback;
}

// Request interceptor to attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = Cookies.get('access_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    // If error is 401 (Unauthorized) and haven't tried refreshing yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const refreshToken = Cookies.get('refresh_token');
        if (!refreshToken) throw new Error('No refresh token');

        // Request new access token from Django
        const response = await axios.post(`${API_BASE_URL}/auth/refresh/`, {
          refresh: refreshToken,
        });

        const newAccessToken = response.data.access;
        // Update cookie honoring remember-login preference
        setAccessToken(newAccessToken);

        // Update default headers and retry original request
        api.defaults.headers.common['Authorization'] = `Bearer ${newAccessToken}`;
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        
        return api(originalRequest);
      } catch (refreshError) {
        // Refresh failed, probably expired. Clear tokens.
        clearAuthTokens();
        // Redirect to login handled by AuthStore or router layer
        if (typeof window !== 'undefined') {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);


// Rider API Functions
export const riderApi = {
  getDashboardStats: async () => {
    const res = await api.get('/delivery/dashboard-stats/');
    return res.data;
  },
  getEarningsGraph: async () => {
    const res = await api.get('/delivery/earnings-graph/');
    return res.data;
  },
  getDeliveries: async <T = unknown>() => {
    const res = await api.get('/delivery/assignments/');
    return extractResults<T>(res.data);
  },
  getReviews: async <T = unknown>() => {
    const res = await api.get('/delivery/reviews/');
    return extractResults<T>(res.data);
  },
  getSupportTickets: async <T = unknown>() => {
    const res = await api.get('/delivery/support/');
    return extractResults<T>(res.data);
  },
  createSupportTicket: async (data: { subject: string; description: string; category?: string }) => {
    const res = await api.post('/delivery/support/', data);
    return res.data;
  },
};

export default api;
