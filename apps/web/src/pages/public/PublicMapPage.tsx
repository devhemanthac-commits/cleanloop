import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams, Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { WASTE_TYPES } from '@cleanloop/shared';
import { apiFetch } from '../../lib/api';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Alert, Button, Card, Input, Select, Skeleton } from '../../components/ui/primitives';
import {
  WasteHeatmap,
  type PublicBinItem,
  type PublicHotspotCell,
} from '../../components/map/WasteHeatmap';

export function PublicMapPage() {
  const [searchParams] = useSearchParams();
  const selectedBinCode = searchParams.get('bin');

  const [query, setQuery] = useState('');
  const [wasteType, setWasteType] = useState('all');
  const [days, setDays] = useState('90');
  const [nearCoords, setNearCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const heatmapQuery = useQuery({
    queryKey: ['public-heatmap', query, wasteType, days, nearCoords],
    queryFn: () => {
      const p = new URLSearchParams({ wasteType, days, q: query });
      if (nearCoords) {
        p.set('lat', String(nearCoords.lat));
        p.set('lng', String(nearCoords.lng));
      }
      return apiFetch<{ privacyNote: string; hotspots: PublicHotspotCell[] }>(
        `/api/heatmap?${p.toString()}`
      );
    },
  });

  const binsQuery = useQuery({
    queryKey: ['public-bins', query, nearCoords],
    queryFn: () => {
      const p = new URLSearchParams({ q: query });
      if (nearCoords) {
        p.set('lat', String(nearCoords.lat));
        p.set('lng', String(nearCoords.lng));
      }
      return apiFetch<{ bins: PublicBinItem[] }>(`/api/bins?${p.toString()}`);
    },
  });

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Geolocation is unavailable on this browser.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setNearCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setGeoMessage('Sorted by nearest verified area & bin (one-time consent only).');
      },
      () => {
        setLocating(false);
        setGeoMessage('Location permission denied. You can still filter by area name.');
      },
      { timeout: 10_000, maximumAge: 0 }
    );
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold sm:text-4xl">Public Waste Heatmap & Bins</h1>
            <p className="max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
              Explore approximate verified cleanup hotspots and confirmed public dustbin locations. Exact reporter pins, personal photos, and student details are never public.
            </p>
          </div>
          <Link to="/get-started">
            <Button>Report a Waste Spot</Button>
          </Link>
        </div>

        <Alert variant="info">
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm">
            <ShieldCheck className="h-4 w-4 text-[var(--brand-leaf)] shrink-0" aria-hidden="true" />
            {heatmapQuery.data?.privacyNote ||
              'Coordinates are snapped to ~400m public grid cells. Unverified or declined reports are excluded.'}
          </span>
        </Alert>

        {selectedBinCode && (
          <Alert variant="success" title={`Viewing QR Bin Reference: ${selectedBinCode}`}>
            Highlighted on the public bin map and list below.
          </Alert>
        )}

        {geoMessage && <Alert variant="info">{geoMessage}</Alert>}

        <Card className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="map-search" className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
              Search Area / Bin Code
            </label>
            <Input
              id="map-search"
              placeholder="e.g. Gokulam, BIN-MYS..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="map-waste-type" className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
              Waste Category
            </label>
            <Select
              id="map-waste-type"
              value={wasteType}
              onChange={(e) => setWasteType(e.target.value)}
            >
              <option value="all">All verified categories</option>
              {WASTE_TYPES.map((w) => (
                <option key={w} value={w}>
                  {w.replace('_', ' ')}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="map-days" className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
              Time Window
            </label>
            <Select id="map-days" value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="365">Last 12 months</option>
            </Select>
          </div>
        </Card>

        {heatmapQuery.isLoading || binsQuery.isLoading ? (
          <Skeleton className="h-[420px] w-full rounded-[24px]" />
        ) : (
          <WasteHeatmap
            hotspots={heatmapQuery.data?.hotspots ?? []}
            bins={binsQuery.data?.bins ?? []}
            selectedBinCode={selectedBinCode}
            onLocateMe={handleLocateMe}
            locating={locating}
          />
        )}
      </div>
    </PublicLayout>
  );
}
