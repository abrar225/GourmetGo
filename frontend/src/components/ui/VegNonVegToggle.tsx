'use client';

import React from 'react';
import { useFilterStore, FoodPreference } from '../../store/useFilterStore';

export default function VegNonVegToggle() {
  const { foodPreference, setFoodPreference } = useFilterStore();

  const options: { value: FoodPreference; label: string; icon: string; color: string }[] = [
    { value: 'all', label: 'All', icon: '◉', color: 'var(--st-primary)' },
    { value: 'veg', label: 'Veg', icon: '◉', color: '#22c55e' },
    { value: 'non_veg', label: 'Non-Veg', icon: '◉', color: '#ef4444' },
  ];

  return (
    <div 
      className="st-food-toggle"
      style={{
        display: 'flex',
        gap: 4,
        padding: 4,
        background: 'var(--st-surface-container-high)',
        borderRadius: 20,
        border: '1px solid var(--st-outline-variant)',
      }}
    >
      {options.map((option) => (
        <button
          key={option.value}
          onClick={() => setFoodPreference(option.value)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            border: 'none',
            borderRadius: 16,
            background: foodPreference === option.value ? 'var(--st-surface)' : 'transparent',
            color: foodPreference === option.value ? 'var(--st-on-surface)' : 'var(--st-on-surface-variant)',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: foodPreference === option.value ? 600 : 400,
            transition: 'all 0.2s ease',
            boxShadow: foodPreference === option.value ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
          }}
        >
          <span 
            style={{ 
              width: 10, 
              height: 10, 
              borderRadius: '50%', 
              background: option.color,
              border: '2px solid var(--st-outline)',
              flexShrink: 0,
            }} 
          />
          {option.label}
        </button>
      ))}
    </div>
  );
}