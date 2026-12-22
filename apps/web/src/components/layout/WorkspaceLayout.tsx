import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Camera,
  CheckSquare,
  ClipboardList,
  Compass,
  FileCheck2,
  FolderKanban,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Map as MapIcon,
  Menu,
  MoreHorizontal,
  Shield,
  ShieldAlert,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import { signOutEverywhere } from '../../lib/auth';
import {
  CleanLoopLogo,
  GlobalStatusBanners,
  LanguageSwitcher,
  ThemeToggle,
} from '../common/CommonControls';
import { Button } from '../ui/primitives';

export interface NavEntry {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

export function WorkspaceLayout({
  children,
  title,
  mode,
}: {
  children: React.ReactNode;
  title?: string;
  mode: 'contributor' | 'student' | 'faculty' | 'admin';
}) {
  const { session, refetchSession, language, translate } = useApp();
  const navigate = useNavigate();
  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);

  const user = session?.user;

  const contributorNav: NavEntry[] = [
    { to: '/app/contributor', label: translate(language, 'nav', 'dashboard'), icon: LayoutDashboard, end: true },
    { to: '/app/report', label: translate(language, 'nav', 'reportWaste'), icon: Camera },
    { to: '/app/map', label: translate(language, 'nav', 'map'), icon: MapIcon },
    { to: '/app/sponsor', label: translate(language, 'nav', 'sponsor'), icon: HeartHandshake },
    { to: '/app/reports', label: translate(language, 'nav', 'myReports'), icon: ClipboardList },
    { to: '/app/account', label: translate(language, 'nav', 'account'), icon: User },
  ];

  const studentNav: NavEntry[] = [
    { to: '/app/student', label: 'Student Home', icon: LayoutDashboard, end: true },
    { to: '/app/report', label: translate(language, 'nav', 'reportWaste'), icon: Camera },
    { to: '/app/student/work', label: 'Cleanup Work', icon: CheckSquare },
    { to: '/app/student/team', label: 'My Team', icon: Users },
    { to: '/app/student/innovations', label: 'Innovations', icon: Lightbulb },
    { to: '/app/student/contributions', label: 'Contributions', icon: Award },
    { to: '/app/student/profile', label: 'NSS Profile', icon: GraduationCap },
    { to: '/app/reports', label: translate(language, 'nav', 'myReports'), icon: ClipboardList },
    { to: '/app/map', label: translate(language, 'nav', 'map'), icon: MapIcon },
    { to: '/app/sponsor', label: translate(language, 'nav', 'sponsor'), icon: HeartHandshake },
    { to: '/app/account', label: translate(language, 'nav', 'account'), icon: User },
  ];

  const facultyNav: NavEntry[] = [
    { to: '/app/faculty', label: 'Faculty Home', icon: LayoutDashboard, end: true },
    { to: '/app/faculty/reports', label: 'Report Review', icon: FileCheck2 },
    { to: '/app/faculty/verifications', label: 'Cleanup Verify', icon: CheckSquare },
    { to: '/app/faculty/students', label: 'Students & Domains', icon: GraduationCap },
    { to: '/app/faculty/teams', label: 'Teams', icon: Users },
    { to: '/app/faculty/innovations', label: 'Innovations', icon: Lightbulb },
    { to: '/app/faculty/zones-bins', label: 'Zones & Bins', icon: Trash2 },
    { to: '/app/faculty/analytics', label: 'Impact Analytics', icon: BarChart3 },
    { to: '/app/report', label: translate(language, 'nav', 'reportWaste'), icon: Camera },
    { to: '/app/map', label: translate(language, 'nav', 'map'), icon: MapIcon },
    { to: '/app/reports', label: translate(language, 'nav', 'myReports'), icon: ClipboardList },
    { to: '/app/sponsor', label: translate(language, 'nav', 'sponsor'), icon: HeartHandshake },
    { to: '/app/account', label: translate(language, 'nav', 'account'), icon: User },
  ];

  const adminNav: NavEntry[] = [
    { to: '/admin', label: 'Overview', icon: Shield, end: true },
    { to: '/admin/faculty-applications', label: 'Faculty Apps', icon: GraduationCap },
    { to: '/admin/colleges', label: 'Colleges & Domains', icon: Compass },
    { to: '/admin/users', label: 'Users & Roles', icon: Users },
    { to: '/admin/reports', label: 'Global Reports', icon: FolderKanban },
    { to: '/admin/sponsorships', label: 'Sponsors & Volunteers', icon: HeartHandshake },
    { to: '/admin/innovations', label: 'Innovations', icon: Lightbulb },
    { to: '/admin/audit', label: 'Audit Logs', icon: ShieldAlert },
    { to: '/admin/privacy', label: 'Privacy & Settings', icon: User },
  ];

  const navItems =
    mode === 'admin'
      ? adminNav
      : mode === 'faculty'
        ? facultyNav
        : mode === 'student'
          ? studentNav
          : contributorNav;

  const primaryMobileTabs = navItems.slice(0, 4);

  const handleSignOut = async () => {
    await signOutEverywhere();
    await refetchSession();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen flex-col">
      <GlobalStatusBanners />

      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
            <Link to="/">
              <CleanLoopLogo />
            </Link>
          </div>

          {user && (
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-sage-muted)]/60 px-5 py-3.5">
              <p className="truncate text-sm font-bold text-[var(--brand-forest)]">
                {user.displayName}
              </p>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {translate(language, 'roles', user.role)} · {user.email}
              </p>
            </div>
          )}

          <nav aria-label="Workspace navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `cl-touch flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-[var(--brand-forest)] text-white dark:text-[#0C1B14]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-sage-muted)]'
                    }`
                  }
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="space-y-3 border-t border-[var(--border-subtle)] p-4">
            <div className="flex items-center justify-between gap-2">
              <LanguageSwitcher compact />
              <ThemeToggle />
            </div>
            <Button variant="outline" size="sm" className="w-full" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {translate(language, 'nav', 'signOut')}
            </Button>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92 px-4 py-3 backdrop-blur-md lg:px-8">
            <div className="flex items-center gap-3">
              <Link to="/" className="lg:hidden">
                <CleanLoopLogo />
              </Link>
              {title && (
                <p className="hidden text-lg font-extrabold text-[var(--brand-forest)] lg:block">
                  {title}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden sm:block lg:hidden">
                <LanguageSwitcher compact />
              </div>
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setMoreDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="cl-touch inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          </header>

          <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md lg:hidden"
      >
        {primaryMobileTabs.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold ${
                  isActive ? 'text-[var(--brand-leaf)]' : 'text-[var(--text-muted)]'
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreDrawerOpen(true)}
          className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold text-[var(--text-muted)] cursor-pointer"
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          <span>{translate(language, 'nav', 'more')}</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {moreDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace menu"
        >
          <div className="flex h-full w-80 max-w-[85vw] flex-col bg-[var(--bg-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <CleanLoopLogo />
              <button
                type="button"
                onClick={() => setMoreDrawerOpen(false)}
                aria-label="Close drawer"
                className="cl-touch inline-flex items-center justify-center rounded-xl"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {user && (
              <div className="my-3 rounded-2xl bg-[var(--bg-sage-muted)] p-3 text-xs">
                <p className="font-bold text-[var(--brand-forest)]">{user.displayName}</p>
                <p className="text-[var(--text-muted)]">{translate(language, 'roles', user.role)}</p>
              </div>
            )}

            <nav className="flex-1 space-y-1 overflow-y-auto py-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMoreDrawerOpen(false)}
                    className={({ isActive }) =>
                      `cl-touch flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold ${
                        isActive
                          ? 'bg-[var(--brand-forest)] text-white dark:text-[#0C1B14]'
                          : 'text-[var(--text-primary)]'
                      }`
                    }
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <LanguageSwitcher compact />
              <Button variant="outline" className="w-full" onClick={handleSignOut}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {translate(language, 'nav', 'signOut')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
