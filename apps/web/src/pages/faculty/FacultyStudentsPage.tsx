import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  StatusBadge,
} from '../../components/ui/primitives';

export function FacultyStudentsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<Record<string, string>>({});
  const [newDomain, setNewDomain] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    id: string;
    name: string;
    decision: 'reject' | 'revoke';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const studentsQuery = useQuery({
    queryKey: ['faculty-students', statusFilter, search],
    queryFn: () =>
      apiFetch<{
        students: Array<{
          id: string;
          user_id: string;
          display_name: string;
          institutional_email: string;
          student_usn: string;
          department: string;
          team_name: string | null;
          status: string;
          enrollment_method: string;
        }>;
      }>(`/api/faculty/students?status=${encodeURIComponent(statusFilter)}&q=${encodeURIComponent(search)}`),
  });

  const teamsQuery = useQuery({
    queryKey: ['faculty-teams-list'],
    queryFn: () =>
      apiFetch<{ teams: Array<{ id: string; name: string; status: string }> }>('/api/teams'),
  });

  const domainsQuery = useQuery({
    queryKey: ['faculty-domains'],
    queryFn: () =>
      apiFetch<{
        domains: Array<{
          id: string;
          domain: string;
          verified: number;
          auto_enroll_students: number;
        }>;
      }>('/api/faculty/domains'),
  });

  const approveStudent = async (membershipId: string) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await apiFetch(`/api/faculty/students/${membershipId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'approve',
          teamId: selectedTeam[membershipId] || undefined,
          reason: 'Approved by college NSS coordinator',
        }),
      });
      setMsg('Student approved.');
      await queryClient.invalidateQueries({ queryKey: ['faculty-students'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmRejectOrRevoke = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    setErr(null);
    try {
      await apiFetch(`/api/faculty/students/${confirmTarget.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision: confirmTarget.decision,
          reason,
        }),
      });
      setMsg(`Student membership ${confirmTarget.decision}d.`);
      setConfirmTarget(null);
      setReason('');
      await queryClient.invalidateQueries({ queryKey: ['faculty-students'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const requestDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiFetch('/api/faculty/domains', {
        method: 'POST',
        body: JSON.stringify({ domain: newDomain }),
      });
      setNewDomain('');
      setMsg('Institutional domain submitted for CleanLoop administrator verification.');
      await queryClient.invalidateQueries({ queryKey: ['faculty-domains'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  const toggleAutoEnroll = async (domainId: string, enabled: boolean) => {
    setErr(null);
    try {
      await apiFetch(`/api/faculty/domains/${domainId}/auto-enroll`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      });
      await queryClient.invalidateQueries({ queryKey: ['faculty-domains'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  return (
    <RoleAwareWorkspace title="Students & College Domains">
      <div className="space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        {/* College Domains */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <ShieldCheck className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
                Verified College Email Domains
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Exact normalized domain matching only. Auto-enrollment requires admin verification first; consumer Gmail addresses are never allowed.
              </p>
            </div>
          </div>

          <form onSubmit={requestDomain} className="flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label="Institutional email domain"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="e.g. vvce.ac.in"
              required
            />
            <Button type="submit">Request Domain Verification</Button>
          </form>

          <div className="space-y-2">
            {(domainsQuery.data?.domains ?? []).map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] p-3.5 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="font-bold">{d.domain}</span>
                  <StatusBadge status={d.verified === 1 ? 'verified' : 'pending'} />
                </div>
                {d.verified === 1 && (
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={d.auto_enroll_students === 1}
                      onChange={(e) => toggleAutoEnroll(d.id, e.target.checked)}
                      className="h-4 w-4 accent-[var(--brand-leaf)]"
                    />
                    <span>Enable exact-domain student auto-enrollment</span>
                  </label>
                )}
              </div>
            ))}
          </div>
        </Card>

        {/* Student Roster & Requests */}
        <Card className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              aria-label="Search students"
              placeholder="Search name, email, USN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              aria-label="Filter membership status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending approval</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="revoked">Revoked</option>
            </Select>
          </div>

          {!studentsQuery.data?.students.length ? (
            <EmptyState
              title="No students match your filter"
              description="Student membership requests for your college will appear here."
            />
          ) : (
            <div className="space-y-3">
              {studentsQuery.data.students.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{s.display_name}</span>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {s.institutional_email}
                      {s.student_usn ? ` · USN: ${s.student_usn}` : ''}
                      {s.department ? ` · ${s.department}` : ''}
                      {s.team_name ? ` · Team: ${s.team_name}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {s.status === 'pending' && (
                      <>
                        <Select
                          aria-label={`Assign team for ${s.display_name}`}
                          value={selectedTeam[s.id] || ''}
                          onChange={(e) =>
                            setSelectedTeam((prev) => ({ ...prev, [s.id]: e.target.value }))
                          }
                          className="w-44"
                        >
                          <option value="">Assign team later</option>
                          {(teamsQuery.data?.teams ?? [])
                            .filter((t) => t.status === 'active')
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                        </Select>
                        <Button size="sm" onClick={() => approveStudent(s.id)} loading={busy}>
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setConfirmTarget({
                              id: s.id,
                              name: s.display_name,
                              decision: 'reject',
                            })
                          }
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {s.status === 'approved' && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          setConfirmTarget({
                            id: s.id,
                            name: s.display_name,
                            decision: 'revoke',
                          })
                        }
                      >
                        Revoke Access
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <ConfirmDialog
          open={Boolean(confirmTarget)}
          title={`${confirmTarget?.decision === 'revoke' ? 'Revoke' : 'Reject'} ${confirmTarget?.name}`}
          description="Revoking removes student privileges immediately on the server and invalidates active sessions."
          confirmLabel={confirmTarget?.decision === 'revoke' ? 'Revoke Student' : 'Reject Request'}
          confirmDisabled={reason.trim().length < 4}
          variant="danger"
          loading={busy}
          onConfirm={confirmRejectOrRevoke}
          onCancel={() => setConfirmTarget(null)}
        >
          <Input
            aria-label="Reason for decision"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Required reason (at least 4 characters)..."
            required
          />
        </ConfirmDialog>
      </div>
    </RoleAwareWorkspace>
  );
}
