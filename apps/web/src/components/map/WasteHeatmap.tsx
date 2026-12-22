import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { Button, Card, EmptyState, StatusBadge } from '../ui/primitives';

export interface PublicHotspotCell {
  cellId: string;
  lat: number;
  lng: number;
  areaLabel: string;
  totalReports: number;
  activeHotspots: number;
  resolvedCount: number;
  reopenedCount: number;
  primaryWasteType: string;
  isRecurring: boolean;
  distanceKm: number | null;
}

export interface PublicBinItem {
  id: string;
  binCode: string;
  name: string;
  binType: string;
  capacityLiters: number;
  lat: number;
  lng: number;
  areaLabel: string;
  maintenanceParty: string;
  status: string;
  lastInspectedAt: string | null;
  collegeName: string;
  distanceKm: number | null;
}

const GOOGLE_MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
const GOOGLE_MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID';

const TILE_URL =
  (import.meta.env.VITE_MAP_TILE_URL as string | undefined) ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR =
  (import.meta.env.VITE_MAP_ATTRIBUTION as string | undefined) ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function HotspotCirclesOverlay({
  hotspots,
  onSelectHotspot,
}: {
  hotspots: PublicHotspotCell[];
  onSelectHotspot: (h: PublicHotspotCell) => void;
}) {
  const map = useMap();
  const circlesRef = useRef<google.maps.Circle[]>([]);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.Circle) return;
    for (const c of circlesRef.current) c.setMap(null);
    circlesRef.current = [];

    for (const h of hotspots) {
      const isActive = h.activeHotspots > 0;
      const circle = new google.maps.Circle({
        map,
        center: { lat: h.lat, lng: h.lng },
        radius: 260 + Math.min(h.totalReports, 8) * 35,
        strokeColor: isActive ? '#D68A49' : '#28794C',
        strokeOpacity: 0.85,
        strokeWeight: h.isRecurring ? 3 : 2,
        fillColor: isActive ? '#D68A49' : '#28794C',
        fillOpacity: isActive ? 0.3 : 0.2,
      });
      circle.addListener('click', () => onSelectHotspot(h));
      circlesRef.current.push(circle);
    }

    return () => {
      for (const c of circlesRef.current) c.setMap(null);
      circlesRef.current = [];
    };
  }, [map, hotspots]);

  return null;
}

function GoogleHeatmapCanvas({
  hotspots,
  bins,
  selectedBinCode,
  focusCoords,
  onAuthFailure,
}: {
  hotspots: PublicHotspotCell[];
  bins: PublicBinItem[];
  selectedBinCode?: string | null;
  focusCoords: { lat: number; lng: number } | null;
  onAuthFailure: () => void;
}) {
  const status = useApiLoadingStatus();
  const map = useMap();
  const [activeBin, setActiveBin] = useState<PublicBinItem | null>(null);
  const [activeHotspot, setActiveHotspot] = useState<PublicHotspotCell | null>(null);

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
      onAuthFailure();
    }
  }, [status, onAuthFailure]);

  useEffect(() => {
    if (!map || !focusCoords) return;
    map.panTo(focusCoords);
    map.setZoom(15);
  }, [map, focusCoords]);

  useEffect(() => {
    if (!selectedBinCode) return;
    const match = bins.find((b) => b.binCode === selectedBinCode);
    if (match) {
      setActiveBin(match);
      if (map) {
        map.panTo({ lat: match.lat, lng: match.lng });
        map.setZoom(15);
      }
    }
  }, [selectedBinCode, bins, map]);

  const initialCenter = focusCoords
    ? focusCoords
    : bins[0]
      ? { lat: bins[0].lat, lng: bins[0].lng }
      : hotspots[0]
        ? { lat: hotspots[0].lat, lng: hotspots[0].lng }
        : { lat: 12.33, lng: 76.62 };

  return (
    <GoogleMap
      mapId={GOOGLE_MAPS_MAP_ID}
      defaultCenter={initialCenter}
      defaultZoom={12}
      gestureHandling="greedy"
      internalUsageAttributionIds={['gmp_git_agentskills_v1']}
      style={{ width: '100%', height: '100%' }}
    >
      <HotspotCirclesOverlay hotspots={hotspots} onSelectHotspot={setActiveHotspot} />

      {bins.map((b) => (
        <AdvancedMarker
          key={b.id}
          position={{ lat: b.lat, lng: b.lng }}
          title={`${b.name} (${b.binCode})`}
          onClick={() => setActiveBin(b)}
        >
          <Pin
            background={b.status === 'needs_maintenance' ? '#D68A49' : '#28794C'}
            borderColor="#143C2B"
            glyphColor="#FFFFFF"
            scale={selectedBinCode === b.binCode ? 1.25 : 1}
          />
        </AdvancedMarker>
      ))}

      {activeBin && (
        <InfoWindow
          position={{ lat: activeBin.lat, lng: activeBin.lng }}
          onCloseClick={() => setActiveBin(null)}
        >
          <div className="min-w-[180px] text-xs text-[#193329]">
            <p className="font-bold">
              {activeBin.name} ({activeBin.binCode})
            </p>
            <p>
              {activeBin.binType.replace(/_/g, ' ')} · {activeBin.capacityLiters}L
            </p>
            <p>Maintained by: {activeBin.maintenanceParty}</p>
          </div>
        </InfoWindow>
      )}

      {activeHotspot && (
        <InfoWindow
          position={{ lat: activeHotspot.lat, lng: activeHotspot.lng }}
          onCloseClick={() => setActiveHotspot(null)}
        >
          <div className="min-w-[180px] text-xs text-[#193329]">
            <p className="font-bold">{activeHotspot.areaLabel} (~400m area)</p>
            <p>
              Active: {activeHotspot.activeHotspots} · Resolved: {activeHotspot.resolvedCount}
            </p>
            <p>Category: {activeHotspot.primaryWasteType.replace('_', ' ')}</p>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}

export function WasteHeatmap({
  hotspots,
  bins,
  selectedBinCode,
  onLocateMe,
  locating,
}: {
  hotspots: PublicHotspotCell[];
  bins: PublicBinItem[];
  selectedBinCode?: string | null;
  onLocateMe?: () => void;
  locating?: boolean;
}) {
  const { language } = useApp();
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [viewMode, setViewMode] = useState<'split' | 'list'>('split');
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [googleFailed, setGoogleFailed] = useState(false);

  const useGoogleMaps =
    Boolean(GOOGLE_MAPS_KEY && !GOOGLE_MAPS_KEY.includes('your-')) && !googleFailed;

  useEffect(() => {
    if (useGoogleMaps || viewMode === 'list' || !mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [12.33, 76.62],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTR,
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [useGoogleMaps, viewMode]);

  useEffect(() => {
    if (useGoogleMaps) return;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: L.LatLngExpression[] = [];

    for (const h of hotspots) {
      bounds.push([h.lat, h.lng]);
      const isActive = h.activeHotspots > 0;
      const circle = L.circle([h.lat, h.lng], {
        radius: 260 + Math.min(h.totalReports, 8) * 35,
        color: isActive ? '#D68A49' : '#28794C',
        fillColor: isActive ? '#D68A49' : '#28794C',
        fillOpacity: isActive ? 0.34 : 0.22,
        weight: h.isRecurring ? 3 : 2,
      });
      circle.bindPopup(
        `<div style="font-family:sans-serif;min-width:170px">
          <strong>${escapeHtml(h.areaLabel)} (Approx. ~400m area)</strong><br/>
          Active spots: ${h.activeHotspots} · Resolved: ${h.resolvedCount}<br/>
          Category: ${escapeHtml(h.primaryWasteType.replace('_', ' '))}
          ${h.isRecurring ? '<br/><em>Recurring hotspot zone</em>' : ''}
        </div>`
      );
      circle.addTo(group);
    }

    for (const b of bins) {
      bounds.push([b.lat, b.lng]);
      const marker = L.circleMarker([b.lat, b.lng], {
        radius: selectedBinCode === b.binCode ? 11 : 8,
        color: '#143C2B',
        fillColor: b.status === 'needs_maintenance' ? '#D68A49' : '#28794C',
        fillOpacity: 0.92,
        weight: 2.5,
      });
      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:180px">
          <strong>${escapeHtml(b.name)}</strong> (${escapeHtml(b.binCode)})<br/>
          Type: ${escapeHtml(b.binType.replace(/_/g, ' '))} · ${b.capacityLiters}L<br/>
          Maintained by: ${escapeHtml(b.maintenanceParty)}
        </div>`
      );
      marker.addTo(group);
      if (selectedBinCode && b.binCode === selectedBinCode) {
        map.setView([b.lat, b.lng], 15);
        marker.openPopup();
      }
    }

    if (!selectedBinCode && bounds.length > 0) {
      map.fitBounds(bounds as L.LatLngBoundsExpression, { padding: [36, 36], maxZoom: 14 });
    }
  }, [useGoogleMaps, hotspots, bins, selectedBinCode, viewMode]);

  const focusPoint = (lat: number, lng: number) => {
    setFocusCoords({ lat, lng });
    if (!useGoogleMaps && mapRef.current) {
      mapRef.current.setView([lat, lng], 15, { animate: true });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-terracotta-soft)] px-3 py-1 font-medium text-[var(--accent-terracotta)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-terracotta)]" />
            Active approx. hotspot zone
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-sage)] px-3 py-1 font-medium text-[var(--brand-leaf)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand-leaf)]" />
            Resolved zone / Confirmed bin
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onLocateMe && (
            <Button size="sm" variant="secondary" onClick={onLocateMe} loading={locating}>
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              Near Me (Consent)
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setViewMode((m) => (m === 'split' ? 'list' : 'split'))}
          >
            {viewMode === 'split' ? 'Accessible List Only' : 'Show Map + List'}
          </Button>
        </div>
      </div>

      {viewMode === 'split' && (
        <div className="overflow-hidden rounded-[24px] border border-[var(--border-subtle)] shadow-sm">
          {useGoogleMaps ? (
            <div className="h-[340px] w-full bg-[var(--bg-sage-muted)] sm:h-[420px]">
              <APIProvider apiKey={GOOGLE_MAPS_KEY} language={language} region="IN" libraries={['marker']}>
                <GoogleHeatmapCanvas
                  hotspots={hotspots}
                  bins={bins}
                  selectedBinCode={selectedBinCode}
                  focusCoords={focusCoords}
                  onAuthFailure={() => setGoogleFailed(true)}
                />
              </APIProvider>
            </div>
          ) : (
            <div
              ref={mapElRef}
              className="h-[340px] w-full bg-[var(--bg-sage-muted)] sm:h-[420px]"
              aria-label="Interactive public waste hotspot and dustbin map"
            />
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <MapPin className="h-5 w-5 text-[var(--accent-terracotta)]" aria-hidden="true" />
              Verified Approximate Zones ({hotspots.length})
            </h3>
            <span className="text-xs text-[var(--text-muted)]">~400m privacy cells</span>
          </div>
          {hotspots.length === 0 ? (
            <EmptyState
              title="No verified public hotspots match"
              description="Only verified, assigned, or resolved areas appear here. Queued or unverified reports remain private."
            />
          ) : (
            <ul className="space-y-2.5" aria-label="Accessible list of verified hotspot zones">
              {hotspots.map((h) => (
                <li key={h.cellId}>
                  <button
                    type="button"
                    onClick={() => focusPoint(h.lat, h.lng)}
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sage-muted)]/60 p-3.5 text-left transition-colors hover:bg-[var(--bg-sage)] cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--brand-forest)]">
                        {h.areaLabel}
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-secondary)]">
                        {h.activeHotspots > 0
                          ? `${h.activeHotspots} active · ${h.resolvedCount} resolved`
                          : `${h.resolvedCount} resolved`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Primary type: {h.primaryWasteType.replace('_', ' ')}
                      {h.isRecurring ? ' · Recurring area' : ''}
                      {h.distanceKm !== null ? ` · ~${h.distanceKm} km away` : ''}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <Trash2 className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
              Confirmed Public Bins ({bins.length})
            </h3>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--brand-leaf)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Faculty Verified
            </span>
          </div>
          {bins.length === 0 ? (
            <EmptyState
              title="No confirmed bins registered yet"
              description="Approved public dustbins appear here once college coordinators verify installation and maintenance responsibility."
            />
          ) : (
            <ul className="space-y-2.5" aria-label="Accessible list of confirmed public bins">
              {bins.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => focusPoint(b.lat, b.lng)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                      selectedBinCode === b.binCode
                        ? 'border-[var(--brand-leaf)] bg-[var(--bg-sage)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-sage-muted)]/60 hover:bg-[var(--bg-sage)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--brand-forest)]">
                        {b.name} ({b.binCode})
                      </span>
                      <StatusBadge status={b.status === 'installed' ? 'verified' : 'reopened'} />
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {b.areaLabel} · {b.binType.replace(/_/g, ' ')} ({b.capacityLiters}L) · Maintained by{' '}
                      {b.maintenanceParty}
                      {b.distanceKm !== null ? ` · ~${b.distanceKm} km away` : ''}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
