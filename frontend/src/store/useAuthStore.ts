import { create } from 'zustand';
import Cookies from 'js-cookie';
import api from '../lib/api';
import { clearAuthTokens, setAuthTokens } from '../lib/authCookies';

export type UserRole = 'customer' | 'restaurant_owner' | 'delivery_partner' | 'admin';

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  phone_number?: string;
  role: UserRole;
  approval_required?: boolean;
  verification_status?: 'pending' | 'approved' | 'rejected' | string;
  verification_message?: string;
  verification_rejection_reason?: string;
  can_access_dashboard?: boolean;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (access: string, refresh: string, rememberLogin?: boolean, userData?: User) => Promise<void>;
  logout: () => void;
  fetchProfile: () => Promise<void>;
  checkAuth: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  login: async (access: string, refresh: string, rememberLogin = true, userData?: User) => {
    setAuthTokens(access, refresh, rememberLogin);
    api.defaults.headers.common['Authorization'] = `Bearer ${access}`;
    if (userData) {
      set({ user: userData, isAuthenticated: true, isLoading: false });
    }
    await get().fetchProfile();
  },

  logout: () => {
    clearAuthTokens();
    delete api.defaults.headers.common['Authorization'];
    set({ user: null, isAuthenticated: false });
    window.location.href = '/login';
  },

  fetchProfile: async () => {
    try {
      set({ isLoading: true });
      const response = await api.get('/auth/me/');
      set({ user: response.data, isAuthenticated: true, isLoading: false });
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to fetch profile', error);
      get().logout();
      set({ isLoading: false });
    }
  },

  checkAuth: () => {
    const token = Cookies.get('access_token');
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      get().fetchProfile();
    } else {
      set({ isLoading: false });
    }
  }
}));
