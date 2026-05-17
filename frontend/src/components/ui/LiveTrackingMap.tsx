'use client';

import React, { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Map as MaplibreMap, Marker as MaplibreMarker, GeoJSONSource } from 'maplibre-gl';

interface Coord {
  latitude: number;
  longitude: number;
}

interface LiveTrackingMapProps {
  riderCoords?: Coord | null;
  restaurantCoords?: Coord | null;
  customerCoords?: Coord | null;
  etaMinutes?: number | null;
  restaurantName?: string;
  customerAddress?: string;
  className?: string;
}

const FREE_OSM_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: 'raster' as const,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
  },
  layers: [
    {
      id: 'osm',
      type: 'raster' as const,
      source: 'osm' as const,
    },
  ],
};

export default function LiveTrackingMap({
  riderCoords,
  restaurantCoords,
  customerCoords,
  etaMinutes,
  restaurantName,
  customerAddress,
  className = '',
}: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const riderMarkerRef = useRef<MaplibreMarker | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    let map: MaplibreMap | null = null;
    let mounted = true;

    async function init() {
      const maplibregl = await import('maplibre-gl');
      if (!mounted || !containerRef.current) return;

      map = new maplibregl.Map({
        container: containerRef.current,
        style: FREE_OSM_STYLE,
        center: [78.9629, 20.5937],
        zoom: 4,
      });

      map.addControl(new maplibregl.NavigationControl(), 'bottom-right');
      mapRef.current = map;

      map.on('load', () => {
        if (mounted) setMapLoaded(true);
      });
    }

    void init();

    return () => {
      mounted = false;
      map?.remove();
      mapRef.current = null;
      setMapLoaded(false);
    };
  }, []);

  const [restaurantMarker, setRestaurantMarker] = useState<MaplibreMarker | null>(null);
  const [customerMarker, setCustomerMarker] = useState<MaplibreMarker | null>(null);
  const [routeLine, setRouteLine] = useState<string | null>(null);

  useEffect(() => {
    const rCoords = restaurantCoords;
    const cCoords = customerCoords;
    if (!mapLoaded || !mapRef.current) return;
    const rLng = rCoords?.longitude;
    const rLat = rCoords?.latitude;
    const cLng = cCoords?.longitude;
    const cLat = cCoords?.latitude;
    let marker: MaplibreMarker | null = null;

    async function addMarkers() {
      const maplibregl = await import('maplibre-gl');
      const map = mapRef.current;
      if (!map) return;

      if (rCoords && rLng != null && rLat != null && restaurantMarker === null) {
        const el = document.createElement('div');
        el.innerHTML = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#e4572e" stroke-width="2"><path d="M7 3v8"/><path d="M4.5 3v5.5A2.5 2.5 0 0 0 7 11a2.5 2.5 0 0 0 2.5-2.5V3"/><path d="M7 11v10"/><path d="M17 3c-2 2-3 4.2-3 7v2h4v9"/></svg>`;
        el.style.filter = 'drop-shadow(0 2px 6px rgba(0,0,0,0.3))';
        marker = new maplibregl.Marker({ element: el })
          .setLngLat([rLng, rLat])
          .setPopup(new maplibregl.Popup({ offset: 25 }).setText(restaurantName || 'Restaurant'))
          .addTo(map);
        setRestaurantMarker(marker);
      }

      if (cCoords && cLng != null && cLat != null && customerMarker === null) {
        const el = document.createElement('div');
        el.innerHTML = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#2f9d62" stroke-width="2"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10.5V20h14v-9.5"/><path d="M9.5 20v-6h5v6"/></svg>`;
        el.style.filter = 'drop-shadow(0 2px 6px rgba(0,0,0,0.3))';
        marker = new maplibregl.Marker({ element: el })
          .setLngLat([cLng, cLat])
          .setPopup(new maplibregl.Popup({ offset: 25 }).setText(customerAddress || 'Delivery'))
          .addTo(map);
        setCustomerMarker(marker);
      }
    }

    void addMarkers();

    return () => {
      if (marker) marker.remove();
    };
  }, [mapLoaded, restaurantCoords, customerCoords, restaurantName, customerAddress]);

  useEffect(() => {
    const coords = riderCoords;
    if (!mapLoaded || !mapRef.current || !coords) return;
    const lng = coords.longitude;
    const lat = coords.latitude;

    async function updateRider() {
      const maplibregl = await import('maplibre-gl');
      const map = mapRef.current;
      if (!map) return;

      const lngLat: [number, number] = [lng, lat];

      if (riderMarkerRef.current) {
        riderMarkerRef.current.setLngLat(lngLat);
      } else {
        const el = document.createElement('div');
        el.innerHTML = `<svg width="36" height="36" viewBox="0 0 24 24" fill="#ff6f21" stroke="white" stroke-width="1.5"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M8.5 17h4l2-5h-3l-2 5"/><path d="M13 12h3l2 5"/></svg>`;
        el.style.filter = 'drop-shadow(0 2px 8px rgba(255,111,33,0.6))';
        riderMarkerRef.current = new maplibregl.Marker({ element: el })
          .setLngLat(lngLat)
          .setPopup(new maplibregl.Popup({ offset: 25 }).setHTML(`<strong>Rider</strong>${etaMinutes ? `<br>ETA: ${etaMinutes} min` : ''}`))
          .addTo(map);
      }
    }

    void updateRider();
  }, [riderCoords, mapLoaded, etaMinutes]);

  useEffect(() => {
    const rCoord = riderCoords;
    const restCoord = restaurantCoords;
    const custCoord = customerCoords;
    if (!mapLoaded || !mapRef.current || !rCoord || !restCoord) return;

    const points = [restCoord, rCoord, custCoord].filter(Boolean) as Coord[];
    if (points.length < 2) return;

    const coords = points.map((p) => [p.longitude, p.latitude]);
    const map = mapRef.current;

    const source = map.getSource('route') as GeoJSONSource | undefined;
    if (source) {
      source.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} });
      return;
    }

    map.addSource('route', {
      type: 'geojson',
      data: { type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} },
    });
    map.addLayer({
      id: 'route',
      type: 'line',
      source: 'route',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#ff6f21', 'line-width': 3, 'line-opacity': 0.7 },
    });
    setRouteLine('route');
  }, [riderCoords, restaurantCoords, customerCoords, mapLoaded]);

  useEffect(() => {
    if (!mapRef.current || !riderCoords) return;
    mapRef.current.flyTo({ center: [riderCoords.longitude, riderCoords.latitude], zoom: 14, duration: 1000 });
  }, [riderCoords]);

  return (
    <div className={`relative rounded-2xl overflow-hidden ${className}`} style={{ minHeight: 300 }}>
      <div ref={containerRef} className="w-full h-full absolute inset-0" style={{ minHeight: 300 }} />
      {etaMinutes != null && (
        <div className="absolute top-3 left-3 z-10 bg-black/70 text-white px-3 py-1.5 rounded-lg text-sm font-semibold backdrop-blur-sm">
          ETA {etaMinutes} min
        </div>
      )}
    </div>
  );
}
