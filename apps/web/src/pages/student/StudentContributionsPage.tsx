import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, Download } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { Alert, Button, Card, Skeleton, StatusBadge } from '../../components/ui/primitives';

export function StudentContributionsPage() {
  const query = useQuery({
    queryKey: ['student-contributions'],
    queryFn: () =>
      apiFetch<{
        verifiedCleanups: Array<{
          id: string;
          tracking_code: string;
          area_label: string;
          waste_type: string;
          team_name: string;
          verified_at: string;
        }>;
        approvedInnovations: Array<{
          id: string;
          title: string;
          category: string;
          progress_stage: string;
          reviewed_at: string;
        }>;
        selfReportedReports: Array<{
          id: string;
          tracking_code: string;
          area_label: string;
          status: string;
          created_at: string;
        }>;
        selfReportedTeamNotes: Array<{
          id: string;
          entry_type: string;
          content: string;
          team_name: string;
          created_at: string;
        }>;
        disclaimer: string;
      }>('/api/student/contributions'),
  });

  const exportSummary = () => {
    if (!query.data) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      notice: 'Informal CleanLoop participation record — not an official university NSS hours certificate.',
      ...query.data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cleanloop-student-contributions.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <RoleAwareWorkspace title="My Contributions">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold">My NSS Contributions</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Independently faculty-verified records are clearly separated from self-reported activity.
            </p>
          </div>
          <Button variant="outline" onClick={exportSummary} disabled={!query.data}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export Participation Summary
          </Button>
        </div>

        <Alert variant="info">
          {query.data?.disclaimer ||
            'CleanLoop does not fabricate volunteer hour totals or issue official university certificates.'}
        </Alert>

        {query.isLoading ? (
          <Skeleton className="h-52 w-full rounded-[24px]" />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-4">
              <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--brand-leaf)]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                Faculty-Verified Activity
              </h3>

              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase text-[var(--text-muted)]">
                  Verified Team Cleanups ({query.data?.verifiedCleanups.length ?? 0})
                </p>
                {!query.data?.verifiedCleanups.length ? (
                  <p className="text-xs text-[var(--text-muted)]">No faculty-verified cleanups yet.</p>
                ) : (
                  query.data.verifiedCleanups.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-2xl bg-[var(--bg-sage)] p-3 text-xs sm:text-sm"
                    >
                      <div>
                        <p className="font-bold">
                          {c.tracking_code} — {c.area_label}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Team: {c.team_name} · Verified {new Date(c.verified_at).toLocaleDateString()}
                        </p>
                      </div>
                      <StatusBadge status="completed" />
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <p className="text-xs font-bold uppercase text-[var(--text-muted)]">
                  Faculty-Approved Innovations ({query.data?.approvedInnovations.length ?? 0})
                </p>
                {!query.data?.approvedInnovations.length ? (
                  <p className="text-xs text-[var(--text-muted)]">No approved innovations yet.</p>
                ) : (
                  query.data.approvedInnovations.map((i) => (
                    <div
                      key={i.id}
                      className="flex items-center justify-between rounded-2xl bg-[var(--bg-sage-muted)] p-3 text-xs sm:text-sm"
                    >
                      <span className="font-bold">{i.title}</span>
                      <StatusBadge status="approved" />
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card className="space-y-4">
              <h3 className="flex items-center gap-2 text-lg font-bold">
                <Award className="h-5 w-5 text-[var(--accent-terracotta)]" aria-hidden="true" />
                Self-Reported Activity (Not Verified Hours)
              </h3>
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase text-[var(--text-muted)]">
                  Reports Submitted ({query.data?.selfReportedReports.length ?? 0})
                </p>
                {!query.data?.selfReportedReports.length ? (
                  <p className="text-xs text-[var(--text-muted)]">No waste reports submitted personally.</p>
                ) : (
                  query.data.selfReportedReports.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] p-3 text-xs"
                    >
                      <span>
                        <strong>{r.tracking_code}</strong> · {r.area_label}
                      </span>
                      <StatusBadge status={r.status} />
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <p className="text-xs font-bold uppercase text-[var(--text-muted)]">
                  Team Coordination Notes ({query.data?.selfReportedTeamNotes.length ?? 0})
                </p>
                {!query.data?.selfReportedTeamNotes.length ? (
                  <p className="text-xs text-[var(--text-muted)]">No team notes posted.</p>
                ) : (
                  query.data.selfReportedTeamNotes.slice(0, 5).map((n) => (
                    <div key={n.id} className="rounded-xl bg-[var(--bg-sage-muted)] p-2.5 text-xs">
                      <span className="font-semibold">{n.team_name}:</span> {n.content}
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
