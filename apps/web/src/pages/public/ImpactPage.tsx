import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BarChart3, CheckCircle2, Info } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Alert, Button, Card, EmptyState, Input, Select, Skeleton } from '../../components/ui/primitives';
import { CountUp } from '../../components/motion/ReactBits';

interface ImpactResponse {
  metrics: {
    verifiedReports: number;
    completedCleanups: number;
    reopenedHotspots: number;
    supportedCommunities: number;
    activeCollegeUnits: number;
    confirmedBins: number;
    publishedInnovations: number;
  };
  wasteBreakdown: Array<{ wasteType: string; count: number }>;
  recentCompletionSummaries: Array<{
    areaLabel: string;
    wasteType: string;
    summary: string;
    completedAt: string;
  }>;
  methodologyNote: string;
}

export function ImpactPage() {
  const [days, setDays] = useState('90');
  const [area, setArea] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['impact-page', days, area],
    queryFn: () =>
      apiFetch<ImpactResponse>(
        `/api/impact?days=${encodeURIComponent(days)}&area=${encodeURIComponent(area)}`
      ),
  });

  const m = data?.metrics;
  const hasRecords = m && (m.verifiedReports > 0 || m.confirmedBins > 0 || m.activeCollegeUnits > 0);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold sm:text-4xl">Our Verified Impact</h1>
            <p className="max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
              Aggregate environmental outcomes across verified community reports, college NSS cleanups, and confirmed public bins.
            </p>
          </div>
          <Link to="/map">
            <Button variant="outline">View Public Heatmap</Button>
          </Link>
        </div>

        <Card className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="impact-days" className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
              Time Period
            </label>
            <Select id="impact-days" value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="365">Last 12 months</option>
              <option value="0">All verified records</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="impact-area" className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
              Filter by Broad Area / Locality
            </label>
            <Input
              id="impact-area"
              placeholder="e.g. Gokulam, Mysuru..."
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
          </div>
        </Card>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx}>
                <Skeleton className="h-8 w-20" />
                <Skeleton className="mt-2 h-4 w-36" />
              </Card>
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            title="Could not load impact summary"
            description="Please check your connection and try again."
            action={
              <Button size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        ) : !hasRecords ? (
          <EmptyState
            icon={BarChart3}
            title="Verified outcomes will appear after real submissions"
            description="No verified reports or confirmed bin installations match your current filter yet. CleanLoop never displays synthetic or inflated figures."
            action={
              <Link to="/get-started">
                <Button size="sm">Join CleanLoop</Button>
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Verified Reports', value: m!.verifiedReports },
                { label: 'Completed Cleanups', value: m!.completedCleanups },
                { label: 'Reopened / Recurring Spots', value: m!.reopenedHotspots },
                { label: 'Active College NSS Units', value: m!.activeCollegeUnits },
                { label: 'Confirmed Public Bins', value: m!.confirmedBins },
                { label: 'Communities Reached', value: m!.supportedCommunities },
                { label: 'Published Innovations', value: m!.publishedInnovations },
              ].map((item) => (
                <Card key={item.label} className="space-y-1">
                  <p className="text-3xl font-extrabold text-[var(--brand-forest)]">
                    <CountUp value={item.value} />
                  </p>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">{item.label}</p>
                </Card>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-4">
                <h2 className="text-lg font-bold">Verified Waste Category Breakdown</h2>
                {data.wasteBreakdown.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">No category data for this filter.</p>
                ) : (
                  <div className="space-y-3">
                    {data.wasteBreakdown.map((item) => {
                      const pct =
                        m!.verifiedReports > 0
                          ? Math.round((item.count / m!.verifiedReports) * 100)
                          : 0;
                      return (
                        <div key={item.wasteType} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold">
                            <span className="capitalize">{item.wasteType.replace('_', ' ')}</span>
                            <span>
                              {item.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-sage)]">
                            <div
                              className="h-full rounded-full bg-[var(--brand-leaf)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card className="space-y-4">
                <h2 className="text-lg font-bold">Recent Faculty-Verified Completion Summaries</h2>
                {data.recentCompletionSummaries.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">
                    Sanitized completion summaries will appear here once cleanups are verified complete.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {data.recentCompletionSummaries.map((s, idx) => (
                      <li
                        key={idx}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sage-muted)]/60 p-3.5 text-sm"
                      >
                        <div className="flex items-center gap-2 font-semibold text-[var(--brand-forest)]">
                          <CheckCircle2 className="h-4 w-4 text-[var(--brand-leaf)]" aria-hidden="true" />
                          <span>{s.areaLabel}</span>
                          <span className="text-xs font-normal text-[var(--text-muted)]">
                            ({s.wasteType.replace('_', ' ')})
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">{s.summary}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}

        <Alert variant="info" title="Methodology & Transparency">
          <div className="flex items-start gap-2 text-xs sm:text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              {data?.methodologyNote ||
                'CleanLoop reports verified database counts only. Observed changes do not imply statistical causation and do not certify official volunteer hours.'}
            </p>
          </div>
        </Alert>
      </div>
    </PublicLayout>
  );
}
