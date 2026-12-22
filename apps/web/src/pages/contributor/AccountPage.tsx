import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { LANGUAGES, LANGUAGE_LABELS, type LanguageCode } from '@cleanloop/shared';
import { useApp } from '../../hooks/useAppContext';
import { apiFetch } from '../../lib/api';
import { signOutEverywhere } from '../../lib/auth';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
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

export function AccountPage() {
  const { session, refetchSession, language, setLanguage, theme, setTheme } = useApp();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(session?.user?.displayName || '');
  const [city, setCity] = useState(session?.user?.city || '');
  const [reportUpdates, setReportUpdates] = useState(true);
  const [teamUpdates, setTeamUpdates] = useState(true);
  const [delReason, setDelReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ['my-profile'],
    queryFn: () =>
      apiFetch<{
        profile: {
          display_name: string;
          city: string;
          notificationPrefs: { reportUpdates: boolean; teamUpdates: boolean; communityDigest: boolean };
        };
      }>('/api/profile'),
  });

  const membershipQuery = useQuery({
    queryKey: ['membership-status-account'],
    queryFn: () =>
      apiFetch<{
        studentMemberships: Array<{ id: string; college_name: string; status: string; decision_reason: string | null }>;
        facultyApplications: Array<{ id: string; college_name: string; status: string; decision_reason: string | null }>;
      }>('/api/membership/status'),
  });

  useEffect(() => {
    if (profileQuery.data?.profile) {
      setDisplayName(profileQuery.data.profile.display_name);
      setCity(profileQuery.data.profile.city);
      setReportUpdates(profileQuery.data.profile.notificationPrefs.reportUpdates);
      setTeamUpdates(profileQuery.data.profile.notificationPrefs.teamUpdates);
    }
  }, [profileQuery.data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          city,
          language,
          theme,
          notificationPrefs: { reportUpdates, teamUpdates, communityDigest: false },
        }),
      });
      await refetchSession();
      setMsg('Account preferences updated.');
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const downloadExport = async () => {
    const data = await apiFetch<Record<string, unknown>>('/api/profile/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cleanloop-my-data.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const requestDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/api/profile/deletion-request', {
        method: 'POST',
        body: JSON.stringify({ reason: delReason }),
      });
      setDelReason('');
      setMsg('Data deletion request submitted to administrators.');
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  const handleSignOutAll = async () => {
    await apiFetch('/api/session/revoke-all', { method: 'POST' });
    await signOutEverywhere();
    await refetchSession();
    navigate('/');
  };

  return (
    <RoleAwareWorkspace title="My Account">
      <div className="mx-auto max-w-4xl space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        <Card className="space-y-4">
          <h2 className="text-xl font-bold">Profile & Preferences</h2>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Display Name" htmlFor="acc-name" required>
                <Input
                  id="acc-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </Field>
              <Field label="City / Area" htmlFor="acc-city">
                <Input id="acc-city" value={city} onChange={(e) => setCity(e.target.value)} />
              </Field>
              <Field label="Language" htmlFor="acc-lang">
                <Select
                  id="acc-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                >
                  {LANGUAGES.map((c) => (
                    <option key={c} value={c}>
                      {LANGUAGE_LABELS[c].name} ({LANGUAGE_LABELS[c].nativeName})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Theme" htmlFor="acc-theme">
                <Select
                  id="acc-theme"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'system')}
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System default</option>
                </Select>
              </Field>
            </div>

            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reportUpdates}
                  onChange={(e) => setReportUpdates(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand-leaf)]"
                />
                <span>Report status notifications</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={teamUpdates}
                  onChange={(e) => setTeamUpdates(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand-leaf)]"
                />
                <span>NSS team & cleanup updates</span>
              </label>
            </div>

            <Button type="submit" loading={saving}>
              Save Account Settings
            </Button>
          </form>
        </Card>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Role & Membership Tracking</h2>
            <div className="flex gap-2">
              {session?.user?.role === 'contributor' && (
                <>
                  <Link to="/onboarding/student">
                    <Button size="sm" variant="outline">Apply as NSS Student</Button>
                  </Link>
                  <Link to="/onboarding/faculty">
                    <Button size="sm" variant="outline">Apply as NSS Faculty</Button>
                  </Link>
                </>
              )}
            </div>
          </div>

          <p className="text-sm">
            Active Server Role: <strong className="capitalize">{session?.user?.role}</strong> ({session?.user?.email})
          </p>

          {(membershipQuery.data?.studentMemberships ?? []).map((m) => {
            const approved = m.status === 'approved' && session?.user?.role === 'student';
            return (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-sage-muted)] p-3.5 text-sm"
              >
                <div>
                  <p className="font-bold">NSS Student — {m.college_name}</p>
                  {m.decision_reason && <p className="text-xs text-[var(--text-muted)]">{m.decision_reason}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={m.status} />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!approved}
                    onClick={() => navigate('/app/student')}
                  >
                    {!approved && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                    Enter Student Dashboard
                  </Button>
                </div>
              </div>
            );
          })}

          {(membershipQuery.data?.facultyApplications ?? []).map((f) => {
            const approved = f.status === 'approved' && session?.user?.role === 'faculty';
            return (
              <div
                key={f.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-sage-muted)] p-3.5 text-sm"
              >
                <div>
                  <p className="font-bold">NSS Faculty Coordinator — {f.college_name}</p>
                  {f.decision_reason && <p className="text-xs text-[var(--text-muted)]">{f.decision_reason}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={f.status} />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!approved}
                    onClick={() => navigate('/app/faculty')}
                  >
                    {!approved && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                    Enter NSS Coordinator Dashboard
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-xl font-bold">Privacy, Sessions & Data Controls</h2>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={downloadExport}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download My Data (JSON)
            </Button>
            <Button variant="outline" onClick={handleSignOutAll}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out Everywhere
            </Button>
          </div>

          <form onSubmit={requestDeletion} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <Field
              label="Request Account / Data Deletion"
              htmlFor="del-reason"
              hint="Administrators review deletion requests according to evidence retention rules."
            >
              <Textarea
                id="del-reason"
                value={delReason}
                onChange={(e) => setDelReason(e.target.value)}
                placeholder="Reason for data deletion request..."
                required
              />
            </Field>
            <Button type="submit" variant="danger" size="sm">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Submit Deletion Request
            </Button>
          </form>
        </Card>
      </div>
    </RoleAwareWorkspace>
  );
}
