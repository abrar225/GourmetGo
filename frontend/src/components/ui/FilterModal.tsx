'use client';

import React from 'react';
import Symbol from './Symbol';
import { useFilterStore, SortOption, FoodPreference } from '../../store/useFilterStore';

interface FilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: { id?: number; name: string; slug?: string }[];
}

export default function FilterModal({ isOpen, onClose, categories }: FilterModalProps) {
  const {
    foodPreference,
    sortBy,
    cuisineTags,
    minRating,
    openNow,
    setFoodPreference,
    setSortBy,
    toggleCuisineTag,
    setMinRating,
    setOpenNow,
    resetFilters,
  } = useFilterStore();

  if (!isOpen) return null;

  const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'distance', label: 'Nearest' },
    { value: 'rating', label: 'Top Rated' },
    { value: 'price_low', label: 'Price: Low to High' },
    { value: 'price_high', label: 'Price: High to Low' },
  ];

  const foodOptions: { value: FoodPreference; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'veg', label: 'Vegetarian' },
    { value: 'non_veg', label: 'Non-Vegetarian' },
  ];

  const ratingOptions = [4.5, 4.0, 3.5, 3.0];

  return (
    <div 
      className="st-modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'flex-end',
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div 
        className="st-modal"
        style={{
          background: 'var(--st-surface)',
          borderRadius: '24px 24px 0 0',
          padding: 24,
          maxHeight: '85vh',
          overflow: 'auto',
          animation: 'slideUp 0.3s ease',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Filters</h2>
          <button 
            onClick={onClose}
            style={{ background: 'none', border: 'none', padding: 8, cursor: 'pointer' }}
          >
            <Symbol name="close" />
          </button>
        </div>

        <div className="st-filter-section" style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: 'var(--st-on-surface-variant)' }}>
            Food Type
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {foodOptions.map((option) => (
              <button
                key={option.value}
                onClick={() => setFoodPreference(option.value)}
                style={{
                  padding: '10px 20px',
                  borderRadius: 20,
                  border: foodPreference === option.value ? '2px solid var(--st-primary)' : '1px solid var(--st-outline-variant)',
                  background: foodPreference === option.value ? 'var(--st-primary-container)' : 'var(--st-surface)',
                  color: 'var(--st-on-surface)',
                  cursor: 'pointer',
                  fontSize: 14,
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="st-filter-section" style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: 'var(--st-on-surface-variant)' }}>
            Sort By
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {sortOptions.map((option) => (
              <button
                key={option.value}
                onClick={() => setSortBy(option.value)}
                style={{
                  padding: '10px 20px',
                  borderRadius: 20,
                  border: sortBy === option.value ? '2px solid var(--st-primary)' : '1px solid var(--st-outline-variant)',
                  background: sortBy === option.value ? 'var(--st-primary-container)' : 'var(--st-surface)',
                  color: 'var(--st-on-surface)',
                  cursor: 'pointer',
                  fontSize: 14,
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="st-filter-section" style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: 'var(--st-on-surface-variant)' }}>
            Cuisine
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {categories.map((cat) => (
              <button
                key={cat.id || cat.slug || cat.name}
                onClick={() => toggleCuisineTag(cat.name)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 16,
                  border: cuisineTags.includes(cat.name) ? '2px solid var(--st-primary)' : '1px solid var(--st-outline-variant)',
                  background: cuisineTags.includes(cat.name) ? 'var(--st-primary-container)' : 'var(--st-surface)',
                  color: 'var(--st-on-surface)',
                  cursor: 'pointer',
                  fontSize: 13,
                }}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div className="st-filter-section" style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: 'var(--st-on-surface-variant)' }}>
            Rating
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {ratingOptions.map((rating) => (
              <button
                key={rating}
                onClick={() => setMinRating(minRating === rating ? 0 : rating)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 16,
                  border: minRating === rating ? '2px solid var(--st-primary)' : '1px solid var(--st-outline-variant)',
                  background: minRating === rating ? 'var(--st-primary-container)' : 'var(--st-surface)',
                  color: 'var(--st-on-surface)',
                  cursor: 'pointer',
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Symbol name="star" size={14} /> {rating}+
              </button>
            ))}
          </div>
        </div>

        <div className="st-filter-section" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'var(--st-on-surface-variant)' }}>
              Open Now
            </h3>
            <button
              onClick={() => setOpenNow(!openNow)}
              style={{
                width: 48,
                height: 28,
                borderRadius: 14,
                border: 'none',
                background: openNow ? 'var(--st-primary)' : 'var(--st-outline-variant)',
                cursor: 'pointer',
                position: 'relative',
                transition: 'background 0.2s',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: 2,
                  left: openNow ? 22 : 2,
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: 'white',
                  transition: 'left 0.2s',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                }}
              />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
          <button
            onClick={resetFilters}
            style={{
              flex: 1,
              padding: '14px 24px',
              borderRadius: 24,
              border: '1px solid var(--st-outline)',
              background: 'var(--st-surface)',
              color: 'var(--st-on-surface)',
              cursor: 'pointer',
              fontSize: 15,
              fontWeight: 500,
            }}
          >
            Reset
          </button>
          <button
            onClick={onClose}
            style={{
              flex: 1,
              padding: '14px 24px',
              borderRadius: 24,
              border: 'none',
              background: 'var(--st-primary)',
              color: 'var(--st-on-primary)',
              cursor: 'pointer',
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
}