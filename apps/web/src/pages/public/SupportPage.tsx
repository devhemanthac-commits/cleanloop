import React from 'react';
import { Link } from 'react-router-dom';
import { HeartHandshake, IndianRupee, ShieldCheck, Trash2, Users } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Alert, Button, Card } from '../../components/ui/primitives';

export function SupportPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        <div className="space-y-3">
          <p className="text-sm font-bold text-[var(--brand-leaf)]">Community Partnerships</p>
          <h1 className="text-3xl font-extrabold sm:text-4xl">Sponsor & Volunteer</h1>
          <p className="max-w-2xl text-base text-[var(--text-secondary)]">
            Support cleaner neighborhoods by donating public dustbins, joining approved NSS cleanup drives, or registering transparent project support pledges.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                  <IndianRupee className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="rounded-full bg-[var(--accent-terracotta-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-terracotta)]">
                  Coming Soon
                </span>
              </div>
              <h2 className="text-xl font-bold">Financial Support</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Online payment contributions for gloves, safety kits, and bin hardware are coming soon once verified merchant onboarding, receipt, and refund rules are configured.
              </p>
            </div>
            <Button variant="secondary" className="w-full" disabled>
              Online Payments Coming Soon
            </Button>
          </Card>

          <Card className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-forest)]">
                <Trash2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-bold">Donate Dustbins or Materials</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Contribute twin dry/wet bins, compost units, or cleanup gear for approved zones after confirming who maintains the bin long-term.
              </p>
            </div>
            <Link to="/get-started">
              <Button className="w-full">Coordinate Bin Donation</Button>
            </Link>
          </Card>

          <Card className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]">
                <Users className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-bold">Volunteer for Cleanups</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Share your availability and skills to support scheduled community cleanups once approved by coordinators.
              </p>
            </div>
            <Link to="/get-started">
              <Button variant="secondary" className="w-full">Apply to Volunteer</Button>
            </Link>
          </Card>
        </div>

        <Alert variant="info" title="Transparency & Verification Policy">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-leaf)]" aria-hidden="true" />
            <p className="text-xs sm:text-sm">
              CleanLoop never stores card numbers, never shows fake payment success, and never claims unverified tax deductions. Physical donations and volunteer signups are reviewed and tracked transparently by administrators and coordinators.
            </p>
          </div>
        </Alert>

        <div className="flex items-center gap-3">
          <HeartHandshake className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
          <p className="text-sm text-[var(--text-secondary)]">
            Representing a civic organization or college partner? <Link to="/contact" className="underline text-[var(--brand-leaf)]">Reach out via Contact</Link>.
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
