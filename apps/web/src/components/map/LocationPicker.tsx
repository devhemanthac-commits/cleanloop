import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { Alert, Button, Input } from '../ui/primitives';

const GOOGLE_MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
const GOOGLE_MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID';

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

function GoogleLocationPickerMap({
  value,
  onPick,
  onAuthFailure,
}: {
  value: PickedLocation;
  onPick: (lat: number, lng: number) => void;
  onAuthFailure: () => void;
}) {
  const status = useApiLoadingStatus();
  const map = useMap();

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
      onAuthFailure();
    }
  }, [status, onAuthFailure]);

  useEffect(() => {
    if (map) {
      map.panTo({ lat: value.lat, lng: value.lng });
    }
  }, [map, value.lat, value.lng]);

  return (
    <GoogleMap
      mapId={GOOGLE_MAPS_MAP_ID}
      defaultCenter={{ lat: value.lat, lng: value.lng }}
      defaultZoom={14}
      gestureHandling="greedy"
      internalUsageAttributionIds={['gmp_git_agentskills_v1']}
      onClick={(ev) => {
        const ll = ev.detail.latLng;
        if (ll) onPick(Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)));
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <AdvancedMarker
        position={{ lat: value.lat, lng: value.lng }}
        draggable
        onDragEnd={(ev) => {
          const ll = ev.latLng;
          if (ll) onPick(Number(ll.lat().toFixed(6)), Number(ll.lng().toFixed(6)));
        }}
        title="Selected waste spot pin (drag or tap map)"
      >
        <Pin background="#D68A49" borderColor="#143C2B" glyphColor="#FFFFFF" />
      </AdvancedMarker>
    </GoogleMap>
  );
}

export function LocationPicker({
  value,
  onChange,
}: {
  value: PickedLocation;
  onChange: (next: PickedLocation) => void;
}) {
  const { language } = useApp();
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);

  const useGoogleMaps =
    Boolean(GOOGLE_MAPS_KEY && !GOOGLE_MAPS_KEY.includes('your-')) && !googleFailed;

  useEffect(() => {
    if (useGoogleMaps || !mapElRef.current || mapRef.current) return;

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
  }, [useGoogleMaps]);

  useEffect(() => {
    if (!useGoogleMaps && markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([value.lat, value.lng]);
      mapRef.current.panTo([value.lat, value.lng]);
    }
  }, [useGoogleMaps, value.lat, value.lng]);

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
        {useGoogleMaps ? (
          <div className="h-[240px] w-full bg-[var(--bg-sage-muted)]">
            <APIProvider apiKey={GOOGLE_MAPS_KEY} language={language} region="IN" libraries={['marker']}>
              <GoogleLocationPickerMap
                value={value}
                onPick={(lat, lng) => {
                  onChange({ lat, lng, gpsAccuracyM: null, source: 'manual' });
                  setGpsStatus('Pin placed manually on Google Map.');
                }}
                onAuthFailure={() => setGoogleFailed(true)}
              />
            </APIProvider>
          </div>
        ) : (
          <div
            ref={mapElRef}
            className="h-[240px] w-full bg-[var(--bg-sage-muted)]"
            aria-label="Tap map to select waste location pin"
          />
        )}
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
