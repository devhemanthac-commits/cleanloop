import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, ShieldAlert, Upload } from 'lucide-react';
import { LANGUAGES, LANGUAGE_LABELS, type LanguageCode } from '@cleanloop/shared';
import { useApp } from '../../hooks/useAppContext';
import { apiFetch } from '../../lib/api';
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
              <Button type="submit" loading={saving}>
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

  const [collegeId, setCollegeId] = useState('');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ status: string }>('/api/membership/student/apply', {
        method: 'POST',
        body: JSON.stringify({
          collegeId,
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

        {latestMembership && (
          <Card variant="sage" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">{latestMembership.college_name}</h2>
              <StatusBadge status={latestMembership.status} />
            </div>
            {latestMembership.status === 'pending' && (
              <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <Clock className="h-4 w-4 text-[var(--accent-terracotta)]" aria-hidden="true" />
                Your request is awaiting approval by your college's NSS faculty coordinator. Meanwhile, you can still report waste as a Local Contributor.
              </p>
            )}
            {(latestMembership.status === 'rejected' || latestMembership.status === 'revoked') && (
              <Alert variant="danger" title={`Membership ${latestMembership.status}`}>
                {latestMembership.decision_reason || 'Contact your faculty coordinator for details.'}
              </Alert>
            )}
            <Link to="/app/contributor">
              <Button variant="outline" size="sm">Open Contributor Workspace</Button>
            </Link>
          </Card>
        )}

        {error && <Alert variant="danger">{error}</Alert>}

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="College / NSS Unit" htmlFor="stu-college" required>
              <Select
                id="stu-college"
                value={collegeId}
                onChange={(e) => setCollegeId(e.target.value)}
                required
              >
                <option value="">Choose a college unit...</option>
                {(collegesQuery.data?.colleges ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.nss_unit_code}) — {c.city}
                  </option>
                ))}
              </Select>
            </Field>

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

            <Button type="submit" loading={submitting}>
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
  const [collegeId, setCollegeId] = useState('');
  const [collegeName, setCollegeName] = useState('');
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
  if (session.user.role === 'faculty') {
    return <Navigate to="/app/faculty" replace />;
  }

  const latestApp = statusQuery.data?.facultyApplications?.[0];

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
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/membership/faculty/apply', {
        method: 'POST',
        body: JSON.stringify({
          collegeId: collegeId || undefined,
          collegeName,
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

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold">NSS Faculty Coordinator Verification</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Faculty coordinator accounts require explicit verification by a CleanLoop system administrator and apply strictly to your assigned college unit.
          </p>
        </div>

        {latestApp && (
          <Card variant="sage" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">{latestApp.college_name}</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {latestApp.position} · {latestApp.department}
                </p>
              </div>
              <StatusBadge status={latestApp.status} />
            </div>
            {latestApp.decision_reason && (
              <Alert
                variant={latestApp.status === 'rejected' || latestApp.status === 'revoked' ? 'danger' : 'info'}
              >
                {latestApp.decision_reason}
              </Alert>
            )}
            <Link to="/app/contributor">
              <Button variant="outline" size="sm">Continue using Contributor Workspace</Button>
            </Link>
          </Card>
        )}

        {success && (
          <Alert variant="success" title="Faculty application submitted">
            Your application is queued for CleanLoop administrator review.
          </Alert>
        )}
        {error && <Alert variant="danger">{error}</Alert>}

        {(!latestApp ||
          latestApp.status === 'rejected' ||
          latestApp.status === 'clarification_needed') && (
          <Card>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Existing Registered College (Optional)" htmlFor="fac-college-select">
                <Select
                  id="fac-college-select"
                  value={collegeId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setCollegeId(id);
                    const found = collegesQuery.data?.colleges.find((c) => c.id === id);
                    if (found) setCollegeName(found.name);
                  }}
                >
                  <option value="">Or enter a new college below...</option>
                  {(collegesQuery.data?.colleges ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.city})
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="College / Institution Name" htmlFor="fac-college-name" required>
                <Input
                  id="fac-college-name"
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  required
                />
              </Field>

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
                hint="Personal Gmail/Yahoo/Outlook emails are rejected for faculty verification."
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
                  <label className="cl-touch inline-flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] px-4 py-2 text-sm font-semibold cursor-pointer hover:bg-[var(--bg-sage-muted)]">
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
                  Do not upload sensitive identity documents like Aadhaar or bank details. Only institutional proof is needed.
                </span>
              </Alert>

              <Button type="submit" loading={submitting}>
                Submit Faculty Application
              </Button>
            </form>
          </Card>
        )}
      </div>
    </PublicLayout>
  );
}
