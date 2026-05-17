import { create } from 'zustand';
import Cookies from 'js-cookie';
import api, { getApiErrorMessage } from '../lib/api';

export interface CartItem {
  id: number;
  menu_item_id: number;
  menu_item_name: string;
  quantity: number;
  unit_price: string;
  subtotal: string;
}

export interface CartState {
  id: number | null;
  items: CartItem[];
  total_amount: string;
  restaurant: string | null;
  isOpen: boolean;
  isLoading: boolean;
  error: string;
}

interface CartStore extends CartState {
  toggleCart: () => void;
  fetchCart: () => Promise<void>;
  addItem: (menuItemId: number, quantity?: number) => Promise<void>;
  updateItem: (itemId: number, quantity: number) => Promise<void>;
  removeItem: (itemId: number) => Promise<void>;
  checkout: (addressId: number, couponCode?: string, paymentMethod?: 'cod' | 'upi') => Promise<unknown>;
}

export const useCartStore = create<CartStore>((set, get) => ({
  id: null,
  items: [],
  total_amount: '0.00',
  restaurant: null,
  isOpen: false,
  isLoading: false,
  error: '',

  toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),

  fetchCart: async () => {
    if (!Cookies.get('access_token')) {
      set({ id: null, items: [], total_amount: '0.00', restaurant: null, isLoading: false, error: '' });
      return;
    }

    try {
      set({ isLoading: true, error: '' });
      const res = await api.get('/cart/');
      set({ ...res.data, isLoading: false });
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to fetch cart', error);
      set({ isLoading: false, error: getApiErrorMessage(error, 'Could not load your cart.') });
    }
  },

  addItem: async (menuItemId: number, quantity = 1) => {
    if (!Cookies.get('access_token')) {
      set({ error: 'Please sign in before adding items to your cart.', isOpen: true });
      return;
    }

    try {
      set({ isLoading: true, error: '' });
      await api.post('/cart/items/', { menu_item_id: menuItemId, quantity });
      await get().fetchCart();
      set({ isOpen: true });
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to add to cart', error);
      set({ isLoading: false, error: getApiErrorMessage(error, 'Could not add that item to your cart.') });
    }
  },

  updateItem: async (itemId: number, quantity: number) => {
    if (quantity <= 0) {
      await get().removeItem(itemId);
      return;
    }

    try {
      set({ isLoading: true, error: '' });
      await api.patch(`/cart/items/${itemId}/`, { quantity });
      await get().fetchCart();
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to update cart item', error);
      set({ isLoading: false, error: getApiErrorMessage(error, 'Could not update this cart item.') });
    }
  },

  removeItem: async (itemId: number) => {
    try {
      set({ isLoading: true, error: '' });
      await api.delete(`/cart/items/${itemId}/delete/`);
      await get().fetchCart();
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to remove item', error);
      set({ isLoading: false, error: getApiErrorMessage(error, 'Could not remove that item.') });
    }
  },

  checkout: async (addressId: number, couponCode = '', paymentMethod: 'cod' | 'upi' = 'cod') => {
    try {
      set({ isLoading: true, error: '' });
      const response = await api.post('/cart/checkout/', {
        address_id: addressId,
        coupon_code: couponCode || undefined,
        payment_method: paymentMethod,
      });
      set({ items: [], total_amount: '0.00', restaurant: null, id: null, isOpen: false, isLoading: false, error: '' });
      return response.data;
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Checkout failed', error);
      const message = getApiErrorMessage(error, 'Checkout failed.');
      set({ isLoading: false, error: message });
      throw error;
    }
  }
}));
