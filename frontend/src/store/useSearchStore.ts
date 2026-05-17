import { create } from 'zustand';

interface SearchState {
  query: string;
  isSearching: boolean;
  recentSearches: string[];
  setQuery: (query: string) => void;
  setIsSearching: (isSearching: boolean) => void;
  addRecentSearch: (search: string) => void;
  clearRecentSearches: () => void;
  clearSearch: () => void;
}

export const useSearchStore = create<SearchState>((set, get) => ({
  query: '',
  isSearching: false,
  recentSearches: [],

  setQuery: (query) => set({ query }),
  
  setIsSearching: (isSearching) => set({ isSearching }),

  addRecentSearch: (search) => {
    if (!search.trim()) return;
    const current = get().recentSearches;
    const filtered = current.filter((s) => s.toLowerCase() !== search.toLowerCase());
    set({ recentSearches: [search, ...filtered].slice(0, 10) });
  },

  clearRecentSearches: () => set({ recentSearches: [] }),

  clearSearch: () => set({ query: '', isSearching: false }),
}));