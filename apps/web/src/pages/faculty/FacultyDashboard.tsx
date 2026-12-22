import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckSquare,
  FileCheck2,
  GraduationCap,
  RefreshCw,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { Button, Card, Skeleton } from '../../components/ui/primitives';

export function FacultyDashboard() {
  const query = useQuery({
    queryKey: ['faculty-dashboard'],
    queryFn: () =>
      apiFetch<{
        college: { name: string; nss_unit_code: string; city: string } | null;
        counts: {
          pendingStudents: number;
          queuedReports: number;
          pendingVerifications: number;
          activeTeams: number;
        };
        upcomingRechecks: Array<{
          id: string;
          tracking_code: string;
          area_label: string;
          recheck_due_at: string;
        }>;
        recurringHotspots: Array<{
          cellId: string;
          areaLabel: string;
          reportCount: number;
        }>;
      }>('/api/faculty/dashboard'),
  });

  const c = query.data?.counts;

  return (
    <RoleAwareWorkspace title="NSS Faculty Coordinator">
      <div className="space-y-6">
        {query.isLoading ? (
          <Skeleton className="h-44 w-full rounded-[24px]" />
        ) : (
          <>
            <Card variant="sage" className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-leaf)]">
                  College-Scoped Coordinator Portal
                </p>
                <h2 className="text-2xl font-extrabold">
                  {query.data?.college?.name || 'NSS Unit'}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Unit: {query.data?.college?.nss_unit_code} · {query.data?.college?.city}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/app/faculty/reports">
                  <Button size="sm">Review Reports</Button>
                </Link>
                <Link to="/app/faculty/verifications">
                  <Button size="sm" variant="outline">Verify Cleanups</Button>
                </Link>
              </div>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Link to="/app/faculty/students">
                <Card className="hover:bg-[var(--bg-sage-muted)] transition-colors">
                  <GraduationCap className="h-5 w-5 text-[var(--accent-terracotta)]" aria-hidden="true" />
                  <p className="mt-2 text-3xl font-extrabold">{c?.pendingStudents ?? 0}</p>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    Pending Student Requests
                  </p>
                </Card>
              </Link>
              <Link to="/app/faculty/reports">
                <Card className="hover:bg-[var(--bg-sage-muted)] transition-colors">
                  <FileCheck2 className="h-5 w-5 text-[var(--accent-terracotta)]" aria-hidden="true" />
                  <p className="mt-2 text-3xl font-extrabold">{c?.queuedReports ?? 0}</p>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    Queued Reports to Review
                  </p>
                </Card>
              </Link>
              <Link to="/app/faculty/verifications">
                <Card className="hover:bg-[var(--bg-sage-muted)] transition-colors">
                  <CheckSquare className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
                  <p className="mt-2 text-3xl font-extrabold">{c?.pendingVerifications ?? 0}</p>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    Evidence Awaiting Approval
                  </p>
                </Card>
              </Link>
              <Link to="/app/faculty/teams">
                <Card className="hover:bg-[var(--bg-sage-muted)] transition-colors">
                  <Users className="h-5 w-5 text-[var(--brand-forest)]" aria-hidden="true" />
                  <p className="mt-2 text-3xl font-extrabold">{c?.activeTeams ?? 0}</p>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">Active NSS Teams</p>
                </Card>
              </Link>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-3">
                <h3 className="flex items-center gap-2 text-lg font-bold">
                  <AlertTriangle className="h-5 w-5 text-[var(--accent-terracotta)]" aria-hidden="true" />
                  Recurring Hotspots in Unit Scope
                </h3>
                {!query.data?.recurringHotspots.length ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No recurring hotspots detected in your college scope yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {query.data.recurringHotspots.map((h) => (
                      <li
                        key={h.cellId}
                        className="flex items-center justify-between rounded-2xl bg-[var(--accent-terracotta-soft)] p-3 text-xs sm:text-sm"
                      >
                        <span className="font-semibold">{h.areaLabel}</span>
                        <span className="font-bold">{h.reportCount} open reports</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="space-y-3">
                <h3 className="flex items-center gap-2 text-lg font-bold">
                  <RefreshCw className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
                  Upcoming Rechecks
                </h3>
                {!query.data?.upcomingRechecks.length ? (
                  <p className="text-xs text-[var(--text-muted)]">No scheduled rechecks yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {query.data.upcomingRechecks.map((r) => (
                      <li
                        key={r.id}
                        className="flex items-center justify-between rounded-2xl bg-[var(--bg-sage-muted)] p-3 text-xs sm:text-sm"
                      >
                        <span className="font-semibold">
                          {r.tracking_code} ({r.area_label})
                        </span>
                        <span className="text-xs text-[var(--text-muted)]">
                          Due {r.recheck_due_at}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
