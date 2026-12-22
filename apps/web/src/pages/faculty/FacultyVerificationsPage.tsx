import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw, RotateCcw } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { PrivateMediaImage } from '../../components/common/CommonControls';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  StatusBadge,
} from '../../components/ui/primitives';

export function FacultyVerificationsPage() {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [recheckDates, setRecheckDates] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['faculty-verifications'],
    queryFn: () =>
      apiFetch<{
        verifications: Array<{
          id: string;
          tracking_code: string;
          area_label: string;
          waste_type: string;
          team_name: string;
          status: string;
          report_status: string;
          student_note: string;
          hazard_escalated: number;
          reportEvidenceUrl: string | null;
          beforeEvidenceUrl: string | null;
          afterEvidenceUrl: string | null;
        }>;
      }>('/api/faculty/verifications'),
  });

  const decide = async (
    assignmentId: string,
    decision: 'approve' | 'request_changes' | 'reopen' | 'recheck' | 'close'
  ) => {
    setBusyId(assignmentId);
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/cleanup/${assignmentId}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          note: notes[assignmentId] || undefined,
          recheckDueAt: recheckDates[assignmentId] || undefined,
        }),
      });
      setMsg(`Cleanup verification updated (${decision}).`);
      await queryClient.invalidateQueries({ queryKey: ['faculty-verifications'] });
      await queryClient.invalidateQueries({ queryKey: ['faculty-dashboard'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <RoleAwareWorkspace title="Cleanup Verification">
      <div className="space-y-6">
        <p className="text-sm text-[var(--text-secondary)]">
          Compare before and after private evidence side by side. Only faculty coordinators or admins can verify completion.
        </p>

        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        {!query.data?.verifications.length ? (
          <EmptyState
            title="No cleanup submissions to verify"
            description="Team evidence submissions will appear here for side-by-side verification."
          />
        ) : (
          <div className="space-y-5">
            {query.data.verifications.map((v) => (
              <Card key={v.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-extrabold">
                      {v.tracking_code} — {v.area_label}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Team: {v.team_name} · {v.waste_type.replace('_', ' ')}
                    </p>
                  </div>
                  <StatusBadge status={v.report_status} />
                </div>

                {v.hazard_escalated === 1 && (
                  <Alert variant="warning">
                    Student team flagged hazardous materials on site — inspect carefully before reopening or closing.
                  </Alert>
                )}

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <p className="mb-1 text-xs font-bold text-[var(--text-muted)]">Initial Report</p>
                    <PrivateMediaImage src={v.reportEvidenceUrl} alt="Initial reported waste" className="h-44 w-full rounded-2xl object-cover" />
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-bold text-[var(--text-muted)]">Team Before Photo</p>
                    <PrivateMediaImage src={v.beforeEvidenceUrl || v.reportEvidenceUrl} alt="Before cleanup" className="h-44 w-full rounded-2xl object-cover" />
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-bold text-[var(--brand-leaf)]">Team After Photo</p>
                    <PrivateMediaImage src={v.afterEvidenceUrl} alt="After cleanup" className="h-44 w-full rounded-2xl object-cover" />
                  </div>
                </div>

                {v.student_note && (
                  <p className="rounded-2xl bg-[var(--bg-sage-muted)] p-3 text-xs sm:text-sm">
                    <strong>Team Note:</strong> {v.student_note}
                  </p>
                )}

                <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-2">
                  <Input
                    aria-label={`Verification note for ${v.tracking_code}`}
                    placeholder="Verification note / change request / reopen reason..."
                    value={notes[v.id] || ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [v.id]: e.target.value }))}
                  />
                  <Input
                    type="date"
                    aria-label={`Schedule recheck date for ${v.tracking_code}`}
                    value={recheckDates[v.id] || ''}
                    onChange={(e) =>
                      setRecheckDates((p) => ({ ...p, [v.id]: e.target.value }))
                    }
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {v.report_status === 'evidence_submitted' && (
                    <>
                      <Button size="sm" onClick={() => decide(v.id, 'approve')} loading={busyId === v.id}>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Approve Completion
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => decide(v.id, 'request_changes')}
                        loading={busyId === v.id}
                      >
                        Request Changes
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => decide(v.id, 'reopen')}
                        loading={busyId === v.id}
                      >
                        Decline & Reopen
                      </Button>
                    </>
                  )}
                  {v.report_status === 'completed' && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => decide(v.id, 'recheck')}
                        loading={busyId === v.id}
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        Mark Rechecked
                      </Button>
                      <Button size="sm" onClick={() => decide(v.id, 'close')} loading={busyId === v.id}>
                        Close Loop
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => decide(v.id, 'reopen')}
                        loading={busyId === v.id}
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        Reopen Hotspot
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
