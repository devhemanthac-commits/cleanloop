import React from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button, Card } from '../../components/ui/primitives';

export function FaqPage() {
  const faqs = [
    {
      q: 'Why can everyone see only approximate areas on the public heatmap?',
      a: 'To protect citizen privacy and prevent accidental exposure of residential addresses or personal photos, public maps snap verified coordinates to ~400m coarse grid cells and never show raw photos or reporter names.',
    },
    {
      q: 'Does CleanLoop strip camera metadata from uploaded photos?',
      a: 'Yes. Photos are re-encoded on your device before upload and JPEG metadata segments are stripped again on the server before storing in private object storage.',
    },
    {
      q: 'Can NSS students approve their own cleanup photos or get auto-enrolled with Gmail?',
      a: 'No. Consumer domains such as gmail.com cannot be registered for auto-enrollment. Only admin-verified exact institutional domains with faculty auto-enroll enabled allow instant student enrollment, and cleanup completions must always be verified by faculty.',
    },
    {
      q: 'What should volunteers do if they encounter medical, chemical, or hazardous waste?',
      a: 'Never touch hazardous materials. Flag the spot as hazardous in CleanLoop and escalate immediately to the NSS faculty coordinator and authorized municipal authorities.',
    },
    {
      q: 'Does CleanLoop issue official university volunteer hour certificates or guaranteed payments?',
      a: 'No. Student contributions accurately distinguish self-reported actions from faculty-verified cleanups without inventing hours or certificates. Online payments are disabled until verified merchant rules are configured.',
    },
  ];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold sm:text-4xl">Frequently Asked Questions</h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)]">
            Clear answers on safety, privacy, NSS approvals, and verification.
          </p>
        </div>

        <div className="space-y-4">
          {faqs.map((item) => (
            <Card key={item.q} className="space-y-2">
              <h2 className="text-lg font-bold">{item.q}</h2>
              <p className="text-sm text-[var(--text-secondary)]">{item.a}</p>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <Link to="/contact">
            <Button>Ask Another Question</Button>
          </Link>
          <Link to="/how-it-works">
            <Button variant="outline">Read How It Works</Button>
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
