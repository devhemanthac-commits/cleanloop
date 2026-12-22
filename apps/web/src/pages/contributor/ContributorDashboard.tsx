import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Camera,
  CheckCheck,
  ClipboardList,
  HeartHandshake,
  Lock,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import {
  Button,
  Card,
  EmptyState,
  Skeleton,
  StatusBadge,
} from '../../components/ui/primitives';
import { CountUp } from '../../components/motion/ReactBits';

export function ContributorDashboard() {
  const { session, language, translate } = useApp();
  const queryClient = useQueryClient();
  const [tutorialDismissed, setTutorialDismissed] = useState(
    () => localStorage.getItem('cleanloop_tutorial_dismissed') === '1'
  );

  const reportsQuery = useQuery({
    queryKey: ['my-reports-recent'],
    queryFn: () =>
      apiFetch<{
        reports: Array<{
          id: string;
          tracking_code: string;
          waste_type: string;
          landmark: string;
          status: string;
          created_at: string;
        }>;
      }>('/api/reports/mine'),
  });

  const impactQuery = useQuery({
    queryKey: ['public-impact-contrib'],
    queryFn: () =>
      apiFetch<{
        metrics: { verifiedReports: number; completedCleanups: number; confirmedBins: number };
      }>('/api/impact'),
  });

  const notifQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{
        notifications: Array<{
          id: string;
          title: string;
          body: string;
          link_path: string;
          is_read: number;
          created_at: string;
        }>;
      }>('/api/notifications'),
  });

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const dismissTutorial = () => {
    localStorage.setItem('cleanloop_tutorial_dismissed', '1');
    setTutorialDismissed(true);
  };

  const unreadCount =
    notifQuery.data?.notifications.filter((n) => n.is_read === 0).length ?? 0;

  const pendingFacultyApp = session?.membershipSummary?.facultyApplication as
    | { status?: string; college_name?: string }
    | null
    | undefined;
  const pendingStudentReq = session?.membershipSummary?.studentMembership as
    | { status?: string; college_name?: string }
    | null
    | undefined;

  return (
    <RoleAwareWorkspace title="Contributor Dashboard">
      <div className="space-y-6">
        {pendingFacultyApp && pendingFacultyApp.status !== 'approved' && (
          <Card variant="sage" className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  NSS Faculty Coordinator Application ({pendingFacultyApp.college_name})
                </span>
                <StatusBadge status={pendingFacultyApp.status || 'pending'} />
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Coordinator dashboard access stays disabled until an administrator approves your institutional verification.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled>
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Enter NSS Coordinator Dashboard
              </Button>
              <Link to="/onboarding/faculty">
                <Button size="sm" variant="secondary">View Application</Button>
              </Link>
            </div>
          </Card>
        )}

        {pendingStudentReq && pendingStudentReq.status !== 'approved' && (
          <Card variant="sage" className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  NSS Student Request ({pendingStudentReq.college_name})
                </span>
                <StatusBadge status={pendingStudentReq.status || 'pending'} />
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Student dashboard access stays disabled until approved by your college faculty coordinator.
              </p>
            </div>
            <Button size="sm" disabled>
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Enter NSS Student Dashboard
            </Button>
          </Card>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold sm:text-3xl">
              Welcome, {session?.user?.displayName}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Spot waste safely, track verified cleanups, and support neighborhood cleanliness.
            </p>
          </div>
          <Link to="/app/report">
            <Button size="lg">
              <Camera className="h-5 w-5" aria-hidden="true" />
              {translate(language, 'nav', 'reportWaste')}
            </Button>
          </Link>
        </div>

        {!tutorialDismissed && (
          <Card variant="sage" className="relative space-y-3">
            <button
              type="button"
              onClick={dismissTutorial}
              aria-label="Dismiss first-time guide"
              className="cl-touch absolute top-3 right-3 flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-leaf)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Quick Start Guide
            </p>
            <ol className="grid gap-3 text-xs sm:grid-cols-3 sm:text-sm">
              <li className="rounded-2xl bg-[var(--bg-surface)] p-3">
                <strong>1. Capture & Pin:</strong> Take a safe photo (faces/plates excluded) and drop a GPS or manual pin.
              </li>
              <li className="rounded-2xl bg-[var(--bg-surface)] p-3">
                <strong>2. NSS Verification:</strong> College coordinators verify and assign an NSS student team.
              </li>
              <li className="rounded-2xl bg-[var(--bg-surface)] p-3">
                <strong>3. Track Progress:</strong> Follow every review decision and verified cleanup in My Reports.
              </li>
            </ol>
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Link to="/app/map" className="block">
            <Card className="h-full transition-colors hover:bg-[var(--bg-sage-muted)]">
              <MapPin className="h-6 w-6 text-[var(--accent-terracotta)]" aria-hidden="true" />
              <h3 className="mt-3 text-base font-bold">Explore Waste Heatmap</h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                View approximate verified hotspot zones and public dustbins.
              </p>
            </Card>
          </Link>
          <Link to="/app/reports" className="block">
            <Card className="h-full transition-colors hover:bg-[var(--bg-sage-muted)]">
              <ClipboardList className="h-6 w-6 text-[var(--brand-leaf)]" aria-hidden="true" />
              <h3 className="mt-3 text-base font-bold">Track My Reports</h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Follow review status, team assignments, and safe completion summaries.
              </p>
            </Card>
          </Link>
          <Link to="/app/sponsor" className="block">
            <Card className="h-full transition-colors hover:bg-[var(--bg-sage-muted)]">
              <HeartHandshake className="h-6 w-6 text-[var(--brand-forest)]" aria-hidden="true" />
              <h3 className="mt-3 text-base font-bold">Support CleanLoop</h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Donate bins, offer cleanup volunteering, or record a project pledge.
              </p>
            </Card>
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Recent Reports</h3>
              <Link to="/app/reports" className="text-xs font-bold text-[var(--brand-leaf)] hover:underline">
                View All
              </Link>
            </div>
            {reportsQuery.isLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : !reportsQuery.data?.reports.length ? (
              <EmptyState
                title="You haven't submitted any reports yet"
                description="Spot non-hazardous waste in your neighborhood? Capture a photo to begin the cleanup loop."
                action={
                  <Link to="/app/report">
                    <Button size="sm">Report Waste</Button>
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-2.5">
                {reportsQuery.data.reports.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    <Link
                      to={`/app/reports/${r.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] p-3.5 hover:bg-[var(--bg-sage-muted)]"
                    >
                      <div>
                        <p className="text-sm font-bold">{r.tracking_code}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {r.landmark} · {r.waste_type.replace('_', ' ')}
                        </p>
                      </div>
                      <StatusBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="space-y-6 lg:col-span-5">
            <Card className="space-y-3">
              <h3 className="text-lg font-bold">Verified Community Progress</h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-[var(--bg-sage-muted)] p-3">
                  <p className="text-xl font-extrabold text-[var(--brand-forest)]">
                    <CountUp value={impactQuery.data?.metrics.verifiedReports ?? 0} />
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">Verified</p>
                </div>
                <div className="rounded-2xl bg-[var(--bg-sage-muted)] p-3">
                  <p className="text-xl font-extrabold text-[var(--brand-leaf)]">
                    <CountUp value={impactQuery.data?.metrics.completedCleanups ?? 0} />
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">Cleaned</p>
                </div>
                <div className="rounded-2xl bg-[var(--bg-sage-muted)] p-3">
                  <p className="text-xl font-extrabold text-[var(--brand-forest)]">
                    <CountUp value={impactQuery.data?.metrics.confirmedBins ?? 0} />
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">Bins</p>
                </div>
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-lg font-bold">
                  <Bell className="h-4 w-4 text-[var(--brand-leaf)]" aria-hidden="true" />
                  Notifications ({unreadCount})
                </h3>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-leaf)] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark read
                  </button>
                )}
              </div>
              {!notifQuery.data?.notifications.length ? (
                <p className="text-xs text-[var(--text-muted)]">No notifications yet.</p>
              ) : (
                <ul className="space-y-2">
                  {notifQuery.data.notifications.slice(0, 4).map((n) => (
                    <li
                      key={n.id}
                      className={`rounded-xl border p-3 text-xs ${
                        n.is_read === 0
                          ? 'border-[var(--brand-leaf)]/40 bg-[var(--bg-sage-muted)]'
                          : 'border-[var(--border-subtle)]'
                      }`}
                    >
                      <p className="font-bold">{n.title}</p>
                      <p className="mt-0.5 text-[var(--text-secondary)]">{n.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </div>
    </RoleAwareWorkspace>
  );
}
