import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, Lock, ShieldAlert, Upload } from 'lucide-react';
import { LANGUAGES, LANGUAGE_LABELS, type LanguageCode } from '@cleanloop/shared';
import { useApp } from '../../hooks/useAppContext';
import { apiFetch } from '../../lib/api';
import { signOutEverywhere } from '../../lib/auth';
import { compressAndStripExif } from '../../lib/image';
import { PublicLayout, getDashboardPathForRole } from '../../components/layout/PublicLayout';
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui/primitives';

const OTHER_COLLEGE_OPTION = '__other__';

export function ContributorOnboardingPage() {
  const { session, refetchSession, language, setLanguage } = useApp();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(session?.user?.displayName || '');
  const [city, setCity] = useState(session?.user?.city || '');
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(language);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session?.authenticated || !session.user) {
    return <Navigate to="/auth/sign-in?intent=contributor" replace />;
  }
  if (session.user.role !== 'contributor') {
    return <Navigate to={getDashboardPathForRole(session.user.role)} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          city,
          language: selectedLang,
          privacyConsent: true,
        }),
      });
      setLanguage(selectedLang);
      await refetchSession();
      navigate('/app/contributor');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold">Welcome, Local Contributor</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Confirm how your display name appears in your account and choose your preferred language.
          </p>
        </div>

        {error && <Alert variant="danger">{error}</Alert>}

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Display Name" htmlFor="onb-name" required>
              <Input
                id="onb-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </Field>
            <Field label="City / Neighborhood (Optional)" htmlFor="onb-city">
              <Input
                id="onb-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Mysuru, Bengaluru"
              />
            </Field>
            <Field label="Preferred Language" htmlFor="onb-lang">
              <Select
                id="onb-lang"
                value={selectedLang}
                onChange={(e) => setSelectedLang(e.target.value as LanguageCode)}
              >
                {LANGUAGES.map((code) => (
                  <option key={code} value={code}>
                    {LANGUAGE_LABELS[code].name} ({LANGUAGE_LABELS[code].nativeName})
                  </option>
                ))}
              </Select>
            </Field>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button type="submit" loading={saving} disabled={displayName.trim().length < 2}>
                Continue to Contributor Workspace
              </Button>
              <Link to="/app/contributor">
                <Button variant="ghost">Skip for Now</Button>
              </Link>
            </div>
          </form>
        </Card>
      </div>
    </PublicLayout>
  );
}

interface CollegeOption {
  id: string;
  name: string;
  code: string;
  nss_unit_code: string;
  city: string;
  verifiedDomains: string[];
}

export function StudentOnboardingPage() {
  const { session, refetchSession } = useApp();
  const navigate = useNavigate();

  const [collegeSelection, setCollegeSelection] = useState('');
  const [customCollegeNote, setCustomCollegeNote] = useState('');
  const [studentUsn, setStudentUsn] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [nssUnit, setNssUnit] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const collegesQuery = useQuery({
    queryKey: ['colleges-public'],
    queryFn: () => apiFetch<{ colleges: CollegeOption[] }>('/api/membership/colleges'),
  });

  const statusQuery = useQuery({
    queryKey: ['membership-status'],
    queryFn: () =>
      apiFetch<{
        studentMemberships: Array<{
          id: string;
          college_name: string;
          status: string;
          decision_reason: string | null;
          enrollment_method: string;
        }>;
      }>('/api/membership/status'),
    enabled: Boolean(session?.authenticated),
  });

  if (!session?.authenticated || !session.user) {
    return <Navigate to="/auth/sign-in?intent=student" replace />;
  }
  if (session.user.role === 'student') {
    return <Navigate to="/app/student" replace />;
  }

  const latestMembership = statusQuery.data?.studentMemberships?.[0];
  const isOtherSelected = collegeSelection === OTHER_COLLEGE_OPTION;
  const isStudentApproved = (session.user.role as string) === 'student';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collegeSelection || isOtherSelected) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ status: string }>('/api/membership/student/apply', {
        method: 'POST',
        body: JSON.stringify({
          collegeId: collegeSelection,
          studentUsn,
          department,
          academicYear,
          nssUnit,
        }),
      });
      await refetchSession();
      await statusQuery.refetch();
      if (res.status === 'approved') {
        navigate('/app/student');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold">NSS Student Verification</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Signed in as <strong>{session.user.email}</strong>. Select your registered college NSS unit below.
          </p>
        </div>

        <Card variant="sage" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">
                {latestMembership ? latestMembership.college_name : 'NSS Student Dashboard Access'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {latestMembership
                  ? 'Membership status tracked below'
                  : 'Submit a membership request to unlock NSS student cleanups'}
              </p>
            </div>
            <StatusBadge status={latestMembership?.status || 'pending'} />
          </div>

          {latestMembership?.status === 'pending' && (
            <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              <Clock className="h-4 w-4 text-[var(--accent-terracotta)]" aria-hidden="true" />
              Your request is awaiting approval by your college&apos;s NSS faculty coordinator.
            </p>
          )}

          {(latestMembership?.status === 'rejected' || latestMembership?.status === 'revoked') && (
            <Alert variant="danger" title={`Membership ${latestMembership.status}`}>
              {latestMembership.decision_reason || 'Contact your faculty coordinator for details.'}
            </Alert>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              disabled={!isStudentApproved}
              onClick={() => navigate('/app/student')}
              title="Student dashboard unlocks after membership approval"
            >
              {!isStudentApproved && <Lock className="h-4 w-4" aria-hidden="true" />}
              Enter NSS Student Dashboard
            </Button>
            <Link to="/app/contributor">
              <Button variant="secondary" size="sm">Open Contributor Workspace</Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await signOutEverywhere();
                await refetchSession();
                navigate('/auth/sign-in');
              }}
            >
              Sign Out
            </Button>
          </div>
        </Card>

        {error && <Alert variant="danger">{error}</Alert>}

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="College / Institution" htmlFor="stu-college" required>
              <Select
                id="stu-college"
                value={collegeSelection}
                onChange={(e) => setCollegeSelection(e.target.value)}
                required
              >
                <option value="">Choose your college / institution...</option>
                {(collegesQuery.data?.colleges ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.nss_unit_code}) — {c.city}
                  </option>
                ))}
                <option value={OTHER_COLLEGE_OPTION}>Other (My college is not listed yet)</option>
              </Select>
            </Field>

            {isOtherSelected && (
              <div className="space-y-3">
                <Field
                  label="Enter College / Institution Name"
                  htmlFor="stu-custom-college"
                  hint="Ask your NSS Faculty Coordinator to apply first so your college unit is verified and listed."
                >
                  <Input
                    id="stu-custom-college"
                    value={customCollegeNote}
                    onChange={(e) => setCustomCollegeNote(e.target.value)}
                    placeholder="Type your college name..."
                  />
                </Field>
                <Alert variant="info">
                  Student enrollment requires an approved college unit. Have your NSS Faculty Coordinator apply on{' '}
                  <Link to="/onboarding/faculty" className="font-bold underline">
                    Faculty Onboarding
                  </Link>{' '}
                  or request onboarding via{' '}
                  <Link to="/contact" className="font-bold underline">
                    Contact
                  </Link>.
                </Alert>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Student ID / USN (Optional unless unit requires)" htmlFor="stu-usn">
                <Input
                  id="stu-usn"
                  value={studentUsn}
                  onChange={(e) => setStudentUsn(e.target.value)}
                  placeholder="e.g. 4VV23CS001"
                />
              </Field>
              <Field label="Department" htmlFor="stu-dept">
                <Input
                  id="stu-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Computer Science"
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Academic Year" htmlFor="stu-year">
                <Input
                  id="stu-year"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="e.g. 2nd Year"
                />
              </Field>
              <Field label="NSS Unit Code" htmlFor="stu-unit">
                <Input
                  id="stu-unit"
                  value={nssUnit}
                  onChange={(e) => setNssUnit(e.target.value)}
                  placeholder="e.g. Unit-A"
                />
              </Field>
            </div>

            <Button
              type="submit"
              loading={submitting}
              disabled={!collegeSelection || isOtherSelected}
            >
              Submit NSS Student Request
            </Button>
          </form>
        </Card>
      </div>
    </PublicLayout>
  );
}

export function FacultyOnboardingPage() {
  const { session, refetchSession } = useApp();
  const navigate = useNavigate();

  const [collegeSelection, setCollegeSelection] = useState('');
  const [customCollegeName, setCustomCollegeName] = useState('');
  const [department, setDepartment] = useState('');
  const [position, setPosition] = useState('NSS Program Officer');
  const [officialEmail, setOfficialEmail] = useState(session?.user?.email || '');
  const [verificationNote, setVerificationNote] = useState('');
  const [proofEvidenceId, setProofEvidenceId] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const collegesQuery = useQuery({
    queryKey: ['colleges-public'],
    queryFn: () => apiFetch<{ colleges: CollegeOption[] }>('/api/membership/colleges'),
  });

  const statusQuery = useQuery({
    queryKey: ['membership-status'],
    queryFn: () =>
      apiFetch<{
        facultyApplications: Array<{
          id: string;
          college_name: string;
          department: string;
          position: string;
          status: string;
          decision_reason: string | null;
        }>;
      }>('/api/membership/status'),
    enabled: Boolean(session?.authenticated),
  });

  if (!session?.authenticated || !session.user) {
    return <Navigate to="/auth/sign-in?intent=faculty" replace />;
  }

  const latestApp = statusQuery.data?.facultyApplications?.[0];
  const isFacultyApproved = session.user.role === 'faculty';
  const isOtherSelected = collegeSelection === OTHER_COLLEGE_OPTION;
  const selectedExistingCollege = collegesQuery.data?.colleges.find(
    (c) => c.id === collegeSelection
  );
  const resolvedCollegeName = isOtherSelected
    ? customCollegeName.trim()
    : selectedExistingCollege?.name || '';

  const handleProofUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingProof(true);
    setError(null);
    try {
      const clean = await compressAndStripExif(file);
      const fd = new FormData();
      fd.append('file', clean.file);
      fd.append('kind', 'faculty_proof');
      const res = await apiFetch<{ evidenceId: string }>('/api/media/upload', {
        method: 'POST',
        body: fd,
      });
      setProofEvidenceId(res.evidenceId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedCollegeName) {
      setError('Please select your college or choose Other to enter your college name.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/membership/faculty/apply', {
        method: 'POST',
        body: JSON.stringify({
          collegeId: !isOtherSelected && collegeSelection ? collegeSelection : undefined,
          collegeName: resolvedCollegeName,
          department,
          position,
          officialEmail,
          verificationProofEvidenceId: proofEvidenceId || undefined,
          verificationNote,
        }),
      });
      setSuccess(true);
      await refetchSession();
      await statusQuery.refetch();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const canResubmit =
    !latestApp ||
    latestApp.status === 'rejected' ||
    latestApp.status === 'clarification_needed';

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold">NSS Faculty Coordinator Verification</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Faculty coordinator access requires CleanLoop administrator approval and is scoped strictly to your assigned college unit.
          </p>
        </div>

        {/* Dedicated Status & Disabled Coordinator Dashboard Gate */}
        <Card variant="sage" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">
                {latestApp ? latestApp.college_name : 'NSS Coordinator Dashboard Access'}
              </h2>
              {latestApp ? (
                <p className="text-xs text-[var(--text-muted)]">
                  {latestApp.position} · {latestApp.department}
                </p>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Submit your verification application below first.
                </p>
              )}
            </div>
            <StatusBadge status={latestApp?.status || 'pending'} />
          </div>

          {!isFacultyApproved && (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Entering the NSS Coordinator Dashboard stays <strong>disabled</strong> until an administrator reviews and approves your institutional identity.
            </p>
          )}

          {latestApp?.decision_reason && (
            <Alert
              variant={
                latestApp.status === 'rejected' || latestApp.status === 'revoked'
                  ? 'danger'
                  : 'info'
              }
            >
              {latestApp.decision_reason}
            </Alert>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              disabled={!isFacultyApproved}
              onClick={() => navigate('/app/faculty')}
              title={
                isFacultyApproved
                  ? 'Enter NSS Coordinator Dashboard'
                  : 'Disabled until administrator approves your faculty coordinator application'
              }
            >
              {!isFacultyApproved && <Lock className="h-4 w-4" aria-hidden="true" />}
              Enter NSS Coordinator Dashboard
            </Button>
            <Link to="/app/contributor">
              <Button variant="secondary" size="sm">Continue using Contributor Workspace</Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await signOutEverywhere();
                await refetchSession();
                navigate('/auth/sign-in');
              }}
            >
              Sign Out
            </Button>
          </div>
        </Card>

        {success && (
          <Alert variant="success" title="Faculty application submitted">
            Your application is queued for CleanLoop administrator review.
          </Alert>
        )}
        {error && <Alert variant="danger">{error}</Alert>}

        {canResubmit && !isFacultyApproved && (
          <Card>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="College / Institution" htmlFor="fac-college-select" required>
                <Select
                  id="fac-college-select"
                  value={collegeSelection}
                  onChange={(e) => setCollegeSelection(e.target.value)}
                  required
                >
                  <option value="">Select your college or choose Other...</option>
                  {(collegesQuery.data?.colleges ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.city})
                    </option>
                  ))}
                  <option value={OTHER_COLLEGE_OPTION}>Other (Add new college / institution)</option>
                </Select>
              </Field>

              {isOtherSelected && (
                <Field label="Enter College / Institution Name" htmlFor="fac-college-name" required>
                  <Input
                    id="fac-college-name"
                    value={customCollegeName}
                    onChange={(e) => setCustomCollegeName(e.target.value)}
                    placeholder="Full official name of your college / university"
                    required
                  />
                </Field>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Department" htmlFor="fac-dept" required>
                  <Input
                    id="fac-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Official Position" htmlFor="fac-pos" required>
                  <Input
                    id="fac-pos"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    required
                  />
                </Field>
              </div>

              <Field
                label="Official Institutional Email"
                htmlFor="fac-email"
                hint="Must match your verified login email domain (personal Gmail/Yahoo/Outlook emails are rejected)."
                required
              >
                <Input
                  id="fac-email"
                  type="email"
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                  required
                />
              </Field>

              <Field
                label="Optional Institutional ID / Authorization Proof (Image)"
                htmlFor="fac-proof"
                hint="Stored privately in R2; reviewed only by CleanLoop admins."
              >
                <div className="flex flex-wrap items-center gap-3">
                  <label className="cl-touch inline-flex items-center gap-2 rounded-full bg-[var(--bg-sage-muted)] px-4 py-2 text-sm font-semibold cursor-pointer hover:bg-[var(--bg-sage)]">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>{uploadingProof ? 'Uploading...' : 'Upload Proof Image'}</span>
                    <input
                      id="fac-proof"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => handleProofUpload(e.target.files?.[0])}
                    />
                  </label>
                  {proofEvidenceId && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-leaf)]">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Proof attached privately
                    </span>
                  )}
                </div>
              </Field>

              <Field label="Verification Statement & NSS Unit Details" htmlFor="fac-note" required>
                <Textarea
                  id="fac-note"
                  value={verificationNote}
                  onChange={(e) => setVerificationNote(e.target.value)}
                  placeholder="Provide your NSS unit code, campus city, and official faculty verification details..."
                  required
                />
              </Field>

              <Alert variant="warning">
                <span className="inline-flex items-center gap-1.5 text-xs">
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Do not upload sensitive personal identity documents (such as Aadhaar or bank details). Only institutional proof is needed.
                </span>
              </Alert>

              <Button
                type="submit"
                loading={submitting}
                disabled={
                  !resolvedCollegeName ||
                  department.trim().length < 2 ||
                  position.trim().length < 2 ||
                  verificationNote.trim().length < 10 ||
                  uploadingProof
                }
              >
                Submit Faculty Application
              </Button>
            </form>
          </Card>
        )}
      </div>
    </PublicLayout>
  );
}
