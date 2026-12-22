import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed, MapPin } from 'lucide-react';
import { Alert, Button, Input } from '../ui/primitives';

const TILE_URL =
  (import.meta.env.VITE_MAP_TILE_URL as string | undefined) ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR =
  (import.meta.env.VITE_MAP_ATTRIBUTION as string | undefined) ||
  '&copy; OpenStreetMap contributors';

export interface PickedLocation {
  lat: number;
  lng: number;
  gpsAccuracyM: number | null;
  source: 'gps' | 'manual';
}

export function LocationPicker({
  value,
  onChange,
}: {
  value: PickedLocation;
  onChange: (next: PickedLocation) => void;
}) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [value.lat, value.lng],
      zoom: 14,
    });

    L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);

    const marker = L.circleMarker([value.lat, value.lng], {
      radius: 10,
      color: '#143C2B',
      fillColor: '#D68A49',
      fillOpacity: 0.9,
      weight: 3,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      onChange({
        lat: nextLat,
        lng: nextLng,
        gpsAccuracyM: null,
        source: 'manual',
      });
      setGpsStatus('Pin placed manually on map.');
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([value.lat, value.lng]);
      mapRef.current.panTo([value.lat, value.lng]);
    }
  }, [value.lat, value.lng]);

  const requestOneTimeGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is unavailable on this browser. Please tap the map to place the pin manually.');
      return;
    }
    setGpsLoading(true);
    setGpsStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy);
        onChange({
          lat,
          lng,
          gpsAccuracyM: acc,
          source: 'gps',
        });
        setGpsStatus(`One-time GPS captured (accuracy ~${acc} m). No background tracking is active.`);
      },
      () => {
        setGpsLoading(false);
        setGpsStatus('Location permission declined or timed out. Tap anywhere on the map or enter coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="secondary" onClick={requestOneTimeGps} loading={gpsLoading}>
          <LocateFixed className="h-4 w-4" aria-hidden="true" />
          Use My GPS (One-time)
        </Button>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
          <MapPin className="h-4 w-4 text-[var(--accent-terracotta)]" aria-hidden="true" />
          {value.source === 'gps' && value.gpsAccuracyM !== null
            ? `GPS (~${value.gpsAccuracyM}m)`
            : 'Manual map pin'}
        </span>
      </div>

      {gpsStatus && <Alert variant="info">{gpsStatus}</Alert>}

      <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
        <div
          ref={mapElRef}
          className="h-[240px] w-full bg-[var(--bg-sage-muted)]"
          aria-label="Tap map to select waste location pin"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="manual-lat" className="block text-xs font-semibold text-[var(--text-muted)]">
            Latitude
          </label>
          <Input
            id="manual-lat"
            type="number"
            step="0.000001"
            value={value.lat}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed) && parsed >= -90 && parsed <= 90) {
                onChange({ lat: parsed, lng: value.lng, gpsAccuracyM: null, source: 'manual' });
              }
            }}
          />
        </div>
        <div>
          <label htmlFor="manual-lng" className="block text-xs font-semibold text-[var(--text-muted)]">
            Longitude
          </label>
          <Input
            id="manual-lng"
            type="number"
            step="0.000001"
            value={value.lng}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed) && parsed >= -180 && parsed <= 180) {
                onChange({ lat: value.lat, lng: parsed, gpsAccuracyM: null, source: 'manual' });
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
