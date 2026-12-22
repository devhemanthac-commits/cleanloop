import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { PrivateMediaImage } from '../../components/common/CommonControls';
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  Field,
  Input,
  Select,
  StatusBadge,
} from '../../components/ui/primitives';

export function AdminDashboard() {
  const query = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () =>
      apiFetch<{
        counts: {
          pendingFacultyApps: number;
          unverifiedDomains: number;
          unassignedQueuedReports: number;
          pendingSponsorships: number;
          pendingPrivacyRequests: number;
          totalAuditEvents: number;
        };
        environment: string;
        mfaRequiredForAdmin: boolean;
      }>('/api/admin/overview'),
  });

  const c = query.data?.counts;

  return (
    <RoleAwareWorkspace title="Admin Control Panel" forcedMode="admin">
      <div className="space-y-6">
        <Card variant="sage" className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--brand-leaf)]">
              <Shield className="h-4 w-4" aria-hidden="true" />
              System Administration ({query.data?.environment || 'local'})
            </p>
            <h2 className="text-2xl font-extrabold">CleanLoop Governance & Moderation</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Admin MFA enforcement: {query.data?.mfaRequiredForAdmin ? 'Required' : 'Optional in local dev'} · Every privilege change is recorded in the immutable audit log.
            </p>
          </div>
          <Link to="/admin/audit">
            <Button variant="outline" size="sm">View Audit Logs</Button>
          </Link>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: 'Pending Faculty Applications', value: c?.pendingFacultyApps ?? 0, to: '/admin/faculty-applications' },
            { label: 'Unverified College Domains', value: c?.unverifiedDomains ?? 0, to: '/admin/colleges' },
            { label: 'Unassigned Queued Reports', value: c?.unassignedQueuedReports ?? 0, to: '/admin/reports' },
            { label: 'Pending Sponsor / Bin Requests', value: c?.pendingSponsorships ?? 0, to: '/admin/sponsorships' },
            { label: 'Open Privacy Requests', value: c?.pendingPrivacyRequests ?? 0, to: '/admin/privacy' },
            { label: 'Total Audit Events', value: c?.totalAuditEvents ?? 0, to: '/admin/audit' },
          ].map((stat) => (
            <Link key={stat.label} to={stat.to}>
              <Card className="hover:bg-[var(--bg-sage-muted)] transition-colors">
                <p className="text-3xl font-extrabold">{stat.value}</p>
                <p className="mt-1 text-xs font-semibold text-[var(--text-muted)]">{stat.label}</p>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </RoleAwareWorkspace>
  );
}

export function AdminFacultyAppsPage() {
  const queryClient = useQueryClient();
  const [reasonMap, setReasonMap] = useState<Record<string, string>>({});
  const [collegeMap, setCollegeMap] = useState<Record<string, string>>({});
  const [newCollegeCity, setNewCollegeCity] = useState('Mysuru');
  const [newCollegeState, setNewCollegeState] = useState('Karnataka');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);

  const appsQuery = useQuery({
    queryKey: ['admin-faculty-apps'],
    queryFn: () =>
      apiFetch<{
        applications: Array<{
          id: string;
          display_name: string;
          account_email: string;
          official_email: string;
          official_domain: string;
          college_id: string | null;
          college_name: string;
          department: string;
          position: string;
          verification_note: string;
          status: string;
          decision_reason: string | null;
          proofUrl: string | null;
        }>;
      }>('/api/admin/faculty-applications'),
  });

  const collegesQuery = useQuery({
    queryKey: ['admin-colleges-for-apps'],
    queryFn: () =>
      apiFetch<{ colleges: Array<{ id: string; name: string }> }>('/api/admin/colleges'),
  });

  const decide = async (
    appId: string,
    decision: 'approve' | 'reject' | 'clarification_needed' | 'revoke',
    app?: { college_name: string; college_id: string | null }
  ) => {
    setErr(null);
    setMsg(null);
    try {
      const selectedCollegeId = collegeMap[appId] || app?.college_id || undefined;
      await apiFetch(`/api/admin/faculty-applications/${appId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          reason: reasonMap[appId] || `Admin decision: ${decision}`,
          collegeId: selectedCollegeId,
          createCollege:
            decision === 'approve' && !selectedCollegeId && app
              ? {
                  name: app.college_name,
                  code: app.college_name.replace(/[^A-Za-z0-9]/g, '').slice(0, 8) || 'UNIT',
                  nssUnitCode: `NSS-${Date.now().toString().slice(-4)}`,
                  city: newCollegeCity,
                  state: newCollegeState,
                }
              : undefined,
        }),
      });
      setMsg(`Faculty application updated (${decision}).`);
      setConfirmRevokeId(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-faculty-apps'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  return (
    <RoleAwareWorkspace title="Faculty Applications" forcedMode="admin">
      <div className="space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        <div className="space-y-4">
          {(appsQuery.data?.applications ?? []).map((app) => (
            <Card key={app.id} className="grid gap-5 md:grid-cols-12">
              <div className="md:col-span-4">
                <PrivateMediaImage src={app.proofUrl} alt={`Verification proof for ${app.display_name}`} />
              </div>
              <div className="space-y-3 md:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold">{app.display_name}</h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      {app.official_email} (domain: {app.official_domain}) · Account: {app.account_email}
                    </p>
                  </div>
                  <StatusBadge status={app.status} />
                </div>
                <p className="text-sm font-semibold">
                  {app.college_name} — {app.position} ({app.department})
                </p>
                <p className="text-xs text-[var(--text-secondary)]">{app.verification_note}</p>

                <div className="grid gap-2 sm:grid-cols-2">
                  <Select
                    aria-label={`Assign college unit for ${app.display_name}`}
                    value={collegeMap[app.id] ?? app.college_id ?? ''}
                    onChange={(e) => setCollegeMap((p) => ({ ...p, [app.id]: e.target.value }))}
                  >
                    <option value="">Create new college unit on approval</option>
                    {(collegesQuery.data?.colleges ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    aria-label={`Decision reason for ${app.display_name}`}
                    placeholder="Verification reason / audit note..."
                    value={reasonMap[app.id] || ''}
                    onChange={(e) => setReasonMap((p) => ({ ...p, [app.id]: e.target.value }))}
                  />
                </div>

                {!collegeMap[app.id] && !app.college_id && app.status !== 'approved' && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      aria-label="New college city"
                      value={newCollegeCity}
                      onChange={(e) => setNewCollegeCity(e.target.value)}
                      placeholder="City"
                    />
                    <Input
                      aria-label="New college state"
                      value={newCollegeState}
                      onChange={(e) => setNewCollegeState(e.target.value)}
                      placeholder="State"
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {app.status !== 'approved' && (
                    <>
                      <Button size="sm" onClick={() => decide(app.id, 'approve', app)}>
                        Approve Faculty
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => decide(app.id, 'clarification_needed')}
                      >
                        Request Clarification
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => decide(app.id, 'reject')}>
                        Reject
                      </Button>
                    </>
                  )}
                  {app.status === 'approved' && (
                    <Button size="sm" variant="danger" onClick={() => setConfirmRevokeId(app.id)}>
                      Revoke Faculty Access
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>

        <ConfirmDialog
          open={Boolean(confirmRevokeId)}
          title="Revoke Faculty Access"
          description="This immediately removes faculty privileges and revokes active sessions for this user."
          confirmLabel="Confirm Revoke"
          variant="danger"
          onConfirm={() => confirmRevokeId && decide(confirmRevokeId, 'revoke')}
          onCancel={() => setConfirmRevokeId(null)}
        />
      </div>
    </RoleAwareWorkspace>
  );
}

export function AdminCollegesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [nssUnitCode, setNssUnitCode] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [initialDomain, setInitialDomain] = useState('');
  const [verifyDomain, setVerifyDomain] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['admin-colleges'],
    queryFn: () =>
      apiFetch<{
        colleges: Array<{ id: string; name: string; code: string; nss_unit_code: string; city: string; state: string }>;
        domains: Array<{
          id: string;
          domain: string;
          college_name: string;
          verified: number;
          auto_enroll_students: number;
        }>;
      }>('/api/admin/colleges'),
  });

  const createCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/api/admin/colleges', {
        method: 'POST',
        body: JSON.stringify({
          name,
          code,
          nssUnitCode,
          city,
          state,
          initialDomain: initialDomain || undefined,
          verifyInitialDomain: verifyDomain,
        }),
      });
      setName('');
      setCode('');
      setNssUnitCode('');
      setCity('');
      setState('');
      setInitialDomain('');
      setMsg('College unit created.');
      await queryClient.invalidateQueries({ queryKey: ['admin-colleges'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  const toggleDomainVerify = async (domainId: string, verified: boolean) => {
    setErr(null);
    try {
      await apiFetch(`/api/admin/domains/${domainId}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          verified,
          reason: verified ? 'Verified by system administrator' : 'Verification revoked by admin',
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-colleges'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  return (
    <RoleAwareWorkspace title="Colleges & Verified Domains" forcedMode="admin">
      <div className="space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        <Card className="space-y-4">
          <h2 className="text-lg font-bold">Onboard College & NSS Unit</h2>
          <form onSubmit={createCollege} className="grid gap-3 sm:grid-cols-3">
            <Field label="College Name" htmlFor="adm-col-name" required>
              <Input id="adm-col-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field label="Short Code" htmlFor="adm-col-code" required>
              <Input id="adm-col-code" value={code} onChange={(e) => setCode(e.target.value)} required />
            </Field>
            <Field label="NSS Unit Code" htmlFor="adm-col-nss" required>
              <Input id="adm-col-nss" value={nssUnitCode} onChange={(e) => setNssUnitCode(e.target.value)} required />
            </Field>
            <Field label="City" htmlFor="adm-col-city" required>
              <Input id="adm-col-city" value={city} onChange={(e) => setCity(e.target.value)} required />
            </Field>
            <Field label="State" htmlFor="adm-col-state" required>
              <Input id="adm-col-state" value={state} onChange={(e) => setState(e.target.value)} required />
            </Field>
            <Field label="Institutional Domain (Optional)" htmlFor="adm-col-dom">
              <Input
                id="adm-col-dom"
                value={initialDomain}
                onChange={(e) => setInitialDomain(e.target.value)}
                placeholder="college.ac.in"
              />
            </Field>
            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifyDomain}
                  onChange={(e) => setVerifyDomain(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand-leaf)]"
                />
                <span>Mark initial domain verified immediately</span>
              </label>
              <Button type="submit">Create College Unit</Button>
            </div>
          </form>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-lg font-bold">Institutional Email Domains</h3>
          {(query.data?.domains ?? []).map((d) => (
            <div
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] p-3.5 text-sm"
            >
              <div>
                <span className="font-bold">{d.domain}</span> — {d.college_name}
                <p className="text-xs text-[var(--text-muted)]">
                  Auto-enroll setting: {d.auto_enroll_students === 1 ? 'Enabled by faculty' : 'Off'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={d.verified === 1 ? 'verified' : 'pending'} />
                <Button
                  size="sm"
                  variant={d.verified === 1 ? 'danger' : 'primary'}
                  onClick={() => toggleDomainVerify(d.id, d.verified !== 1)}
                >
                  {d.verified === 1 ? 'Revoke Verification' : 'Verify Domain'}
                </Button>
              </div>
            </div>
          ))}
        </Card>
      </div>
    </RoleAwareWorkspace>
  );
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [confirmAction, setConfirmAction] = useState<{
    id: string;
    email: string;
    action: 'suspend' | 'activate' | 'revoke_role';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['admin-users', search],
    queryFn: () =>
      apiFetch<{
        users: Array<{
          id: string;
          email: string;
          display_name: string;
          role: string;
          status: string;
          college_name: string | null;
        }>;
      }>(`/api/admin/users?q=${encodeURIComponent(search)}`),
  });

  const runAction = async () => {
    if (!confirmAction) return;
    await apiFetch(`/api/admin/users/${confirmAction.id}/moderate`, {
      method: 'POST',
      body: JSON.stringify({ action: confirmAction.action, reason }),
    });
    setMsg(`User updated (${confirmAction.action}).`);
    setConfirmAction(null);
    setReason('');
    await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
  };

  return (
    <RoleAwareWorkspace title="Users & Role Moderation" forcedMode="admin">
      <div className="space-y-5">
        {msg && <Alert variant="success">{msg}</Alert>}
        <Input
          aria-label="Search users by email or name"
          placeholder="Search email or display name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="space-y-2.5">
          {(query.data?.users ?? []).map((u) => (
            <Card key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="text-sm">
                <p className="font-bold">
                  {u.display_name} ({u.role})
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {u.email} {u.college_name ? `· ${u.college_name}` : ''} · Status: {u.status}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {u.role !== 'contributor' && u.role !== 'admin' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setConfirmAction({ id: u.id, email: u.email, action: 'revoke_role' })
                    }
                  >
                    Revoke Role
                  </Button>
                )}
                {u.role !== 'admin' && (
                  <Button
                    size="sm"
                    variant={u.status === 'active' ? 'danger' : 'secondary'}
                    onClick={() =>
                      setConfirmAction({
                        id: u.id,
                        email: u.email,
                        action: u.status === 'active' ? 'suspend' : 'activate',
                      })
                    }
                  >
                    {u.status === 'active' ? 'Suspend' : 'Activate'}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>

        <ConfirmDialog
          open={Boolean(confirmAction)}
          title={`Confirm ${confirmAction?.action} for ${confirmAction?.email}`}
          description="Privilege and moderation actions are logged to the immutable audit trail and invalidate active user sessions."
          confirmLabel="Confirm Action"
          confirmDisabled={reason.trim().length < 4}
          variant="danger"
          onConfirm={runAction}
          onCancel={() => setConfirmAction(null)}
        >
          <Input
            aria-label="Audit reason"
            placeholder="Required reason (min 4 chars)..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </ConfirmDialog>
      </div>
    </RoleAwareWorkspace>
  );
}

export function AdminReportsPage() {
  const queryClient = useQueryClient();
  const [collegeMap, setCollegeMap] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const reportsQuery = useQuery({
    queryKey: ['admin-global-reports'],
    queryFn: () =>
      apiFetch<{
        reports: Array<{
          id: string;
          tracking_code: string;
          waste_type: string;
          severity: string;
          area_label: string;
          status: string;
          college_name: string | null;
          reporter_name: string;
        }>;
      }>('/api/admin/reports'),
  });

  const collegesQuery = useQuery({
    queryKey: ['admin-colleges-route'],
    queryFn: () =>
      apiFetch<{ colleges: Array<{ id: string; name: string }> }>('/api/admin/colleges'),
  });

  const routeReport = async (id: string) => {
    const collegeId = collegeMap[id];
    if (!collegeId) return;
    await apiFetch(`/api/admin/reports/${id}/route`, {
      method: 'POST',
      body: JSON.stringify({ collegeId, reason: 'Admin routed escalated/unassigned report' }),
    });
    setMsg('Report routed to selected college NSS unit.');
    await queryClient.invalidateQueries({ queryKey: ['admin-global-reports'] });
  };

  return (
    <RoleAwareWorkspace title="Global Report Oversight" forcedMode="admin">
      <div className="space-y-4">
        {msg && <Alert variant="success">{msg}</Alert>}
        {(reportsQuery.data?.reports ?? []).map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="space-y-1 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-bold">{r.tracking_code}</span>
                <StatusBadge status={r.status} />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {r.area_label} · {r.waste_type} ({r.severity}) · Reporter: {r.reporter_name} · Unit:{' '}
                {r.college_name || 'Unassigned'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                aria-label={`Route ${r.tracking_code}`}
                value={collegeMap[r.id] || ''}
                onChange={(e) => setCollegeMap((p) => ({ ...p, [r.id]: e.target.value }))}
                className="w-52"
              >
                <option value="">Route to College...</option>
                {(collegesQuery.data?.colleges ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Button size="sm" onClick={() => routeReport(r.id)}>
                Route
              </Button>
            </div>
          </Card>
        ))}
        {!reportsQuery.data?.reports.length && (
          <Alert variant="info">
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              No reports in the global queue.
            </span>
          </Alert>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
