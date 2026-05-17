import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type FoodPreference = 'all' | 'veg' | 'non_veg';

export type SortOption = 'distance' | 'rating' | 'price_low' | 'price_high';

interface FilterState {
  foodPreference: FoodPreference;
  sortBy: SortOption;
  cuisineTags: string[];
  priceRange: [number, number] | null;
  minRating: number;
  openNow: boolean;
  
  setFoodPreference: (pref: FoodPreference) => void;
  setSortBy: (sort: SortOption) => void;
  setCuisineTags: (tags: string[]) => void;
  toggleCuisineTag: (tag: string) => void;
  setPriceRange: (range: [number, number] | null) => void;
  setMinRating: (rating: number) => void;
  setOpenNow: (open: boolean) => void;
  resetFilters: () => void;
  getQueryParams: () => Record<string, string | number | string[]>;
}

const initialState = {
  foodPreference: 'all' as FoodPreference,
  sortBy: 'distance' as SortOption,
  cuisineTags: [] as string[],
  priceRange: null as [number, number] | null,
  minRating: 0,
  openNow: false,
};

export const useFilterStore = create<FilterState>()(
  persist(
    (set, get) => ({
      ...initialState,

      setFoodPreference: (foodPreference) => set({ foodPreference }),
      setSortBy: (sortBy) => set({ sortBy }),
      setCuisineTags: (cuisineTags) => set({ cuisineTags }),
      
      toggleCuisineTag: (tag) => {
        const current = get().cuisineTags;
        if (current.includes(tag)) {
          set({ cuisineTags: current.filter((t) => t !== tag) });
        } else {
          set({ cuisineTags: [...current, tag] });
        }
      },

      setPriceRange: (priceRange) => set({ priceRange }),
      setMinRating: (minRating) => set({ minRating }),
      setOpenNow: (openNow) => set({ openNow }),

      resetFilters: () => set(initialState),

      getQueryParams: () => {
        const state = get();
        const params: Record<string, string | number | string[]> = {};

        if (state.foodPreference !== 'all') {
          params.food_preference = state.foodPreference;
        }

        if (state.sortBy !== 'distance') {
          params.sort_by = state.sortBy;
        }

        if (state.cuisineTags.length > 0) {
          params.cuisine_tags = state.cuisineTags;
        }

        if (state.priceRange) {
          params.min_price = state.priceRange[0];
          params.max_price = state.priceRange[1];
        }

        if (state.minRating > 0) {
          params.min_rating = state.minRating;
        }

        if (state.openNow) {
          params.open_now = 'true';
        }

        return params;
      },
    }),
    {
      name: 'gourmego-filters',
      partialize: (state) => ({
        foodPreference: state.foodPreference,
        sortBy: state.sortBy,
      }),
    }
  )
);