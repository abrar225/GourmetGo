'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Symbol from './Symbol';
import { useSearchStore } from '../../store/useSearchStore';

interface SearchInputProps {
  onSearch?: (query: string) => void;
  placeholder?: string;
  showFilterButton?: boolean;
  onFilterClick?: () => void;
}

export default function SearchInput({ 
  onSearch, 
  placeholder = 'Search restaurants, cuisines...',
  showFilterButton = true,
  onFilterClick
}: SearchInputProps) {
  const { query, setQuery, isSearching, setIsSearching, addRecentSearch, clearSearch } = useSearchStore();
  const [localQuery, setLocalQuery] = useState(query);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localQuery !== query) {
        setQuery(localQuery);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [localQuery, query, setQuery]);

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    e?.preventDefault();
    setIsSearching(true);
    if (localQuery.trim()) {
      addRecentSearch(localQuery.trim());
    }
    onSearch?.(localQuery);
  }, [localQuery, addRecentSearch, setIsSearching, onSearch]);

  const handleClear = useCallback(() => {
    setLocalQuery('');
    clearSearch();
    onSearch?.('');
  }, [clearSearch, onSearch]);

  return (
    <div className="st-search">
      <Symbol name="search" />
      <form onSubmit={handleSubmit} style={{ flex: 1, display: 'flex' }}>
        <input
          type="search"
          value={localQuery}
          onChange={(e) => setLocalQuery(e.target.value)}
          placeholder="Search Feature Coming Soon..."
          disabled
          style={{
            flex: 1,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontSize: 15,
            color: 'var(--st-on-variant)',
            cursor: 'not-allowed',
            opacity: 0.7
          }}
        />
      </form>
      {localQuery && (
        <button
          type="button"
          onClick={handleClear}
          style={{
            background: 'none',
            border: 'none',
            padding: 4,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <Symbol name="close" size={18} />
        </button>
      )}
      {isSearching && <div className="st-spinner" style={{ width: 18, height: 18 }} />}
      {/* {showFilterButton && (
        <span className="st-search-action" onClick={onFilterClick} style={{ cursor: 'pointer' }}>
          <Symbol name="tune" />
        </span>
      )} */}
    </div>
  );
}