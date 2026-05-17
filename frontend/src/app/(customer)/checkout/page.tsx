'use client';

import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api, { extractResults, getApiErrorMessage } from '../../../lib/api';
import Symbol from '../../../components/ui/Symbol';
import { useAuthStore } from '../../../store/useAuthStore';
import { useCartStore } from '../../../store/useCartStore';
import { useShallow } from 'zustand/shallow';

interface Address {
  id: number;
  label?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  instructions?: string;
  is_default?: boolean;
}

function money(value: string | number) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? `Rs. ${numeric.toFixed(2)}` : String(value);
}

function addressText(address: Address) {
  return [address.address_line_1, address.address_line_2, address.city, address.state, address.postal_code]
    .filter(Boolean)
    .join(', ');
}

export default function CheckoutPage() {
  const router = useRouter();
  // ✅ Granular shallow selectors
  const { isAuthenticated, isLoading: authLoading } = useAuthStore(
    useShallow((s) => ({ isAuthenticated: s.isAuthenticated, isLoading: s.isLoading }))
  );
  const { items, total_amount, restaurant, isLoading, error: cartError, fetchCart, updateItem, removeItem, checkout } = useCartStore(
    useShallow((s) => ({
      items: s.items,
      total_amount: s.total_amount,
      restaurant: s.restaurant,
      isLoading: s.isLoading,
      error: s.error,
      fetchCart: s.fetchCart,
      updateItem: s.updateItem,
      removeItem: s.removeItem,
      checkout: s.checkout,
    }))
  );
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'upi'>('cod');
  const [couponCode, setCouponCode] = useState('');
  const [pageError, setPageError] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    void fetchCart();
    void api.get('/auth/addresses/')
      .then((response) => {
        const loadedAddresses = extractResults<Address>(response.data);
        setAddresses(loadedAddresses);
        const defaultAddress = loadedAddresses.find((address) => address.is_default) || loadedAddresses[0];
        setSelectedAddress(defaultAddress?.id || null);
      })
      .catch((addressError) => setPageError(getApiErrorMessage(addressError, 'Could not load delivery addresses.')));
  }, [authLoading, fetchCart, isAuthenticated, router]);

  const selectedAddressData = addresses.find((address) => address.id === selectedAddress);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  const handleClear = async () => {
    await Promise.all(items.map((item) => removeItem(item.id)));
  };

  const handleSubmit = async () => {
    if (!selectedAddress) {
      setPageError('Add or select a delivery address before checkout.');
      return;
    }
    try {
      setPlacingOrder(true);
      setPageError('');
      await checkout(selectedAddress, couponCode, paymentMethod);
      router.push('/orders');
    } catch (orderError) {
      setPageError(getApiErrorMessage(orderError, 'Checkout failed.'));
      setPlacingOrder(false);
    }
  };

  return (
    <div className="st-page st-cart-page">
      <header className="st-transaction-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button className="st-round-btn" type="button" onClick={() => router.back()} aria-label="Go back" style={{ boxShadow: 'none', background: 'transparent' }}>
            <Symbol name="arrow_back" />
          </button>
          <div>
            <h1 style={{ fontSize: 24 }}>Your Cart</h1>
            <p className="st-label" style={{ marginTop: 4 }}>{restaurant || 'Current order'}</p>
          </div>
        </div>
        {items.length > 0 ? <button className="st-link-btn" style={{ color: 'var(--st-error)' }} type="button" onClick={() => void handleClear()}>Clear</button> : null}
      </header>

      <main className="st-cart-main">
        {pageError || cartError ? <div className="st-auth-error" role="alert">{pageError || cartError}</div> : null}
        {items.length === 0 && !isLoading ? (
          <section className="st-summary-card" style={{ textAlign: 'center' }}>
            <h2 style={{ fontSize: 24 }}>Your cart is empty</h2>
            <p style={{ color: 'var(--st-on-variant)', marginTop: 8 }}>Add menu items from a restaurant before checkout.</p>
            <Link href="/" className="st-primary-btn" style={{ marginTop: 20 }}>Browse Restaurants</Link>
          </section>
        ) : (
          <>
            <section className="st-cart-list">
              {items.map((item) => (
                <article className="st-cart-item" key={item.id}>
                  <div className="st-cart-thumb"><div className="st-placeholder-media"><Symbol name="room_service" size={42} /></div></div>
                  <div className="st-cart-copy">
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
                        <h2 style={{ fontSize: 20, lineHeight: 1.25 }}>{item.menu_item_name}</h2>
                        <button type="button" onClick={() => void removeItem(item.id)} style={{ background: 'transparent', color: 'var(--st-on-variant)', cursor: 'pointer' }} aria-label="Remove item">
                          <Symbol name="close" />
                        </button>
                      </div>
                      <p style={{ color: 'var(--st-on-variant)', fontSize: 14, marginTop: 4 }}>{money(item.unit_price)} each</p>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 16 }}>
                      <div className="st-quantity">
                        <button type="button" onClick={() => void updateItem(item.id, item.quantity - 1)} aria-label="Decrease quantity"><Symbol name="remove" size={18} /></button>
                        <span className="st-label" style={{ color: 'var(--st-on-background)', minWidth: 12, textAlign: 'center' }}>{item.quantity}</span>
                        <button type="button" onClick={() => void updateItem(item.id, item.quantity + 1)} aria-label="Increase quantity"><Symbol name="add" size={18} /></button>
                      </div>
                      <span className="st-price" style={{ color: 'var(--st-on-background)' }}>{money(item.subtotal)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </section>

            <section style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: 20, marginBottom: 14 }}>Delivery Details</h2>
              <div className="st-summary-card" style={{ display: 'flex', gap: 16 }}>
                <Symbol name="location_on" style={{ color: 'var(--st-primary-container)' }} />
                <div style={{ flex: 1 }}>
                  {addresses.length > 1 ? (
                    <select className="st-select" value={selectedAddress || ''} onChange={(event) => setSelectedAddress(Number(event.target.value))}>
                      {addresses.map((address) => <option key={address.id} value={address.id}>{address.label || addressText(address) || `Address ${address.id}`}</option>)}
                    </select>
                  ) : null}
                  {selectedAddressData ? (
                    <>
                      <strong className="st-label" style={{ color: 'var(--st-on-background)' }}>{selectedAddressData.label || 'Delivery Address'}</strong>
                      <p style={{ color: 'var(--st-on-variant)', marginTop: 8 }}>{addressText(selectedAddressData)}</p>
                      {selectedAddressData.instructions ? <p style={{ color: 'var(--st-on-variant)', marginTop: 8, fontSize: 14, fontStyle: 'italic' }}>&quot;{selectedAddressData.instructions}&quot;</p> : null}
                    </>
                  ) : (
                    <p style={{ color: 'var(--st-on-variant)' }}>No delivery address is available on your account.</p>
                  )}
                </div>
              </div>
            </section>

            <section style={{ marginBottom: 28 }}>
              <div className="st-summary-card" style={{ display: 'grid', gap: 14 }}>
                <label className="st-label" htmlFor="couponCode" style={{ color: 'var(--st-on-background)' }}>Coupon or Promo Code</label>
                <input id="couponCode" className="st-input" value={couponCode} onChange={(event) => setCouponCode(event.target.value)} placeholder="Enter code" />
                <label className="st-label" htmlFor="paymentMethod" style={{ color: 'var(--st-on-background)' }}>Payment Method</label>
                <select id="paymentMethod" className="st-select" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as 'cod' | 'upi')}>
                  <option value="cod">Cash on Delivery</option>
                  <option value="upi">UPI</option>
                </select>
              </div>
            </section>

            <section className="st-summary-card">
              <h2 style={{ fontSize: 20 }}>Order Summary</h2>
              <div className="st-summary-lines">
                <div className="st-summary-line"><span>Subtotal ({itemCount} items)</span><span className="st-price" style={{ color: 'var(--st-on-background)' }}>{money(total_amount)}</span></div>
              </div>
              <div className="st-summary-total">
                <span style={{ fontFamily: '"Playfair Display", Georgia, serif', fontSize: 22 }}>Total</span>
                <span className="st-price" style={{ fontSize: 28, color: 'var(--st-primary-container)' }}>{money(total_amount)}</span>
              </div>
            </section>
          </>
        )}
      </main>

      {items.length > 0 ? (
        <div className="st-paybar">
          <div className="st-paybar-inner">
            <div>
              <p style={{ color: 'var(--st-on-variant)', fontSize: 14 }}>Total to pay</p>
              <p className="st-price" style={{ fontSize: 24, color: 'var(--st-primary-container)' }}>{money(total_amount)}</p>
            </div>
            <button className="st-primary-btn" type="button" onClick={() => void handleSubmit()} disabled={placingOrder || isLoading}>
              {placingOrder ? 'Placing Order...' : 'Proceed to Payment'} <Symbol name="arrow_forward" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
