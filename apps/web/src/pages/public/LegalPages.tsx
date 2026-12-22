import React from 'react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Card } from '../../components/ui/primitives';

export function PrivacyPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-extrabold">Privacy Policy</h1>
        <Card className="space-y-4 text-sm text-[var(--text-secondary)]">
          <p>
            <strong>Minimal Data Collection:</strong> CleanLoop collects only the account, report, and NSS unit verification details necessary to coordinate community waste cleanups.
          </p>
          <p>
            <strong>Photo & Location Protection:</strong> Uploaded images are re-encoded on your device and stripped of JPEG EXIF metadata on the server. Evidence files reside in private object storage with short-lived authorized access tokens — never unrestricted public bucket URLs.
          </p>
          <p>
            <strong>Coarse Public Maps:</strong> CleanLoop never tracks background location. Public heatmaps snap verified reports to ~400m coarse cells and omit reporter names, exact coordinates, and private photos.
          </p>
          <p>
            <strong>Data Export & Deletion:</strong> Signed-in users can download a JSON export of their records or submit a deletion request anytime from <em>My Account</em>.
          </p>
        </Card>
      </div>
    </PublicLayout>
  );
}

export function TermsPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-extrabold">Terms of Use</h1>
        <Card className="space-y-4 text-sm text-[var(--text-secondary)]">
          <p>
            <strong>Safe Reporting Only:</strong> Do not upload photos containing identifiable faces, private home interiors, vehicle license plates, or abusive content.
          </p>
          <p>
            <strong>No Hazardous Waste Handling:</strong> CleanLoop coordinates non-hazardous community cleanups. Untrained volunteers must never handle medical, chemical, sharp industrial, or toxic waste.
          </p>
          <p>
            <strong>Verification Integrity:</strong> Misrepresenting locations, submitting falsified cleanup photos, or bypassing college membership controls may result in immediate role revocation.
          </p>
          <p>
            <strong>Maps & Location Services:</strong> Interactive maps may integrate Google Maps Platform features, subject to the{' '}
            <a
              href="https://maps.google.com/help/terms_maps/"
              target="_blank"
              rel="noreferrer"
              className="underline text-[var(--brand-leaf)]"
            >
              Google Maps/Google Earth Additional Terms of Service
            </a>{' '}
            and{' '}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noreferrer"
              className="underline text-[var(--brand-leaf)]"
            >
              Google Privacy Policy
            </a>.
          </p>
        </Card>
      </div>
    </PublicLayout>
  );
}

export function AccessibilityPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-extrabold">Accessibility Statement</h1>
        <Card className="space-y-4 text-sm text-[var(--text-secondary)]">
          <p>
            CleanLoop 2.0 is built targeting WCAG 2.1 AA accessibility across mobile (320px/390px), tablet, and desktop screens.
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Minimum 44px touch targets and visible keyboard focus outlines across all interactive controls.</li>
            <li>High-contrast light and dark themes; statuses always pair icons and readable text labels rather than color alone.</li>
            <li>Automatic support for <code>prefers-reduced-motion</code> and a static SVG fallback for 3D visuals.</li>
            <li>Every interactive map includes a keyboard-navigable list view and semantic labels.</li>
          </ul>
        </Card>
      </div>
    </PublicLayout>
  );
}
