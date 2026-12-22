import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  HeartHandshake,
  Leaf,
  Lightbulb,
  MapPin,
  Recycle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { apiFetch } from '../../lib/api';
import { TEAM_MEMBERS } from '../../config/team';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button, Card, EmptyState, Skeleton } from '../../components/ui/primitives';
import {
  BlurText,
  CountUp,
  GradientText,
  ScrollReveal,
  SpotlightCard,
} from '../../components/motion/ReactBits';

interface PublicImpactData {
  metrics: {
    verifiedReports: number;
    completedCleanups: number;
    reopenedHotspots: number;
    supportedCommunities: number;
    activeCollegeUnits: number;
    confirmedBins: number;
    publishedInnovations: number;
  };
}

interface PublicInnovation {
  id: string;
  title: string;
  category: string;
  proposed_solution: string;
  progress_stage: string;
  college_name: string;
  contributor_credits: string;
}

export function HomePage() {
  const { language, translate } = useApp();

  const impactQuery = useQuery({
    queryKey: ['public-impact-home'],
    queryFn: () => apiFetch<PublicImpactData>('/api/impact'),
    retry: 1,
  });

  const innovationsQuery = useQuery({
    queryKey: ['public-innovations-home'],
    queryFn: () => apiFetch<{ innovations: PublicInnovation[] }>('/api/innovations/public'),
    retry: 1,
  });

  const metrics = impactQuery.data?.metrics;
  const hasAnyImpact =
    metrics &&
    (metrics.verifiedReports > 0 ||
      metrics.completedCleanups > 0 ||
      metrics.confirmedBins > 0 ||
      metrics.activeCollegeUnits > 0 ||
      metrics.publishedInnovations > 0);

  const loopSteps = [
    { key: 'report', icon: Camera, desc: 'Citizens capture a safe photo and place a pin.' },
    { key: 'verify', icon: ShieldCheck, desc: 'NSS faculty verify location and screen hazards.' },
    { key: 'assign', icon: Users, desc: 'Assigned to a trained college NSS student team.' },
    { key: 'clean', icon: Recycle, desc: 'Volunteers clean safely and log before/after photos.' },
    { key: 'recheck', icon: RefreshCw, desc: 'Faculty verify completion and schedule rechecks.' },
    { key: 'close', icon: CheckCircle2, desc: 'Verified impact updates public maps & analytics.' },
  ] as const;

  return (
    <PublicLayout>
      {/* 1. Spacious Centered Hero (no 3D model, equal balanced spacing) */}
      <section className="relative overflow-hidden py-14 sm:py-22">
        <div className="mx-auto max-w-5xl px-5 text-center sm:px-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-sage)] px-4 py-1.5 text-xs font-bold text-[var(--brand-forest)]">
            <Leaf className="h-4 w-4 text-[var(--brand-leaf)]" aria-hidden="true" />
            {translate(language, 'hero', 'badge')}
          </span>

          <h1 className="mt-6 text-4xl font-extrabold leading-[1.12] sm:text-5xl lg:text-6xl">
            <BlurText>
              <GradientText>{translate(language, 'hero', 'headline')}</GradientText>
            </BlurText>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base text-[var(--text-secondary)] sm:text-lg">
            {translate(language, 'hero', 'subheadline')}
          </p>

          <p className="mt-3 text-sm font-semibold text-[var(--brand-leaf)]">
            {translate(language, 'brand', 'mission')}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link to="/get-started">
              <Button size="lg">
                {translate(language, 'hero', 'primaryCta')}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
            <Link to="/how-it-works">
              <Button size="lg" variant="secondary">
                {translate(language, 'hero', 'secondaryCta')}
              </Button>
            </Link>
          </div>

          {/* Balanced 3-pillar summary strip */}
          <div className="mt-14 grid gap-5 text-left sm:grid-cols-3">
            <Card className="flex flex-col justify-between gap-2 p-6">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[var(--brand-forest)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                  <MapPin className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span>Public Waste Heatmap</span>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                Approximate ~400m verified areas and confirmed public dustbins.
              </p>
              <Link
                to="/map"
                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-leaf)] hover:underline"
              >
                Explore Map
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>

            <Card className="flex flex-col justify-between gap-2 p-6">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[var(--brand-forest)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                  <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span>Privacy & EXIF Protection</span>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                Camera metadata is stripped automatically and raw photos stay private.
              </p>
              <Link
                to="/privacy"
                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-leaf)] hover:underline"
              >
                Privacy Policy
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>

            <Card className="flex flex-col justify-between gap-2 p-6">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[var(--brand-forest)]">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                  <Lightbulb className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span>NSS Innovations</span>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                Faculty-reviewed student sustainability projects and campus pilots.
              </p>
              <Link
                to="/innovations"
                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-leaf)] hover:underline"
              >
                Browse Showcase
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>
          </div>
        </div>
      </section>

      {/* 2. What is CleanLoop? */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <ScrollReveal>
          <div className="cl-card-sage grid items-center gap-8 p-7 sm:p-10 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                {translate(language, 'home', 'problemTitle')}
              </h2>
              <p className="text-base leading-relaxed text-[var(--text-secondary)]">
                {translate(language, 'home', 'problemBody')}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5">
              <div className="rounded-2xl bg-[var(--bg-surface)] p-5 shadow-xs">
                <p className="text-sm font-bold text-[var(--brand-forest)]">Zero clutter reporting</p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  Guided mobile steps work smoothly on budget phones with resumable drafts.
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface)] p-5 shadow-xs">
                <p className="text-sm font-bold text-[var(--brand-forest)]">Real NSS accountability</p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  Students never self-approve cleanups; faculty review before and after photos.
                </p>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 3. How the Loop Works */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <ScrollReveal>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                {translate(language, 'home', 'loopTitle')}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Every submission moves through a transparent, faculty-verified workflow.
              </p>
            </div>
            <Link to="/how-it-works">
              <Button variant="secondary" size="sm">
                View Detailed Guide
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
            {loopSteps.map((step, idx) => {
              const Icon = step.icon;
              return (
                <SpotlightCard key={step.key} className="flex h-full flex-col justify-between gap-4 p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-extrabold text-[var(--text-muted)]">
                      0{idx + 1}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-bold">
                      {translate(language, 'steps', step.key)}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {step.desc}
                    </p>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        </ScrollReveal>
      </section>

      {/* 4. Real Public Environmental Impact */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <ScrollReveal>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                {translate(language, 'home', 'impactTitle')}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Live aggregate counts from verified database records only — never simulated numbers.
              </p>
            </div>
            <Link to="/impact">
              <Button variant="secondary" size="sm">
                Explore Impact Analytics
              </Button>
            </Link>
          </div>

          {impactQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Card key={i}>
                  <Skeleton className="h-8 w-16" />
                  <Skeleton className="mt-3 h-4 w-32" />
                </Card>
              ))}
            </div>
          ) : impactQuery.isError ? (
            <EmptyState
              title="Public impact metrics unavailable right now"
              description="We could not reach the verification service. Please retry shortly."
              action={
                <Button size="sm" variant="secondary" onClick={() => impactQuery.refetch()}>
                  {translate(language, 'common', 'retry')}
                </Button>
              }
            />
          ) : !hasAnyImpact ? (
            <EmptyState
              icon={ClipboardCheck}
              title="Verified outcomes start at zero"
              description={translate(language, 'home', 'impactEmpty')}
              action={
                <Link to="/get-started">
                  <Button size="sm">Submit the First Verified Report</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: 'Verified Reports', val: metrics!.verifiedReports },
                { label: 'Completed Cleanups', val: metrics!.completedCleanups },
                { label: 'Confirmed Public Bins', val: metrics!.confirmedBins },
                { label: 'Communities Served', val: metrics!.supportedCommunities },
                { label: 'Student Innovations', val: metrics!.publishedInnovations },
              ].map((stat) => (
                <Card key={stat.label} className="space-y-1.5 p-6 text-center">
                  <p className="text-3xl font-extrabold text-[var(--brand-forest)]">
                    <CountUp value={stat.val} />
                  </p>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">{stat.label}</p>
                </Card>
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 5. Role Introduction Cards */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <ScrollReveal>
          <h2 className="mb-8 text-2xl font-extrabold sm:text-3xl">
            {translate(language, 'home', 'rolesTitle')}
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            <SpotlightCard className="flex h-full flex-col justify-between gap-6 p-7">
              <div className="space-y-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]">
                  <Camera className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="text-xl font-bold">
                  {translate(language, 'roles', 'contributor')}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Report non-hazardous waste spots with safe photo capture, track review progress, explore verified bins, or donate dustbins.
                </p>
              </div>
              <Link to="/get-started">
                <Button variant="secondary" className="w-full">
                  Join as Citizen
                </Button>
              </Link>
            </SpotlightCard>

            <SpotlightCard className="flex h-full flex-col justify-between gap-6 p-7">
              <div className="space-y-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                  <Users className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="text-xl font-bold">
                  {translate(language, 'roles', 'student')}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Verify your college affiliation, collaborate with your NSS team, upload before/after cleanup proof, and share sustainability innovations.
                </p>
              </div>
              <Link to="/get-started">
                <Button variant="secondary" className="w-full">
                  Join NSS Unit
                </Button>
              </Link>
            </SpotlightCard>

            <SpotlightCard className="flex h-full flex-col justify-between gap-6 p-7">
              <div className="space-y-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-forest)]">
                  <GraduationCap className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="text-xl font-bold">
                  {translate(language, 'roles', 'faculty')}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Manage verified college students & teams, review private reports, verify cleanup photos, register public bins, and track unit analytics.
                </p>
              </div>
              <Link to="/get-started">
                <Button variant="secondary" className="w-full">
                  Apply as Coordinator
                </Button>
              </Link>
            </SpotlightCard>
          </div>
        </ScrollReveal>
      </section>

      {/* 6. Sponsorship & Volunteering Overview */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <ScrollReveal>
          <Card className="grid items-center gap-6 bg-gradient-to-br from-[var(--bg-surface)] to-[var(--bg-sage-muted)] p-7 sm:p-10 md:grid-cols-12">
            <div className="space-y-3 md:col-span-8">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--brand-leaf)]">
                <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                Community Support
              </span>
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                {translate(language, 'home', 'supportTitle')}
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-secondary)]">
                Donate twin dustbins with verified maintenance parties, join approved neighborhood cleanups, or pledge transparent project support.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:col-span-4 md:justify-end">
              <Link to="/support">
                <Button>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Support & Volunteer
                </Button>
              </Link>
            </div>
          </Card>
        </ScrollReveal>
      </section>

      {/* 7. Approved Innovation Showcase */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <ScrollReveal>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                {translate(language, 'home', 'innovationsTitle')}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Practical student sustainability solutions reviewed by NSS faculty.
              </p>
            </div>
            <Link to="/innovations">
              <Button variant="secondary" size="sm">
                All Innovations
              </Button>
            </Link>
          </div>

          {innovationsQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Card key={i}>
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="mt-3 h-16 w-full" />
                </Card>
              ))}
            </div>
          ) : !innovationsQuery.data?.innovations.length ? (
            <EmptyState
              icon={Lightbulb}
              title="No published innovations yet"
              description={translate(language, 'home', 'innovationsEmpty')}
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-3">
              {innovationsQuery.data.innovations.slice(0, 3).map((inn) => (
                <Card key={inn.id} className="flex h-full flex-col justify-between gap-4 p-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--brand-leaf)]">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        {inn.category.replace(/_/g, ' ')}
                      </span>
                      <span className="rounded-full bg-[var(--bg-sage)] px-2.5 py-0.5 capitalize">
                        {inn.progress_stage}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold">{inn.title}</h3>
                    <p className="line-clamp-3 text-sm text-[var(--text-secondary)]">
                      {inn.proposed_solution}
                    </p>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {inn.college_name} · {inn.contributor_credits}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 8. Meet the Team Preview */}
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <ScrollReveal>
          <Card variant="sage" className="space-y-6 p-7 sm:p-10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold sm:text-3xl">
                  {translate(language, 'home', 'teamTitle')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  The builders behind CleanLoop and its community-first NSS workflow.
                </p>
              </div>
              <Link to="/team">
                <Button variant="primary">
                  {translate(language, 'home', 'teamCta')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {TEAM_MEMBERS.map((member) => (
                <div
                  key={member.name}
                  className="flex items-center gap-3 rounded-2xl bg-[var(--bg-surface)] p-4 shadow-xs"
                >
                  <div
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-forest)] text-xs font-extrabold text-white dark:text-[#0C1B14]"
                  >
                    {member.initials}
                  </div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">{member.name}</p>
                </div>
              ))}
            </div>
          </Card>
        </ScrollReveal>
      </section>
    </PublicLayout>
  );
}
