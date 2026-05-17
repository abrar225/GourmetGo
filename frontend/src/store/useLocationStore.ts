import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface LocationCoords {
  latitude: number;
  longitude: number;
}

interface LocationState {
  coords: LocationCoords | null;
  address: string;
  city: string;
  isLoading: boolean;
  error: string | null;
  permissionGranted: boolean;
  setLocation: (coords: LocationCoords, address?: string, city?: string) => void;
  setAddress: (address: string, city?: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setPermissionGranted: (granted: boolean) => void;
  clearLocation: () => void;
  requestLocation: () => Promise<void>;
}

export const useLocationStore = create<LocationState>()(
  persist(
    (set) => ({
      coords: null,
      address: '',
      city: '',
      isLoading: false,
      error: null,
      permissionGranted: false,

      setLocation: (coords, address = '', city = '') => {
        set({ coords, address, city, error: null });
      },

      setAddress: (address, city = '') => {
        set({ address, city });
      },

      setLoading: (isLoading) => set({ isLoading }),
      setError: (error) => set({ error, isLoading: false }),
      setPermissionGranted: (permissionGranted) => set({ permissionGranted }),

      clearLocation: () => {
        set({ coords: null, address: '', city: '', error: null });
      },

      requestLocation: async () => {
        if (typeof window === 'undefined' || !navigator.geolocation) {
          set({ error: 'Geolocation is not supported by your browser' });
          return;
        }

        set({ isLoading: true, error: null });

        return new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            async (position) => {
              const coords = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
              };
              
              set({ coords, permissionGranted: true });
              
              let address = 'Current Location';
              let city = '';
              
              try {
                // Try reverse geocoding via our backend first (TomTom)
                const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api').replace(/\/api\/?$/, '');
                const response = await fetch(
                  `${apiBase}/api/auth/addresses/reverse-geocode/?lat=${coords.latitude}&lng=${coords.longitude}`
                );
                
                if (response.ok) {
                  const data = await response.json();
                  address = data.formatted_address || data.line_1 || address;
                  city = data.city || '';
                } else {
                  // Fallback to OSM if backend fails
                  const osmResponse = await fetch(
                    `https://nominatim.openstreetmap.org/reverse?lat=${coords.latitude}&lon=${coords.longitude}&format=json`
                  );
                  const osmData = await osmResponse.json();
                  if (osmData.address) {
                    address = osmData.address.road || osmData.address.neighbourhood || osmData.address.suburb || address;
                    city = osmData.address.city || osmData.address.town || osmData.address.county || '';
                  }
                }
              } catch {
                // Reverse geocoding failed silently — use default label
              }

              set({
                address,
                city,
                isLoading: false,
                error: null,
              });
              resolve();
            },
            (err) => {
              let errorMessage = 'Unable to get your location';
              let permissionDenied = false;
              switch (err.code) {
                case err.PERMISSION_DENIED:
                  errorMessage = 'Location permission denied. Please enable it in settings.';
                  permissionDenied = true;
                  break;
                case err.POSITION_UNAVAILABLE:
                  errorMessage = 'Location information unavailable';
                  break;
                case err.TIMEOUT:
                  errorMessage = 'Location request timed out';
                  break;
              }
              set({ 
                error: errorMessage, 
                isLoading: false, 
                permissionGranted: !permissionDenied 
              });
              resolve();
            },
            {
              enableHighAccuracy: true,
              timeout: 8000,
              maximumAge: 300000,
            }
          );
        });
      },
    }),
    {
      name: 'gourmego-location',
      partialize: (state) => ({
        coords: state.coords,
        address: state.address,
        city: state.city,
        permissionGranted: state.permissionGranted,
      }),
    }
  )
);