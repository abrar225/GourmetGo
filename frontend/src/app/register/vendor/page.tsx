'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api, { getApiErrorMessage } from '../../../lib/api';
import { AuthBrandBar, AuthField, RegisterProgress } from '../../../components/auth/AuthScaffold';

export default function VendorRegisterPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    password: '',
    password_confirm: '',
    business_name: '',
    legal_name: '',
    support_email: '',
    support_phone: '',
    tax_id: '',
    business_registration_number: '',
    food_safety_license_number: '',
    government_id_number: '',
    business_license_document: '',
    food_safety_document: '',
    government_id_document: '',
    bank_account_holder_name: '',
    bank_account_last4: '',
    restaurant_name: '',
    cuisine: '',
    description: '',
    address: '',
    restaurant_phone_number: '',
    average_prep_time: 30,
  });

  const updateField = (field: keyof typeof form, value: string | number) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/register/vendor/', form);
      router.push(`/login/vendor?notice=verify-email&email=${encodeURIComponent(form.email)}`);
    } catch (submissionError) {
      setError(getApiErrorMessage(submissionError, 'Could not complete vendor registration.'));
      setLoading(false);
    }
  };

  return (
    <main className="st-auth-page">
      <AuthBrandBar />
      <div style={{ width: '100%' }}>
        <RegisterProgress />
        <section className="st-auth-card wide" style={{ margin: '0 auto' }}>
          <div className="st-auth-head">
            <h2>Vendor Registration</h2>
            <p>Submit business, restaurant, banking, and compliance details for admin review.</p>
          </div>
          {error ? <div className="st-auth-error" role="alert">{error}</div> : null}
          <form className="st-auth-form" onSubmit={handleSubmit}>
            <div className="st-auth-grid">
              <AuthField label="Owner First Name" name="first_name" value={form.first_name} onChange={(value) => updateField('first_name', value)} required />
              <AuthField label="Owner Last Name" name="last_name" value={form.last_name} onChange={(value) => updateField('last_name', value)} required />
              <AuthField label="Login Email" name="email" type="email" value={form.email} onChange={(value) => updateField('email', value)} required />
              <AuthField label="Owner Phone" name="phone" value={form.phone_number} onChange={(value) => updateField('phone_number', value)} required />
              <AuthField label="Password" name="password" type="password" value={form.password} onChange={(value) => updateField('password', value)} required minLength={8} />
              <AuthField label="Confirm Password" name="password_confirm" type="password" value={form.password_confirm} onChange={(value) => updateField('password_confirm', value)} required minLength={8} />
              <AuthField label="Business Name" name="business_name" value={form.business_name} onChange={(value) => updateField('business_name', value)} required />
              <AuthField label="Legal Entity Name" name="legal_name" value={form.legal_name} onChange={(value) => updateField('legal_name', value)} />
              <AuthField label="Support Email" name="support_email" type="email" value={form.support_email} onChange={(value) => updateField('support_email', value)} />
              <AuthField label="Support Phone" name="support_phone" value={form.support_phone} onChange={(value) => updateField('support_phone', value)} />
              <AuthField label="Tax ID / GSTIN" name="tax_id" value={form.tax_id} onChange={(value) => updateField('tax_id', value)} />
              <AuthField label="Business Registration No." name="business_registration_number" value={form.business_registration_number} onChange={(value) => updateField('business_registration_number', value)} required />
              <AuthField label="Food Safety License No." name="food_safety_license_number" value={form.food_safety_license_number} onChange={(value) => updateField('food_safety_license_number', value)} required />
              <AuthField label="Owner Govt ID Number" name="government_id_number" value={form.government_id_number} onChange={(value) => updateField('government_id_number', value)} required />
              <AuthField label="Business License Document URL" name="business_license_document" type="url" value={form.business_license_document} onChange={(value) => updateField('business_license_document', value)} required />
              <AuthField label="Food Safety Document URL" name="food_safety_document" type="url" value={form.food_safety_document} onChange={(value) => updateField('food_safety_document', value)} required />
              <AuthField label="Government ID Document URL" name="government_id_document" type="url" value={form.government_id_document} onChange={(value) => updateField('government_id_document', value)} required />
              <AuthField label="Bank Account Holder Name" name="bank_account_holder_name" value={form.bank_account_holder_name} onChange={(value) => updateField('bank_account_holder_name', value)} required />
              <AuthField label="Bank Account Last 4 Digits" name="bank_account_last4" value={form.bank_account_last4} onChange={(value) => updateField('bank_account_last4', value)} required maxLength={4} />
              <AuthField label="Restaurant Name" name="restaurant_name" value={form.restaurant_name} onChange={(value) => updateField('restaurant_name', value)} required />
              <AuthField label="Cuisine Type" name="cuisine" value={form.cuisine} onChange={(value) => updateField('cuisine', value)} />
              <AuthField label="Restaurant Phone" name="restaurant_phone_number" value={form.restaurant_phone_number} onChange={(value) => updateField('restaurant_phone_number', value)} />
              <AuthField label="Average Prep Time" name="average_prep_time" type="number" value={form.average_prep_time} onChange={(value) => updateField('average_prep_time', Number(value))} />
              <div className="st-auth-field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="address">Restaurant Address</label>
                <input id="address" className="st-input" value={form.address} onChange={(event) => updateField('address', event.target.value)} required />
              </div>
              <div className="st-auth-field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="description">Restaurant Description</label>
                <textarea id="description" className="st-textarea" value={form.description} onChange={(event) => updateField('description', event.target.value)} />
              </div>
            </div>
            <button className="st-auth-submit" type="submit" disabled={loading}>
              {loading ? 'Submitting application...' : 'Submit Vendor Application'}
            </button>
          </form>
        </section>
        <div className="st-auth-foot">
          Already applied? <Link href="/login/vendor">Vendor login</Link>
        </div>
      </div>
    </main>
  );
}
