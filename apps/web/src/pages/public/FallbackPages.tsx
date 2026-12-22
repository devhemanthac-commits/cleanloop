import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, RefreshCw, WifiOff } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button, Card } from '../../components/ui/primitives';

export function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <Card className="space-y-4 p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
            <Compass className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-3xl font-extrabold">Page not found</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            The link you followed may have moved or is outside your active route. Use the quick links below to continue.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/">
              <Button>Return Home</Button>
            </Link>
            <Link to="/map">
              <Button variant="outline">Public Heatmap</Button>
            </Link>
            <Link to="/get-started">
              <Button variant="secondary">Get Started</Button>
            </Link>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}

export function OfflinePage() {
  const { language, translate } = useApp();

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <Card className="space-y-4 p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]">
            <WifiOff className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-3xl font-extrabold">{translate(language, 'common', 'offlineTitle')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {translate(language, 'common', 'offlineBody')}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Button onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try Reconnecting
            </Button>
            <Link to="/">
              <Button variant="outline">Home</Button>
            </Link>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
