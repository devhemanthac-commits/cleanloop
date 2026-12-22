import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowRight, ExternalLink, Menu, X } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { CLEANLOOP_V2_REPO_URL, ORIGINAL_V1_REPO_URL } from '../../config/team';
import {
  CleanLoopLogo,
  GlobalStatusBanners,
  LanguageSwitcher,
  ThemeToggle,
} from '../common/CommonControls';
import { Button } from '../ui/primitives';

export function getDashboardPathForRole(role?: string): string {
  switch (role) {
    case 'admin':
      return '/admin';
    case 'faculty':
      return '/app/faculty';
    case 'student':
      return '/app/student';
    default:
      return '/app/contributor';
  }
}

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { language, translate, session } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { to: '/', label: translate(language, 'nav', 'home') },
    { to: '/how-it-works', label: translate(language, 'nav', 'howItWorks') },
    { to: '/impact', label: translate(language, 'nav', 'impact') },
    { to: '/team', label: translate(language, 'nav', 'team') },
  ];

  const isSignedIn = Boolean(session?.authenticated && session.user);
  const dashboardPath = getDashboardPathForRole(session?.user?.role);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[var(--brand-forest)] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>

      <GlobalStatusBanners />

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)]/60 bg-[var(--bg-canvas)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-3.5 sm:px-8">
          <Link to="/" className="shrink-0">
            <CleanLoopLogo />
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-2">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `cl-touch inline-flex items-center whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[var(--bg-sage)] text-[var(--brand-forest)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-sage-muted)] hover:text-[var(--brand-forest)]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <a
              href={CLEANLOOP_V2_REPO_URL || ORIGINAL_V1_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="cl-touch inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-sage-muted)] hover:text-[var(--brand-forest)] transition-colors"
            >
              <span>{translate(language, 'nav', 'github')}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </nav>

          <div className="hidden lg:flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
            {isSignedIn ? (
              <Link to={dashboardPath} className="ml-1">
                <Button size="sm">
                  {translate(language, 'nav', 'dashboard')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <Link to="/get-started" className="ml-1">
                <Button size="sm">
                  {translate(language, 'nav', 'getStarted')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
          </div>

          <div className="flex items-center gap-1.5 lg:hidden">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="cl-touch inline-flex items-center justify-center rounded-full bg-[var(--bg-sage-muted)] px-3 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 lg:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `cl-touch flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold ${
                      isActive
                        ? 'bg-[var(--bg-sage)] text-[var(--brand-forest)]'
                        : 'text-[var(--text-primary)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to="/map"
                onClick={() => setMobileMenuOpen(false)}
                className="cl-touch flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                {translate(language, 'nav', 'map')}
              </Link>
              <Link
                to="/innovations"
                onClick={() => setMobileMenuOpen(false)}
                className="cl-touch flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                {translate(language, 'nav', 'innovations')}
              </Link>
              <Link
                to="/support"
                onClick={() => setMobileMenuOpen(false)}
                className="cl-touch flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                {translate(language, 'nav', 'support')}
              </Link>
              <a
                href={CLEANLOOP_V2_REPO_URL || ORIGINAL_V1_REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="cl-touch flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <span>{CLEANLOOP_V2_REPO_URL ? 'GitHub (CleanLoop 2.0)' : 'GitHub (Original v1 Reference)'}</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
              <div className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <LanguageSwitcher compact />
                <Link
                  to={isSignedIn ? dashboardPath : '/get-started'}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Button size="sm">
                    {isSignedIn
                      ? translate(language, 'nav', 'dashboard')
                      : translate(language, 'nav', 'getStarted')}
                  </Button>
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="mt-16 border-t border-[var(--border-subtle)] bg-[var(--bg-sage-muted)]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 md:grid-cols-4">
            <div className="space-y-3 md:col-span-2">
              <CleanLoopLogo />
              <p className="max-w-md text-sm text-[var(--text-secondary)]">
                {translate(language, 'brand', 'tagline')} {translate(language, 'brand', 'mission')}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[var(--text-muted)]">
                <a
                  href={ORIGINAL_V1_REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline hover:text-[var(--brand-leaf)]"
                >
                  Original CleanLoop (v1) GitHub
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <span>·</span>
                <span>
                  {CLEANLOOP_V2_REPO_URL ? (
                    <a href={CLEANLOOP_V2_REPO_URL} target="_blank" rel="noreferrer" className="underline">
                      CleanLoop 2.0 GitHub
                    </a>
                  ) : (
                    'CleanLoop 2.0 GitHub repository link pending publication'
                  )}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Platform
              </h2>
              <ul className="space-y-2">
                <li>
                  <Link to="/how-it-works" className="hover:underline">
                    {translate(language, 'nav', 'howItWorks')}
                  </Link>
                </li>
                <li>
                  <Link to="/impact" className="hover:underline">
                    {translate(language, 'nav', 'impact')}
                  </Link>
                </li>
                <li>
                  <Link to="/map" className="hover:underline">
                    {translate(language, 'nav', 'map')}
                  </Link>
                </li>
                <li>
                  <Link to="/support" className="hover:underline">
                    {translate(language, 'nav', 'support')}
                  </Link>
                </li>
                <li>
                  <Link to="/innovations" className="hover:underline">
                    {translate(language, 'nav', 'innovations')}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2 text-sm">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Trust & Help
              </h2>
              <ul className="space-y-2">
                <li>
                  <Link to="/team" className="hover:underline">
                    {translate(language, 'nav', 'team')}
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="hover:underline">
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:underline">
                    Contact
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:underline">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/accessibility" className="hover:underline">
                    Accessibility
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:underline">
                    Terms of Use
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)]">
            <p>© 2026 CleanLoop 2.0 Contributors. Released under the MIT License.</p>
            <div className="flex items-center gap-3">
              <LanguageSwitcher compact />
              <Link to="/admin/login" className="hover:underline">
                Admin Access
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
