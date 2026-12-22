import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { WASTE_TYPES } from '@cleanloop/shared';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import {
  WasteHeatmap,
  type PublicBinItem,
  type PublicHotspotCell,
} from '../../components/map/WasteHeatmap';
import { Alert, Card, Input, Select, Skeleton } from '../../components/ui/primitives';

export function WorkspaceMapPage() {
  const [query, setQuery] = useState('');
  const [wasteType, setWasteType] = useState('all');
  const [days, setDays] = useState('90');
  const [nearCoords, setNearCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const heatmapQuery = useQuery({
    queryKey: ['ws-heatmap', query, wasteType, days, nearCoords],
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
    queryKey: ['ws-bins', query, nearCoords],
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
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setNearCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
      },
      () => setLocating(false),
      { timeout: 10_000 }
    );
  };

  return (
    <RoleAwareWorkspace title="Waste Heatmap & Bins">
      <div className="space-y-5">
        <Alert variant="info">
          {heatmapQuery.data?.privacyNote ||
            'Public heatmap displays approximate ~400m cells for verified reports and confirmed bins only.'}
        </Alert>

        <Card className="grid gap-4 sm:grid-cols-3">
          <Input
            aria-label="Search locality or bin code"
            placeholder="Search area or bin..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Select
            aria-label="Filter waste category"
            value={wasteType}
            onChange={(e) => setWasteType(e.target.value)}
          >
            <option value="all">All waste types</option>
            {WASTE_TYPES.map((w) => (
              <option key={w} value={w}>
                {w.replace('_', ' ')}
              </option>
            ))}
          </Select>
          <Select aria-label="Time range" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last 12 months</option>
          </Select>
        </Card>

        {heatmapQuery.isLoading || binsQuery.isLoading ? (
          <Skeleton className="h-[400px] w-full rounded-[24px]" />
        ) : (
          <WasteHeatmap
            hotspots={heatmapQuery.data?.hotspots ?? []}
            bins={binsQuery.data?.bins ?? []}
            onLocateMe={handleLocateMe}
            locating={locating}
          />
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
