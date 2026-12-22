import React from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  HeartHandshake,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { SAFE_CLEANUP_GUIDANCE } from '@cleanloop/shared';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Alert, Button, Card } from '../../components/ui/primitives';

export function HowItWorksPage() {
  const stages = [
    {
      step: '1. Citizen Reports Waste Safely',
      icon: Camera,
      detail:
        'Take or select a photo of non-hazardous waste. CleanLoop automatically strips EXIF GPS/camera tags before upload. Choose one-time GPS or tap the map manually, then confirm photo consent.',
    },
    {
      step: '2. NSS Faculty Review & Scoping',
      icon: ClipboardCheck,
      detail:
        'Faculty coordinators review private evidence, optional advisory AI labels, and exact coordinates. Unverified, duplicate, or declined reports never pollute the public heatmap.',
    },
    {
      step: '3. Team Assignment & Safety Check',
      icon: Users,
      detail:
        'Verified spots are assigned to a college NSS student team with instructions, due dates, and protective equipment checklists.',
    },
    {
      step: '4. Before & After Cleanup Evidence',
      icon: CheckCircle2,
      detail:
        'Students mark work started and upload after-cleanup photos. Students cannot mark their own work verified complete — faculty review before/after images side by side.',
    },
    {
      step: '5. Follow-up Recheck & Loop Closure',
      icon: RefreshCw,
      detail:
        'Recurring hotspots receive scheduled follow-up inspections and verified public bin planning estimates.',
    },
    {
      step: '6. Community Support & Innovations',
      icon: HeartHandshake,
      detail:
        'Citizens can donate verified dustbins, volunteer for drives, and explore faculty-approved student sustainability innovations.',
    },
  ];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6">
        <div className="space-y-3">
          <p className="text-sm font-bold text-[var(--brand-leaf)]">Walkthrough & Safety Guide</p>
          <h1 className="text-3xl font-extrabold sm:text-4xl">How CleanLoop 2.0 Works</h1>
          <p className="max-w-2xl text-base text-[var(--text-secondary)]">
            Every report follows a clear, accountable lifecycle designed for Indian citizens, NSS student volunteers, and faculty coordinators.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/get-started">
              <Button>Get Started</Button>
            </Link>
            <Link to="/map">
              <Button variant="outline">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                View Public Heatmap
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {stages.map((s) => {
            const Icon = s.icon;
            return (
              <Card key={s.step} className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="text-lg font-bold">{s.step}</h2>
                </div>
                <p className="text-sm text-[var(--text-secondary)]">{s.detail}</p>
              </Card>
            );
          })}
        </div>

        <Alert variant="warning" title="Hazardous Waste Safety Policy">
          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs sm:text-sm">
            {SAFE_CLEANUP_GUIDANCE.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Alert>

        <Card variant="sage" className="space-y-4">
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <GraduationCap className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
            Role Guidance
          </h2>
          <div className="grid gap-4 md:grid-cols-3 text-sm">
            <div>
              <h3 className="font-bold">Local Contributors</h3>
              <p className="mt-1 text-[var(--text-secondary)]">
                Join immediately with Google or verified email. Track your reports, support bins, and volunteer.
              </p>
            </div>
            <div>
              <h3 className="font-bold">NSS Students</h3>
              <p className="mt-1 text-[var(--text-secondary)]">
                Verify your institutional email. Auto-enroll only if your college domain is admin-verified with auto-enroll enabled; otherwise request faculty approval.
              </p>
            </div>
            <div>
              <h3 className="font-bold">NSS Faculty Coordinators</h3>
              <p className="mt-1 text-[var(--text-secondary)]">
                Apply with official institutional identity. Approved by CleanLoop admins and scoped strictly to your college unit.
              </p>
            </div>
          </div>
        </Card>

        <div className="flex items-center gap-3 text-sm text-[var(--text-muted)]">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Have more questions? Visit our <Link to="/faq" className="underline text-[var(--brand-leaf)]">Frequently Asked Questions</Link>.</span>
        </div>
      </div>
    </PublicLayout>
  );
}
