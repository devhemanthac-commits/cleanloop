import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { Alert, Button, Card, Select, Skeleton } from '../../components/ui/primitives';

export function FacultyAnalyticsPage() {
  const [days, setDays] = useState('90');

  const query = useQuery({
    queryKey: ['faculty-analytics', days],
    queryFn: () =>
      apiFetch<{
        summary: {
          totalScopedReports: number;
          verifiedReports: number;
          verifiedCompletions: number;
          recurringHotspots: number;
          avgHoursToVerifyComplete: number | null;
        };
        byCategory: Array<{ wasteType: string; rawCount: number; verifiedCompleted: number }>;
        byTeam: Array<{ teamName: string; assignedCount: number; completedCount: number }>;
        distinctionNote: string;
      }>(`/api/faculty/analytics?days=${encodeURIComponent(days)}`),
  });

  const s = query.data?.summary;

  return (
    <RoleAwareWorkspace title="College Impact Analytics">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-48">
            <Select aria-label="Analytics period" value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="365">Last 12 months</option>
              <option value="0">All time</option>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <a href="/api/faculty/analytics/csv" download="cleanloop-college-impact.csv">
              <Button variant="secondary" size="sm">
                <Download className="h-4 w-4" aria-hidden="true" />
                Download Aggregate CSV
              </Button>
            </a>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print Report
            </Button>
          </div>
        </div>

        <Alert variant="info">
          {query.data?.distinctionNote ||
            'Scoped strictly to your assigned college unit. Raw counts are shown separately from faculty-verified cleanups.'}
        </Alert>

        {query.isLoading ? (
          <Skeleton className="h-48 w-full rounded-[24px]" />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Card>
                <p className="text-3xl font-extrabold">{s?.totalScopedReports ?? 0}</p>
                <p className="text-xs text-[var(--text-muted)]">Raw Scoped Reports</p>
              </Card>
              <Card>
                <p className="text-3xl font-extrabold text-[var(--brand-leaf)]">
                  {s?.verifiedReports ?? 0}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Verified Reports</p>
              </Card>
              <Card>
                <p className="text-3xl font-extrabold text-[var(--brand-leaf)]">
                  {s?.verifiedCompletions ?? 0}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Verified Completions</p>
              </Card>
              <Card>
                <p className="text-3xl font-extrabold text-[var(--accent-terracotta)]">
                  {s?.recurringHotspots ?? 0}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Recurring Hotspots</p>
              </Card>
              <Card>
                <p className="text-3xl font-extrabold">
                  {s?.avgHoursToVerifyComplete !== null && s?.avgHoursToVerifyComplete !== undefined
                    ? `${s.avgHoursToVerifyComplete}h`
                    : '—'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Avg. Time to Completion</p>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-3 overflow-x-auto">
                <h3 className="text-lg font-bold">Breakdown by Waste Category</h3>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                      <th className="py-2">Category</th>
                      <th className="py-2">Raw Scoped</th>
                      <th className="py-2">Faculty Verified</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(query.data?.byCategory ?? []).map((row) => (
                      <tr key={row.wasteType} className="border-b border-[var(--border-subtle)]/50">
                        <td className="py-2 capitalize">{row.wasteType.replace('_', ' ')}</td>
                        <td className="py-2 font-semibold">{row.rawCount}</td>
                        <td className="py-2 font-bold text-[var(--brand-leaf)]">
                          {row.verifiedCompleted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              <Card className="space-y-3 overflow-x-auto">
                <h3 className="text-lg font-bold">Team Outcomes</h3>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                      <th className="py-2">NSS Team</th>
                      <th className="py-2">Assigned</th>
                      <th className="py-2">Verified Complete</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(query.data?.byTeam ?? []).map((row) => (
                      <tr key={row.teamName} className="border-b border-[var(--border-subtle)]/50">
                        <td className="py-2 font-semibold">{row.teamName}</td>
                        <td className="py-2">{row.assignedCount}</td>
                        <td className="py-2 font-bold text-[var(--brand-leaf)]">
                          {row.completedCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          </>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
