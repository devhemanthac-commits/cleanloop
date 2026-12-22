import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  StatusBadge,
} from '../../components/ui/primitives';

export function FacultyReportReviewPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('queued');
  const [teamSelect, setTeamSelect] = useState<Record<string, string>>({});
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reportsQuery = useQuery({
    queryKey: ['faculty-reports-queue', statusFilter],
    queryFn: () =>
      apiFetch<{
        reports: Array<{
          id: string;
          tracking_code: string;
          waste_type: string;
          severity: string;
          landmark: string;
          area_label: string;
          description: string;
          exact_lat: number;
          exact_lng: number;
          status: string;
          hazards_flagged: number;
          hazard_note: string;
          ai_advisory_label: string | null;
          ai_advisory_note: string | null;
          evidenceUrl: string | null;
        }>;
      }>(`/api/faculty/reports?status=${encodeURIComponent(statusFilter)}`),
  });

  const teamsQuery = useQuery({
    queryKey: ['faculty-teams-assign'],
    queryFn: () =>
      apiFetch<{ teams: Array<{ id: string; name: string; status: string }> }>('/api/teams'),
  });

  const reviewAction = async (
    reportId: string,
    action: 'verify' | 'reject' | 'duplicate' | 'assign'
  ) => {
    setBusyId(reportId);
    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/reports/${reportId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          reason: reasonById[reportId] || undefined,
          teamId: action === 'assign' ? teamSelect[reportId] : undefined,
        }),
      });
      setMsg(`Report updated (${action}).`);
      await queryClient.invalidateQueries({ queryKey: ['faculty-reports-queue'] });
      await queryClient.invalidateQueries({ queryKey: ['faculty-dashboard'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <RoleAwareWorkspace title="Review Waste Reports">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--text-secondary)]">
            Exact locations and private photos are scoped strictly for authorized coordinator review.
          </p>
          <Select
            aria-label="Filter report queue"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
          >
            <option value="queued">Queued</option>
            <option value="verified">Verified (Unassigned)</option>
            <option value="assigned">Assigned</option>
            <option value="all">All Scoped Reports</option>
          </Select>
        </div>

        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        {!reportsQuery.data?.reports.length ? (
          <EmptyState
            title="No reports in this queue"
            description="Switch filters or wait for new contributor submissions."
          />
        ) : (
          <div className="space-y-4">
            {reportsQuery.data.reports.map((r) => (
              <Card key={r.id} className="grid gap-5 md:grid-cols-12">
                <div className="md:col-span-4">
                  <PrivateMediaImage src={r.evidenceUrl} alt={`Private evidence for ${r.tracking_code}`} />
                </div>
                <div className="space-y-3 md:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold">{r.tracking_code}</h3>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-sm font-semibold">
                    {r.landmark} ({r.area_label}) — {r.waste_type.replace('_', ' ')} · {r.severity}
                  </p>
                  <p className="text-sm text-[var(--text-secondary)]">{r.description}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Private Pin: {r.exact_lat}, {r.exact_lng}
                  </p>

                  {r.ai_advisory_label && (
                    <Alert variant="info">
                      AI Advisory (non-authoritative): <strong>{r.ai_advisory_label}</strong> —{' '}
                      {r.ai_advisory_note}
                    </Alert>
                  )}

                  {r.hazards_flagged === 1 && (
                    <Alert variant="warning" title="Hazardous material flagged by reporter">
                      {r.hazard_note || 'Refer specialists if unsafe for student volunteers.'}
                    </Alert>
                  )}

                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                    <Input
                      aria-label={`Review reason for ${r.tracking_code}`}
                      value={reasonById[r.id] || ''}
                      onChange={(e) =>
                        setReasonById((p) => ({ ...p, [r.id]: e.target.value }))
                      }
                      placeholder="Review note / rejection reason..."
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      {r.status === 'queued' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() => reviewAction(r.id, 'verify')}
                            loading={busyId === r.id}
                          >
                            Verify Report
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={(reasonById[r.id] || '').trim().length < 4}
                            onClick={() => reviewAction(r.id, 'reject')}
                            loading={busyId === r.id}
                          >
                            Decline (Reason Required)
                          </Button>
                        </>
                      )}

                      {r.status === 'verified' && (
                        <>
                          <Select
                            aria-label={`Select NSS team for ${r.tracking_code}`}
                            value={teamSelect[r.id] || ''}
                            onChange={(e) =>
                              setTeamSelect((p) => ({ ...p, [r.id]: e.target.value }))
                            }
                            className="w-52"
                          >
                            <option value="">Choose NSS Team...</option>
                            {(teamsQuery.data?.teams ?? [])
                              .filter((t) => t.status === 'active')
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                          </Select>
                          <Button
                            size="sm"
                            disabled={!teamSelect[r.id]}
                            onClick={() => reviewAction(r.id, 'assign')}
                            loading={busyId === r.id}
                          >
                            Assign to Team
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
