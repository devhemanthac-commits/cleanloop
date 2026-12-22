import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QrCode, Trash2 } from 'lucide-react';
import { BIN_TYPES, type BinType } from '@cleanloop/shared';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Select,
  StatusBadge,
} from '../../components/ui/primitives';

export function FacultyZonesBinsPage() {
  const queryClient = useQueryClient();
  const [zoneName, setZoneName] = useState('');
  const [zoneArea, setZoneArea] = useState('');
  const [binName, setBinName] = useState('');
  const [binType, setBinType] = useState<BinType>('dry_wet_twin');
  const [capacity, setCapacity] = useState('120');
  const [areaLabel, setAreaLabel] = useState('');
  const [lat, setLat] = useState('12.3372');
  const [lng, setLng] = useState('76.6194');
  const [approvalRef, setApprovalRef] = useState('');
  const [maintenanceParty, setMaintenanceParty] = useState('');
  const [qrUrlByBin, setQrUrlByBin] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['faculty-zones-bins'],
    queryFn: () =>
      apiFetch<{
        zones: Array<{ id: string; name: string; area_label: string; radius_m: number }>;
        bins: Array<{
          id: string;
          bin_code: string;
          name: string;
          bin_type: string;
          capacity_liters: number;
          area_label: string;
          maintenance_party: string;
          installation_approval_ref: string;
          status: string;
          publicQrUrl: string;
        }>;
        candidateEstimates: Array<{
          cellId: string;
          areaLabel: string;
          approximateLat: number;
          approximateLng: number;
          unresolvedCount: number;
          note: string;
        }>;
      }>('/api/faculty/zones-bins'),
  });

  // Render crisp QR code SVG/DataURL dynamically without private data
  useEffect(() => {
    let active = true;
    const bins = query.data?.bins ?? [];
    if (!bins.length) return;
    import('qrcode')
      .then(async (QRCode) => {
        const next: Record<string, string> = {};
        for (const b of bins) {
          next[b.id] = await QRCode.toDataURL(b.publicQrUrl, {
            width: 140,
            margin: 1,
            color: { dark: '#143C2B', light: '#FFFFFF' },
          });
        }
        if (active) setQrUrlByBin(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [query.data?.bins]);

  const createZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/api/faculty/zones', {
        method: 'POST',
        body: JSON.stringify({
          name: zoneName,
          areaLabel: zoneArea,
          centerLat: Number(lat),
          centerLng: Number(lng),
        }),
      });
      setZoneName('');
      setZoneArea('');
      setMsg('Service zone created.');
      await queryClient.invalidateQueries({ queryKey: ['faculty-zones-bins'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  const registerBin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/api/faculty/bins', {
        method: 'POST',
        body: JSON.stringify({
          name: binName,
          binType,
          capacityLiters: Number(capacity),
          lat: Number(lat),
          lng: Number(lng),
          areaLabel,
          installationApprovalRef: approvalRef,
          maintenanceParty,
          status: 'installed',
        }),
      });
      setBinName('');
      setAreaLabel('');
      setApprovalRef('');
      setMaintenanceParty('');
      setMsg('Verified public bin registered.');
      await queryClient.invalidateQueries({ queryKey: ['faculty-zones-bins'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  const logInspection = async (binId: string, status: 'installed' | 'needs_maintenance') => {
    await apiFetch(`/api/faculty/bins/${binId}/inspect`, {
      method: 'POST',
      body: JSON.stringify({ status, notes: `Coordinator inspection marked ${status}` }),
    });
    await queryClient.invalidateQueries({ queryKey: ['faculty-zones-bins'] });
  };

  return (
    <RoleAwareWorkspace title="Zones & Verified Public Bins">
      <div className="space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="text-lg font-bold">Define Authorized Service Zone</h2>
            <form onSubmit={createZone} className="space-y-3">
              <Field label="Zone Name" htmlFor="zn-name" required>
                <Input id="zn-name" value={zoneName} onChange={(e) => setZoneName(e.target.value)} required />
              </Field>
              <Field label="Area / Ward Label" htmlFor="zn-area" required>
                <Input id="zn-area" value={zoneArea} onChange={(e) => setZoneArea(e.target.value)} required />
              </Field>
              <Button type="submit" variant="secondary">Add Service Zone</Button>
            </form>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-lg font-bold">Register Verified Public Bin</h2>
            <form onSubmit={registerBin} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Bin Name / Spot" htmlFor="bin-name" required>
                  <Input id="bin-name" value={binName} onChange={(e) => setBinName(e.target.value)} required />
                </Field>
                <Field label="Bin Type" htmlFor="bin-type-fac">
                  <Select id="bin-type-fac" value={binType} onChange={(e) => setBinType(e.target.value as BinType)}>
                    {BIN_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Area Label" htmlFor="bin-area-fac" required>
                  <Input id="bin-area-fac" value={areaLabel} onChange={(e) => setAreaLabel(e.target.value)} required />
                </Field>
                <Field label="Capacity (Liters)" htmlFor="bin-cap" required>
                  <Input id="bin-cap" type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} required />
                </Field>
                <Field label="Latitude" htmlFor="bin-lat" required>
                  <Input id="bin-lat" value={lat} onChange={(e) => setLat(e.target.value)} required />
                </Field>
                <Field label="Longitude" htmlFor="bin-lng" required>
                  <Input id="bin-lng" value={lng} onChange={(e) => setLng(e.target.value)} required />
                </Field>
                <Field label="Installation Approval Ref" htmlFor="bin-ref" required>
                  <Input id="bin-ref" value={approvalRef} onChange={(e) => setApprovalRef(e.target.value)} required />
                </Field>
                <Field label="Responsible Maintenance Party" htmlFor="bin-maint" required>
                  <Input id="bin-maint" value={maintenanceParty} onChange={(e) => setMaintenanceParty(e.target.value)} required />
                </Field>
              </div>
              <Button type="submit">Register Public Bin</Button>
            </form>
          </Card>
        </div>

        {/* Candidate placement planning estimates */}
        <Card variant="sage" className="space-y-3">
          <h3 className="text-lg font-bold">Candidate Bin-Placement Planning Estimates</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            These suggestions are strictly planning estimates from recurring hotspot grid cells without a registered bin within ~450m. They require manual site validation and municipal/campus approval.
          </p>
          {!query.data?.candidateEstimates.length ? (
            <p className="text-xs text-[var(--text-muted)]">No unserved recurring hotspot cells flagged currently.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {query.data.candidateEstimates.map((est) => (
                <div key={est.cellId} className="rounded-2xl bg-[var(--bg-surface)] p-3.5 text-xs">
                  <p className="font-bold">
                    {est.areaLabel} ({est.unresolvedCount} open reports)
                  </p>
                  <p className="mt-1 text-[var(--text-muted)]">{est.note}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Registered Bins + QR Labels */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <Trash2 className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
              Registered Public Bins & QR Labels
            </h3>
            <Button size="sm" variant="outline" onClick={() => window.print()} className="no-print">
              Print QR Labels
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {(query.data?.bins ?? []).map((b) => (
              <div
                key={b.id}
                className="flex items-start justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] p-4"
              >
                <div className="space-y-1.5 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{b.name}</span>
                    <StatusBadge status={b.status === 'installed' ? 'verified' : 'reopened'} />
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Code: {b.bin_code} · Ref: {b.installation_approval_ref}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Maintained by: {b.maintenance_party}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1 no-print">
                    <Button size="sm" variant="secondary" onClick={() => logInspection(b.id, 'installed')}>
                      Inspect OK
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => logInspection(b.id, 'needs_maintenance')}>
                      Flag Maintenance
                    </Button>
                  </div>
                </div>
                <div className="shrink-0 text-center">
                  {qrUrlByBin[b.id] ? (
                    <img
                      src={qrUrlByBin[b.id]}
                      alt={`Public QR code for bin ${b.bin_code}`}
                      className="h-24 w-24 rounded-xl border border-[var(--border-subtle)] bg-white p-1"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-xl border border-[var(--border-subtle)]">
                      <QrCode className="h-8 w-8 text-[var(--text-muted)]" />
                    </div>
                  )}
                  <p className="mt-1 text-[10px] font-mono text-[var(--text-muted)]">{b.bin_code}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </RoleAwareWorkspace>
  );
}
