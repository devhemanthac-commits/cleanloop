import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Camera, CheckCircle2, ClipboardList, Clock } from 'lucide-react';
import { REPORT_STATUSES } from '@cleanloop/shared';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { PrivateMediaImage } from '../../components/common/CommonControls';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Skeleton,
  StatusBadge,
} from '../../components/ui/primitives';

export function MyReportsPage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const query = useQuery({
    queryKey: ['my-reports', statusFilter, search],
    queryFn: () =>
      apiFetch<{
        reports: Array<{
          id: string;
          tracking_code: string;
          waste_type: string;
          severity: string;
          landmark: string;
          area_label: string;
          status: string;
          public_completion_summary: string;
          created_at: string;
        }>;
      }>(
        `/api/reports/mine?status=${encodeURIComponent(statusFilter)}&q=${encodeURIComponent(search)}`
      ),
  });

  return (
    <RoleAwareWorkspace title="My Reports">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold">My Waste Reports</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Only reports submitted by your account appear here.
            </p>
          </div>
          <Link to="/app/report">
            <Button>
              <Camera className="h-4 w-4" aria-hidden="true" />
              New Waste Report
            </Button>
          </Link>
        </div>

        <Card className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="myrep-search" className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
              Search Reference or Landmark
            </label>
            <Input
              id="myrep-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="CL-2026-..., landmark..."
            />
          </div>
          <div>
            <label htmlFor="myrep-status" className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
              Filter by Status
            </label>
            <Select
              id="myrep-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              {REPORT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </Select>
          </div>
        </Card>

        {query.isLoading ? (
          <Skeleton className="h-40 w-full rounded-[24px]" />
        ) : !query.data?.reports.length ? (
          <EmptyState
            icon={ClipboardList}
            title="No reports yet"
            description="Submit your first non-hazardous waste report to track verification and NSS cleanup updates."
            action={
              <Link to="/app/report">
                <Button size="sm">Submit First Report</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {query.data.reports.map((r) => (
              <Link key={r.id} to={`/app/reports/${r.id}`} className="block">
                <Card className="flex flex-wrap items-center justify-between gap-4 transition-colors hover:bg-[var(--bg-sage-muted)]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-[var(--brand-forest)]">
                        {r.tracking_code}
                      </span>
                      <span className="rounded-full bg-[var(--bg-sage)] px-2.5 py-0.5 text-xs font-semibold capitalize">
                        {r.waste_type.replace('_', ' ')} · {r.severity}
                      </span>
                    </div>
                    <p className="text-sm font-medium">{r.landmark}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {r.area_label} · Submitted {new Date(r.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}

export function ReportDetailPage() {
  const { id } = useParams();

  const query = useQuery({
    queryKey: ['report-detail', id],
    queryFn: () =>
      apiFetch<{
        report: {
          id: string;
          trackingCode: string;
          wasteType: string;
          severity: string;
          estimatedVolume: string;
          landmark: string;
          areaLabel: string;
          description: string;
          status: string;
          collegeName: string | null;
          teamName: string | null;
          hazardsFlagged: boolean;
          hazardNote: string;
          publicCompletionSummary: string;
          evidenceUrl: string | null;
          createdAt: string;
        };
        timeline: Array<{
          id: string;
          from_status: string | null;
          to_status: string;
          actor_role: string;
          reason: string;
          public_summary: string;
          created_at: string;
        }>;
      }>(`/api/reports/${id}`),
    enabled: Boolean(id),
  });

  return (
    <RoleAwareWorkspace title="Report Details">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          to="/app/reports"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-leaf)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Reports
        </Link>

        {query.isLoading ? (
          <Skeleton className="h-64 w-full rounded-[24px]" />
        ) : query.isError || !query.data ? (
          <Alert variant="danger">Unable to load this report or access is denied.</Alert>
        ) : (
          <>
            <Card className="grid gap-6 md:grid-cols-12">
              <div className="md:col-span-5">
                <PrivateMediaImage
                  src={query.data.report.evidenceUrl}
                  alt={`Submitted photo for ${query.data.report.trackingCode}`}
                  className="h-56 w-full rounded-2xl object-cover"
                />
              </div>
              <div className="space-y-3 md:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-2xl font-extrabold">{query.data.report.trackingCode}</h2>
                  <StatusBadge status={query.data.report.status} />
                </div>
                <p className="text-sm font-semibold">{query.data.report.landmark}</p>
                <p className="text-sm text-[var(--text-secondary)]">
                  {query.data.report.description}
                </p>
                <div className="flex flex-wrap gap-2 text-xs text-[var(--text-muted)]">
                  <span>Category: {query.data.report.wasteType.replace('_', ' ')}</span>
                  <span>·</span>
                  <span>Severity: {query.data.report.severity}</span>
                  <span>·</span>
                  <span>Volume: {query.data.report.estimatedVolume.replace('_', ' ')}</span>
                </div>
                {query.data.report.collegeName && (
                  <p className="text-xs font-semibold text-[var(--brand-leaf)]">
                    Coordinating Unit: {query.data.report.collegeName}
                    {query.data.report.teamName ? ` — ${query.data.report.teamName}` : ''}
                  </p>
                )}
              </div>
            </Card>

            {query.data.report.publicCompletionSummary && (
              <Alert variant="success" title="Verified Completion Summary">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{query.data.report.publicCompletionSummary}</span>
                </div>
              </Alert>
            )}

            <Card className="space-y-4">
              <h3 className="flex items-center gap-2 text-lg font-bold">
                <Clock className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
                Status Timeline
              </h3>
              <ol className="space-y-3 border-l-2 border-[var(--border-strong)] pl-4">
                {query.data.timeline.map((ev) => (
                  <li key={ev.id} className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ev.to_status} />
                      <span className="text-xs text-[var(--text-muted)]">
                        by {ev.actor_role} · {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--text-primary)]">{ev.public_summary}</p>
                    {ev.reason && (
                      <p className="text-xs text-[var(--text-muted)]">Note: {ev.reason}</p>
                    )}
                  </li>
                ))}
              </ol>
            </Card>
          </>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
