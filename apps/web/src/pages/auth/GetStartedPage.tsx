import React from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Camera, CheckCircle2, GraduationCap, Shield, Users } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { PublicLayout, getDashboardPathForRole } from '../../components/layout/PublicLayout';
import { Alert, Button } from '../../components/ui/primitives';
import { SpotlightCard } from '../../components/motion/ReactBits';

export function GetStartedPage() {
  const { session } = useApp();
  const navigate = useNavigate();

  if (session?.authenticated && session.user && session.user.onboardingCompleted) {
    return <Navigate to={getDashboardPathForRole(session.user.role)} replace />;
  }

  const chooseRole = (intent: 'contributor' | 'student' | 'faculty') => {
    if (session?.authenticated && session.user) {
      navigate(`/onboarding/${intent}`);
    } else {
      navigate(`/auth/sign-in?intent=${intent}`);
    }
  };

  const roles = [
    {
      id: 'contributor' as const,
      title: 'Local Contributor',
      icon: Camera,
      badge: 'Instant access after sign-in',
      summary:
        'Report waste hotspots in your neighborhood, view approximate verified maps, donate dustbins, or volunteer.',
      bullets: [
        'Report waste with EXIF-stripped photo & manual/GPS pin',
        'Track status from queue through verified completion',
        'Coordinate dustbin donations and volunteering',
      ],
      approval: 'Verified Google or email account required.',
    },
    {
      id: 'student' as const,
      title: 'NSS Student',
      icon: Users,
      badge: 'College verification required',
      summary:
        'Join your college NSS unit, collaborate inside assigned cleanup teams, submit before/after photos, and share sustainability innovations.',
      bullets: [
        'View and update assigned team cleanup tasks',
        'Submit innovations for faculty review & showcase',
        'Track faculty-verified vs self-reported contributions',
      ],
      approval:
        'Auto-enrolls ONLY with a verified exact institutional email domain enabled by your faculty; otherwise faculty coordinator approves.',
    },
    {
      id: 'faculty' as const,
      title: 'NSS Faculty Coordinator',
      icon: GraduationCap,
      badge: 'Administrator approval required',
      summary:
        'Verify citizen waste reports, manage college students and NSS teams, audit before/after cleanup photos, register bins, and view scoped analytics.',
      bullets: [
        'Approve student requests & manage college domains',
        'Verify cleanups, schedule rechecks & publish innovations',
        'Export sanitized unit impact analytics',
      ],
      approval:
        'Requires official institutional identity and explicit CleanLoop administrator approval.',
    },
  ];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <div className="space-y-3 text-center">
          <p className="text-sm font-bold text-[var(--brand-leaf)]">Join CleanLoop 2.0</p>
          <h1 className="text-3xl font-extrabold sm:text-4xl">Who are you?</h1>
          <p className="mx-auto max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
            Choose how you want to participate. Every new account starts with contributor access until college or faculty membership is verified on the server.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {roles.map((r) => {
            const Icon = r.icon;
            return (
              <SpotlightCard key={r.id} className="flex flex-col justify-between gap-6 p-7">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-[var(--bg-sage-muted)] px-3 py-1 text-xs font-semibold text-[var(--brand-forest)]">
                      {r.badge}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-2xl font-bold">{r.title}</h2>
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">{r.summary}</p>
                  </div>

                  <ul className="space-y-2 text-sm">
                    {r.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-leaf)]"
                          aria-hidden="true"
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="rounded-2xl bg-[var(--bg-sage-muted)] p-3 text-xs text-[var(--text-muted)]">
                    <strong>Approval:</strong> {r.approval}
                  </div>
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => chooseRole(r.id)}
                >
                  Continue as {r.title}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </SpotlightCard>
            );
          })}
        </div>

        <Alert variant="info">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm">
              <Shield className="h-4 w-4 text-[var(--brand-leaf)]" aria-hidden="true" />
              System administrators use the dedicated private admin login portal.
            </span>
            <Link to="/admin/login" className="text-xs font-bold underline text-[var(--brand-leaf)]">
              Administrator Login
            </Link>
          </div>
        </Alert>
      </div>
    </PublicLayout>
  );
}
