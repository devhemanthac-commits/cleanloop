import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import type { UserRole } from '@cleanloop/shared';
import { AppContextProvider, useApp } from './hooks/useAppContext';
import { Skeleton } from './components/ui/primitives';

import { HomePage } from './pages/public/HomePage';
import { HowItWorksPage } from './pages/public/HowItWorksPage';
import { ImpactPage } from './pages/public/ImpactPage';
import { TeamPage } from './pages/public/TeamPage';
import { PublicMapPage } from './pages/public/PublicMapPage';
import { SupportPage } from './pages/public/SupportPage';
import { InnovationsPage } from './pages/public/InnovationsPage';
import { FaqPage } from './pages/public/FaqPage';
import { ContactPage } from './pages/public/ContactPage';
import { AccessibilityPage, PrivacyPage, TermsPage } from './pages/public/LegalPages';
import { NotFoundPage, OfflinePage } from './pages/public/FallbackPages';

import { GetStartedPage } from './pages/auth/GetStartedPage';
import { SignInPage } from './pages/auth/AuthPages';
import {
  ContributorOnboardingPage,
  FacultyOnboardingPage,
  StudentOnboardingPage,
} from './pages/auth/OnboardingPages';

// Lazy load authenticated workspace routes for fast initial mobile landing load
const ContributorDashboard = lazy(() =>
  import('./pages/contributor/ContributorDashboard').then((m) => ({
    default: m.ContributorDashboard,
  }))
);
const ReportWastePage = lazy(() =>
  import('./pages/contributor/ReportWastePage').then((m) => ({
    default: m.ReportWastePage,
  }))
);
const MyReportsPage = lazy(() =>
  import('./pages/contributor/MyReportsPage').then((m) => ({
    default: m.MyReportsPage,
  }))
);
const ReportDetailPage = lazy(() =>
  import('./pages/contributor/MyReportsPage').then((m) => ({
    default: m.ReportDetailPage,
  }))
);
const WorkspaceMapPage = lazy(() =>
  import('./pages/contributor/WorkspaceMapPage').then((m) => ({
    default: m.WorkspaceMapPage,
  }))
);
const SponsorPage = lazy(() =>
  import('./pages/contributor/SponsorPage').then((m) => ({
    default: m.SponsorPage,
  }))
);
const AccountPage = lazy(() =>
  import('./pages/contributor/AccountPage').then((m) => ({
    default: m.AccountPage,
  }))
);

const StudentDashboard = lazy(() =>
  import('./pages/student/StudentDashboard').then((m) => ({
    default: m.StudentDashboard,
  }))
);
const StudentProfilePage = lazy(() =>
  import('./pages/student/StudentProfilePage').then((m) => ({
    default: m.StudentProfilePage,
  }))
);
const StudentTeamPage = lazy(() =>
  import('./pages/student/StudentTeamPage').then((m) => ({
    default: m.StudentTeamPage,
  }))
);
const CleanupWorkPage = lazy(() =>
  import('./pages/student/CleanupWorkPage').then((m) => ({
    default: m.CleanupWorkPage,
  }))
);
const AssignmentDetailPage = lazy(() =>
  import('./pages/student/CleanupWorkPage').then((m) => ({
    default: m.AssignmentDetailPage,
  }))
);
const StudentInnovationsPage = lazy(() =>
  import('./pages/student/StudentInnovationsPage').then((m) => ({
    default: m.StudentInnovationsPage,
  }))
);
const StudentContributionsPage = lazy(() =>
  import('./pages/student/StudentContributionsPage').then((m) => ({
    default: m.StudentContributionsPage,
  }))
);

const FacultyDashboard = lazy(() =>
  import('./pages/faculty/FacultyDashboard').then((m) => ({
    default: m.FacultyDashboard,
  }))
);
const FacultyStudentsPage = lazy(() =>
  import('./pages/faculty/FacultyStudentsPage').then((m) => ({
    default: m.FacultyStudentsPage,
  }))
);
const FacultyTeamsPage = lazy(() =>
  import('./pages/faculty/FacultyTeamsPage').then((m) => ({
    default: m.FacultyTeamsPage,
  }))
);
const FacultyReportReviewPage = lazy(() =>
  import('./pages/faculty/FacultyReportReviewPage').then((m) => ({
    default: m.FacultyReportReviewPage,
  }))
);
const FacultyVerificationsPage = lazy(() =>
  import('./pages/faculty/FacultyVerificationsPage').then((m) => ({
    default: m.FacultyVerificationsPage,
  }))
);
const FacultyInnovationsPage = lazy(() =>
  import('./pages/faculty/FacultyInnovationsPage').then((m) => ({
    default: m.FacultyInnovationsPage,
  }))
);
const FacultyZonesBinsPage = lazy(() =>
  import('./pages/faculty/FacultyZonesBinsPage').then((m) => ({
    default: m.FacultyZonesBinsPage,
  }))
);
const FacultyAnalyticsPage = lazy(() =>
  import('./pages/faculty/FacultyAnalyticsPage').then((m) => ({
    default: m.FacultyAnalyticsPage,
  }))
);

const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminPagesA').then((m) => ({ default: m.AdminDashboard }))
);
const AdminFacultyAppsPage = lazy(() =>
  import('./pages/admin/AdminPagesA').then((m) => ({ default: m.AdminFacultyAppsPage }))
);
const AdminCollegesPage = lazy(() =>
  import('./pages/admin/AdminPagesA').then((m) => ({ default: m.AdminCollegesPage }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminPagesA').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminPagesA').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminSponsorshipsPage = lazy(() =>
  import('./pages/admin/AdminPagesB').then((m) => ({ default: m.AdminSponsorshipsPage }))
);
const AdminInnovationsPage = lazy(() =>
  import('./pages/admin/AdminPagesB').then((m) => ({ default: m.AdminInnovationsPage }))
);
const AdminAuditPage = lazy(() =>
  import('./pages/admin/AdminPagesB').then((m) => ({ default: m.AdminAuditPage }))
);
const AdminPrivacyPage = lazy(() =>
  import('./pages/admin/AdminPagesB').then((m) => ({ default: m.AdminPrivacyPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteLoadingFallback() {
  return (
    <div className="mx-auto max-w-5xl p-6 space-y-4">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-48 w-full rounded-[24px]" />
    </div>
  );
}

function RequireRoleRoute({
  allowedRoles,
  loginPath = '/auth/sign-in',
  children,
}: {
  allowedRoles: readonly UserRole[];
  loginPath?: string;
  children: React.ReactNode;
}) {
  const { session, isLoadingSession } = useApp();

  if (isLoadingSession) {
    return <RouteLoadingFallback />;
  }
  if (!session?.authenticated || !session.user) {
    return <Navigate to={loginPath} replace />;
  }
  if (!allowedRoles.includes(session.user.role)) {
    // Route safely back to user's own authorized home if attempting unauthorized URL access
    const fallback =
      session.user.role === 'student'
        ? '/app/student'
        : session.user.role === 'faculty'
          ? '/app/faculty'
          : session.user.role === 'admin'
            ? '/admin'
            : '/app/contributor';
    return <Navigate to={fallback} replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContextProvider>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<HomePage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/impact" element={<ImpactPage />} />
                <Route path="/team" element={<TeamPage />} />
                <Route path="/map" element={<PublicMapPage />} />
                <Route path="/support" element={<SupportPage />} />
                <Route path="/innovations" element={<InnovationsPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/accessibility" element={<AccessibilityPage />} />
                <Route path="/offline" element={<OfflinePage />} />

                {/* Auth & Onboarding */}
                <Route path="/get-started" element={<GetStartedPage />} />
                <Route path="/auth/sign-in" element={<SignInPage />} />
                <Route path="/auth/sign-up" element={<SignInPage />} />
                <Route path="/auth/verify-email" element={<SignInPage />} />
                <Route path="/auth/reset-password" element={<SignInPage />} />
                <Route path="/onboarding/contributor" element={<ContributorOnboardingPage />} />
                <Route path="/onboarding/student" element={<StudentOnboardingPage />} />
                <Route path="/onboarding/faculty" element={<FacultyOnboardingPage />} />
                <Route path="/admin/login" element={<SignInPage adminMode />} />

                {/* Shared Contributor Capabilities (Accessible to all authenticated roles) */}
                <Route
                  path="/app/contributor"
                  element={
                    <RequireRoleRoute allowedRoles={['contributor', 'student', 'faculty', 'admin']}>
                      <ContributorDashboard />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/report"
                  element={
                    <RequireRoleRoute allowedRoles={['contributor', 'student', 'faculty', 'admin']}>
                      <ReportWastePage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/reports"
                  element={
                    <RequireRoleRoute allowedRoles={['contributor', 'student', 'faculty', 'admin']}>
                      <MyReportsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/reports/:id"
                  element={
                    <RequireRoleRoute allowedRoles={['contributor', 'student', 'faculty', 'admin']}>
                      <ReportDetailPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/map"
                  element={
                    <RequireRoleRoute allowedRoles={['contributor', 'student', 'faculty', 'admin']}>
                      <WorkspaceMapPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/sponsor"
                  element={
                    <RequireRoleRoute allowedRoles={['contributor', 'student', 'faculty', 'admin']}>
                      <SponsorPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/account"
                  element={
                    <RequireRoleRoute allowedRoles={['contributor', 'student', 'faculty', 'admin']}>
                      <AccountPage />
                    </RequireRoleRoute>
                  }
                />

                {/* NSS Student Workspace */}
                <Route
                  path="/app/student"
                  element={
                    <RequireRoleRoute allowedRoles={['student']}>
                      <StudentDashboard />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/student/profile"
                  element={
                    <RequireRoleRoute allowedRoles={['student']}>
                      <StudentProfilePage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/student/team"
                  element={
                    <RequireRoleRoute allowedRoles={['student']}>
                      <StudentTeamPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/student/work"
                  element={
                    <RequireRoleRoute allowedRoles={['student']}>
                      <CleanupWorkPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/student/work/:id"
                  element={
                    <RequireRoleRoute allowedRoles={['student']}>
                      <AssignmentDetailPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/student/innovations"
                  element={
                    <RequireRoleRoute allowedRoles={['student']}>
                      <StudentInnovationsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/student/contributions"
                  element={
                    <RequireRoleRoute allowedRoles={['student']}>
                      <StudentContributionsPage />
                    </RequireRoleRoute>
                  }
                />

                {/* NSS Faculty Coordinator Workspace */}
                <Route
                  path="/app/faculty"
                  element={
                    <RequireRoleRoute allowedRoles={['faculty']}>
                      <FacultyDashboard />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/faculty/students"
                  element={
                    <RequireRoleRoute allowedRoles={['faculty']}>
                      <FacultyStudentsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/faculty/teams"
                  element={
                    <RequireRoleRoute allowedRoles={['faculty']}>
                      <FacultyTeamsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/faculty/reports"
                  element={
                    <RequireRoleRoute allowedRoles={['faculty']}>
                      <FacultyReportReviewPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/faculty/verifications"
                  element={
                    <RequireRoleRoute allowedRoles={['faculty']}>
                      <FacultyVerificationsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/faculty/innovations"
                  element={
                    <RequireRoleRoute allowedRoles={['faculty']}>
                      <FacultyInnovationsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/faculty/zones-bins"
                  element={
                    <RequireRoleRoute allowedRoles={['faculty']}>
                      <FacultyZonesBinsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/app/faculty/analytics"
                  element={
                    <RequireRoleRoute allowedRoles={['faculty']}>
                      <FacultyAnalyticsPage />
                    </RequireRoleRoute>
                  }
                />

                {/* Administrator Control Panel */}
                <Route
                  path="/admin"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminDashboard />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/admin/faculty-applications"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminFacultyAppsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/admin/colleges"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminCollegesPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminUsersPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/admin/reports"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminReportsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/admin/sponsorships"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminSponsorshipsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/admin/innovations"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminInnovationsPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/admin/audit"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminAuditPage />
                    </RequireRoleRoute>
                  }
                />
                <Route
                  path="/admin/privacy"
                  element={
                    <RequireRoleRoute allowedRoles={['admin']} loginPath="/admin/login">
                      <AdminPrivacyPage />
                    </RequireRoleRoute>
                  }
                />

                {/* Catch-all 404 */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </MotionConfig>
      </AppContextProvider>
    </QueryClientProvider>
  );
}
export default App;
