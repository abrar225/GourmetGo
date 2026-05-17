'use client';
import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useCartStore } from '../../store/useCartStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useShallow } from 'zustand/shallow';

export default function CartSidebar() {
  const router = useRouter();
  // ✅ Granular shallow selectors
  const { 
    isOpen, 
    toggleCart, 
    items, 
    total_amount,
    updateItem, 
    removeItem, 
    fetchCart,
    isLoading,
    error,
  } = useCartStore(
    useShallow((s) => ({
      isOpen: s.isOpen,
      toggleCart: s.toggleCart,
      items: s.items,
      total_amount: s.total_amount,
      updateItem: s.updateItem,
      removeItem: s.removeItem,
      fetchCart: s.fetchCart,
      isLoading: s.isLoading,
      error: s.error,
    }))
  );
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    if (isAuthenticated) {
      void fetchCart();
    }
  }, [fetchCart, isAuthenticated]);

  if (!isOpen) return null;

  const handleCheckout = async () => {
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    router.push('/checkout');
  };

  return (
    <>
      <div 
        style={{ position: 'fixed', inset: 0, background: 'rgba(6, 6, 8, 0.64)', zIndex: 100, backdropFilter: 'blur(4px)' }} 
        onClick={toggleCart} 
      />
      <div className="glass-panel" style={{ 
        position: 'fixed', 
        top: 0, 
        right: 0, 
        bottom: 0, 
        width: 'min(420px, 100vw)', 
        zIndex: 101, 
        display: 'flex', 
        flexDirection: 'column',
        borderRadius: '28px 0 0 28px',
        background: 'linear-gradient(180deg, rgba(22,23,27,0.98), rgba(13,14,17,0.98))',
        borderLeft: '1px solid rgba(255,255,255,0.08)'
      }}>
        <div style={{ padding: '1.15rem 1.2rem', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ color: '#fff5eb', fontSize: '2rem' }}>Your Cart</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>Review items before checkout.</p>
          </div>
          <button onClick={toggleCart} aria-label="Close cart" title="Close cart" style={{ background: 'rgba(255,255,255,0.06)', width: '40px', height: '40px', borderRadius: '999px', fontSize: '1.25rem', cursor: 'pointer', color: '#f2e7dc' }}>×</button>
        </div>

        <div style={{ flex: 1, padding: '1.1rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {error ? (
            <div style={{ padding: '0.95rem 1rem', borderRadius: '18px', background: 'rgba(220,79,63,0.14)', color: '#ffb2a8', border: '1px solid rgba(220,79,63,0.18)' }}>
              {error}
            </div>
          ) : null}
          {items.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: 'var(--space-8)' }}>
              {isAuthenticated ? 'Your cart is empty. Add some delicious food!' : 'Sign in to start building your cart.'}
            </p>
          ) : (
            items.map(item => (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.9rem', padding: '1rem', borderRadius: '24px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ flex: 1 }}>
                  <strong style={{ color: '#fff4e9' }}>{item.menu_item_name || `Item #${item.menu_item_id}`}</strong>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.2rem' }}>Rs. {item.unit_price}</p>
                  
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.85rem' }}>
                    <button className="btn btn-secondary" style={{ minHeight: '36px', minWidth: '36px', padding: 0 }} onClick={() => updateItem(item.id, item.quantity - 1)} disabled={item.quantity <= 1 || isLoading} aria-label="Decrease quantity" title="Decrease quantity">-</button>
                    <span style={{ color: '#fff4e9', fontWeight: 700 }}>{item.quantity}</span>
                    <button className="btn btn-secondary" style={{ minHeight: '36px', minWidth: '36px', padding: 0 }} onClick={() => updateItem(item.id, item.quantity + 1)} disabled={isLoading} aria-label="Increase quantity" title="Increase quantity">+</button>
                  </div>
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                  <strong style={{ color: '#fff4e9' }}>Rs. {item.subtotal}</strong>
                  <button onClick={() => removeItem(item.id)} aria-label={`Remove ${item.menu_item_name || 'item'} from cart`} title="Remove item" style={{ background: 'transparent', border: 'none', color: '#ff9f8f', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold' }}>Remove</button>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div style={{ padding: '1.1rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', fontSize: '1.15rem', fontWeight: 'bold', color: '#fff4e9' }}>
              <span>Total</span>
              <span>Rs. {total_amount}</span>
            </div>
            
            <button 
              className="btn btn-primary" 
              style={{ width: '100%', fontSize: '1.02rem' }}
              onClick={handleCheckout}
              disabled={isLoading}
            >
              {isLoading ? 'Processing...' : 'Continue To Checkout'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
