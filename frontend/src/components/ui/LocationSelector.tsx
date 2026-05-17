'use client';

import React from 'react';
import Symbol from './Symbol';
import { useLocationStore } from '../../store/useLocationStore';

interface LocationSelectorProps {
  variant?: 'header' | 'inline';
  onLocationChange?: () => void;
}

export default function LocationSelector({ variant = 'header', onLocationChange }: LocationSelectorProps) {
  const { 
    coords, 
    address, 
    city, 
    isLoading, 
    error, 
    requestLocation,
    setAddress,
    setLocation
  } = useLocationStore();

  const handleRequestLocation = async () => {
    await requestLocation();
    if (coords && onLocationChange) {
      onLocationChange();
    }
  };

  const handleManualAddress = () => {
    const manualAddress = prompt('Enter your delivery address:');
    if (manualAddress && manualAddress.trim()) {
      setAddress(manualAddress.trim());
      setLocation({ latitude: 0, longitude: 0 }, manualAddress);
      if (onLocationChange) {
        onLocationChange();
      }
    }
  };

  if (variant === 'inline') {
    return (
      <div className="st-location-selector" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Symbol name="location_on" style={{ color: 'var(--st-primary)' }} />
          {isLoading ? (
            <span style={{ color: 'var(--st-on-variant)' }}>Detecting location...</span>
          ) : error ? (
            <button 
              onClick={handleRequestLocation}
              style={{ 
                background: 'none', 
                border: 'none', 
                color: 'var(--st-primary)', 
                cursor: 'pointer',
                padding: 0,
                font: 'inherit'
              }}
            >
              {error} - Tap to retry
            </button>
          ) : address ? (
            <span>
              {address}{city ? `, ${city}` : ''}
            </span>
          ) : (
            <button 
              onClick={handleRequestLocation}
              style={{ 
                background: 'none', 
                border: 'none', 
                color: 'var(--st-primary)', 
                cursor: 'pointer',
                padding: 0,
                font: 'inherit'
              }}
            >
              Set delivery location
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div 
      className="st-location-selector" 
      style={{ 
        display: 'flex', 
        gap: 8, 
        alignItems: 'center', 
        minWidth: 0,
        cursor: 'pointer'
      }}
      onClick={handleManualAddress}
    >
      <Symbol name="location_on" style={{ color: 'var(--st-primary)', flexShrink: 0 }} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="st-label" style={{ fontSize: 11 }}>Delivering to</div>
        <div style={{ 
          overflow: 'hidden', 
          textOverflow: 'ellipsis', 
          whiteSpace: 'nowrap',
          fontSize: 14,
          fontWeight: 500
        }}>
          {isLoading ? (
            <span style={{ color: 'var(--st-on-variant)', fontSize: 13 }}>Detecting...</span>
          ) : error ? (
            <span style={{ color: 'var(--st-error)' }}>Tap to set location</span>
          ) : address ? (
            <>{address}{city ? `, ${city}` : ''}</>
          ) : (
            <span style={{ color: 'var(--st-primary)' }}>Set Location</span>
          )}
        </div>
      </div>
      {isLoading && (
        <div className="st-spinner" style={{ width: 16, height: 16 }} />
      )}
    </div>
  );
}