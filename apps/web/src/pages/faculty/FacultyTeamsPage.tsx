import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Select,
  Textarea,
} from '../../components/ui/primitives';

export function FacultyTeamsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [mission, setMission] = useState('');
  const [scheduleNote, setScheduleNote] = useState('');
  const [leaderUserId, setLeaderUserId] = useState('');
  const [addStudentTeam, setAddStudentTeam] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const teamsQuery = useQuery({
    queryKey: ['faculty-teams'],
    queryFn: () =>
      apiFetch<{
        teams: Array<{
          id: string;
          name: string;
          mission: string;
          schedule_note: string;
          leader_name: string | null;
          member_count: number;
          verified_cleanups: number;
          status: string;
        }>;
      }>('/api/teams'),
  });

  const approvedStudentsQuery = useQuery({
    queryKey: ['faculty-approved-students'],
    queryFn: () =>
      apiFetch<{
        students: Array<{ user_id: string; display_name: string; institutional_email: string }>;
      }>('/api/faculty/students?status=approved'),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/teams', {
        method: 'POST',
        body: JSON.stringify({
          name,
          mission,
          scheduleNote,
          leaderUserId: leaderUserId || undefined,
          memberUserIds: leaderUserId ? [leaderUserId] : [],
        }),
      });
      setName('');
      setMission('');
      setScheduleNote('');
      setLeaderUserId('');
      setMsg('NSS team created.');
      await queryClient.invalidateQueries({ queryKey: ['faculty-teams'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const addMember = async (teamId: string) => {
    const uid = addStudentTeam[teamId];
    if (!uid) return;
    setErr(null);
    try {
      await apiFetch(`/api/teams/${teamId}`, {
        method: 'PATCH',
        body: JSON.stringify({ addMemberUserId: uid }),
      });
      setMsg('Approved student added to team.');
      await queryClient.invalidateQueries({ queryKey: ['faculty-teams'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  return (
    <RoleAwareWorkspace title="Manage NSS Teams">
      <div className="space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        <Card className="space-y-4">
          <h2 className="text-lg font-bold">Create NSS Team</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Team Name" htmlFor="tm-name" required>
                <Input id="tm-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="Schedule Note" htmlFor="tm-sched">
                <Input
                  id="tm-sched"
                  value={scheduleNote}
                  onChange={(e) => setScheduleNote(e.target.value)}
                  placeholder="e.g. Saturdays 7:30 AM"
                />
              </Field>
            </div>
            <Field label="Team Mission & Scope" htmlFor="tm-mission" required>
              <Textarea
                id="tm-mission"
                value={mission}
                onChange={(e) => setMission(e.target.value)}
                required
              />
            </Field>
            <Field label="Designate Team Leader (Approved College Students Only)" htmlFor="tm-leader">
              <Select
                id="tm-leader"
                value={leaderUserId}
                onChange={(e) => setLeaderUserId(e.target.value)}
              >
                <option value="">Assign leader later...</option>
                {(approvedStudentsQuery.data?.students ?? []).map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.display_name} ({s.institutional_email})
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" loading={creating}>
              Create Team
            </Button>
          </form>
        </Card>

        {!teamsQuery.data?.teams.length ? (
          <EmptyState
            icon={Users}
            title="No NSS teams created yet"
            description="Create a team above to organize approved students and assign verified cleanups."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {teamsQuery.data.teams.map((t) => (
              <Card key={t.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold">{t.name}</h3>
                  <span className="rounded-full bg-[var(--bg-sage)] px-3 py-1 text-xs font-bold text-[var(--brand-leaf)]">
                    {t.member_count} members · {t.verified_cleanups} verified
                  </span>
                </div>
                <p className="text-sm text-[var(--text-secondary)]">{t.mission}</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Leader: {t.leader_name || 'Unassigned'} · {t.schedule_note || 'Flexible schedule'}
                </p>
                <div className="flex gap-2 pt-2">
                  <Select
                    aria-label={`Add student to ${t.name}`}
                    value={addStudentTeam[t.id] || ''}
                    onChange={(e) =>
                      setAddStudentTeam((p) => ({ ...p, [t.id]: e.target.value }))
                    }
                  >
                    <option value="">Add approved student...</option>
                    {(approvedStudentsQuery.data?.students ?? []).map((s) => (
                      <option key={s.user_id} value={s.user_id}>
                        {s.display_name}
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" variant="secondary" onClick={() => addMember(t.id)}>
                    Add
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
