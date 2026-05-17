'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AuthBrandBar, AuthField, RegisterProgress } from '../../../components/auth/AuthScaffold';
import api, { getApiErrorMessage } from '../../../lib/api';

const vehicleOptions = [
  { value: 'bike', label: 'Bike' },
  { value: 'scooter', label: 'Scooter' },
  { value: 'bicycle', label: 'Bicycle' },
];

export default function DeliveryRegisterPage() {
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
    vehicle_type: 'bike',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    government_id_number: '',
    driving_license_number: '',
    vehicle_registration_number: '',
    government_id_document: '',
    driving_license_document: '',
    vehicle_registration_document: '',
  });

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/register/delivery/', form);
      router.push(`/login/delivery?notice=verify-email&email=${encodeURIComponent(form.email)}`);
    } catch (submissionError) {
      setError(getApiErrorMessage(submissionError, 'Could not complete delivery registration.'));
      setLoading(false);
    }
  };

  return (
    <main className="st-auth-page">
      <AuthBrandBar />
      <div style={{ width: 'min(100%, 980px)' }}>
        <RegisterProgress />
        <section className="st-auth-card wide">
          <div className="st-auth-head">
            <h1>Delivery Partner Application</h1>
            <p>Submit rider identity, emergency contact, and vehicle documents for approval.</p>
          </div>
          {error ? <div className="st-auth-error" role="alert">{error}</div> : null}
          <form className="st-auth-form" onSubmit={handleSubmit}>
            <div className="st-auth-grid">
              <AuthField label="First Name" name="firstName" value={form.first_name} onChange={(value) => updateField('first_name', value)} icon="person" required />
              <AuthField label="Last Name" name="lastName" value={form.last_name} onChange={(value) => updateField('last_name', value)} icon="person" required />
              <AuthField label="Email" name="email" type="email" value={form.email} onChange={(value) => updateField('email', value)} icon="mail" required />
              <AuthField label="Phone Number" name="phone" value={form.phone_number} onChange={(value) => updateField('phone_number', value)} icon="call" required />
              <AuthField label="Password" name="password" type="password" value={form.password} onChange={(value) => updateField('password', value)} icon="lock" required minLength={8} />
              <AuthField label="Confirm Password" name="confirmPassword" type="password" value={form.password_confirm} onChange={(value) => updateField('password_confirm', value)} icon="lock" required minLength={8} />
              <div className="st-auth-field">
                <label htmlFor="vehicleType">Vehicle Type</label>
                <select className="st-select" id="vehicleType" value={form.vehicle_type} onChange={(event) => updateField('vehicle_type', event.target.value)}>
                  {vehicleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
              <AuthField label="Emergency Contact Name" name="emergencyContactName" value={form.emergency_contact_name} onChange={(value) => updateField('emergency_contact_name', value)} icon="contacts" required />
              <AuthField label="Emergency Contact Phone" name="emergencyContactPhone" value={form.emergency_contact_phone} onChange={(value) => updateField('emergency_contact_phone', value)} icon="call" required />
              <AuthField label="Government ID Number" name="governmentIdNumber" value={form.government_id_number} onChange={(value) => updateField('government_id_number', value)} icon="badge" required />
              <AuthField label="Driving License Number" name="drivingLicenseNumber" value={form.driving_license_number} onChange={(value) => updateField('driving_license_number', value)} icon="id_card" required />
              <AuthField label="Vehicle Registration Number" name="vehicleRegistrationNumber" value={form.vehicle_registration_number} onChange={(value) => updateField('vehicle_registration_number', value)} icon="two_wheeler" required />
              <AuthField label="Government ID Document URL" name="governmentIdDocument" type="url" value={form.government_id_document} onChange={(value) => updateField('government_id_document', value)} icon="upload_file" required />
              <AuthField label="Driving License Document URL" name="drivingLicenseDocument" type="url" value={form.driving_license_document} onChange={(value) => updateField('driving_license_document', value)} icon="upload_file" required />
              <AuthField label="Vehicle Registration Document URL" name="vehicleRegistrationDocument" type="url" value={form.vehicle_registration_document} onChange={(value) => updateField('vehicle_registration_document', value)} icon="upload_file" required />
            </div>
            <button className="st-auth-submit" type="submit" disabled={loading}>
              {loading ? 'Submitting Application...' : 'Submit Delivery Application'}
            </button>
          </form>
          <p className="st-auth-foot">
            Already applied? <Link href="/login/delivery">Rider login</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
