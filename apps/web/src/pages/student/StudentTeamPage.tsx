import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, MessageSquarePlus, ShieldCheck, Users } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { Alert, Button, Card, EmptyState, Input, Select, Skeleton } from '../../components/ui/primitives';

interface TeamView {
  id: string;
  name: string;
  mission: string;
  schedule_note: string;
  faculty_name: string | null;
  leader_name: string | null;
  role_in_team: string;
  members: Array<{
    user_id: string;
    display_name: string;
    role_in_team: string;
    responsibilities: string;
  }>;
  activity: Array<{
    id: string;
    entry_type: string;
    content: string;
    created_at: string;
    actor_name: string;
  }>;
  stats: { total_assignments: number; verified_cleanups: number };
}

export function StudentTeamPage() {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [entryType, setEntryType] = useState<'note' | 'schedule' | 'checklist'>('note');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['my-nss-teams'],
    queryFn: () => apiFetch<{ teams: TeamView[] }>('/api/teams/mine'),
  });

  const postUpdate = async (teamId: string, e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPosting(true);
    try {
      await apiFetch(`/api/teams/${teamId}/activity`, {
        method: 'POST',
        body: JSON.stringify({ entryType, content: note }),
      });
      setNote('');
      await queryClient.invalidateQueries({ queryKey: ['my-nss-teams'] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPosting(false);
    }
  };

  return (
    <RoleAwareWorkspace title="My NSS Team">
      <div className="space-y-6">
        {error && <Alert variant="danger">{error}</Alert>}

        {query.isLoading ? (
          <Skeleton className="h-60 w-full rounded-[24px]" />
        ) : !query.data?.teams.length ? (
          <EmptyState
            icon={Users}
            title="Not assigned to an NSS team yet"
            description="Your faculty coordinator creates NSS teams and assigns verified students."
          />
        ) : (
          query.data.teams.map((team) => (
            <div key={team.id} className="space-y-5">
              <Card variant="sage" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-2xl font-extrabold">{team.name}</h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-3 py-1 text-xs font-bold text-[var(--brand-leaf)]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Your team role: {team.role_in_team}
                  </span>
                </div>
                <p className="text-sm text-[var(--text-secondary)]">{team.mission}</p>
                <div className="flex flex-wrap gap-4 text-xs text-[var(--text-muted)]">
                  <span>Faculty Coordinator: {team.faculty_name || 'Assigned Faculty'}</span>
                  <span>·</span>
                  <span>Team Leader: {team.leader_name || 'Not designated'}</span>
                  {team.schedule_note && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {team.schedule_note}
                      </span>
                    </>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 sm:max-w-sm">
                  <div className="rounded-2xl bg-[var(--bg-surface)] p-3 text-center">
                    <p className="text-xl font-extrabold">{team.stats.total_assignments}</p>
                    <p className="text-xs text-[var(--text-muted)]">Team Assignments</p>
                  </div>
                  <div className="rounded-2xl bg-[var(--bg-surface)] p-3 text-center">
                    <p className="text-xl font-extrabold text-[var(--brand-leaf)]">
                      {team.stats.verified_cleanups}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">Faculty Verified</p>
                  </div>
                </div>
              </Card>

              <div className="grid gap-6 lg:grid-cols-12">
                <Card className="space-y-3 lg:col-span-5">
                  <h3 className="text-lg font-bold">Team Members ({team.members.length})</h3>
                  <ul className="space-y-2">
                    {team.members.map((m) => (
                      <li
                        key={m.user_id}
                        className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] p-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold">{m.display_name}</p>
                          {m.responsibilities && (
                            <p className="text-xs text-[var(--text-muted)]">{m.responsibilities}</p>
                          )}
                        </div>
                        <span className="rounded-full bg-[var(--bg-sage)] px-2.5 py-0.5 text-xs font-semibold capitalize">
                          {m.role_in_team}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {team.role_in_team === 'leader' && (
                    <p className="text-xs text-[var(--text-muted)]">
                      As team leader you can coordinate schedules and checklists below, but faculty approval is still required for all cleanup completions.
                    </p>
                  )}
                </Card>

                <Card className="space-y-4 lg:col-span-7">
                  <h3 className="flex items-center gap-2 text-lg font-bold">
                    <MessageSquarePlus className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
                    Team Activity Board
                  </h3>

                  <form onSubmit={(e) => postUpdate(team.id, e)} className="flex flex-col gap-2 sm:flex-row">
                    <Select
                      aria-label="Activity type"
                      value={entryType}
                      onChange={(e) =>
                        setEntryType(e.target.value as 'note' | 'schedule' | 'checklist')
                      }
                      className="sm:w-36"
                    >
                      <option value="note">Note</option>
                      <option value="schedule">Schedule</option>
                      <option value="checklist">Checklist</option>
                    </Select>
                    <Input
                      aria-label="Team activity update"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Coordinate kit pickup, safety gear, or arrival note..."
                      required
                    />
                    <Button type="submit" loading={posting}>
                      Post
                    </Button>
                  </form>

                  {!team.activity.length ? (
                    <p className="text-xs text-[var(--text-muted)]">No team updates posted yet.</p>
                  ) : (
                    <ul className="space-y-2.5">
                      {team.activity.map((act) => (
                        <li
                          key={act.id}
                          className="rounded-2xl bg-[var(--bg-sage-muted)]/60 p-3 text-xs sm:text-sm"
                        >
                          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                            <span className="font-bold text-[var(--brand-forest)]">
                              {act.actor_name} · {act.entry_type}
                            </span>
                            <span>{new Date(act.created_at).toLocaleString()}</span>
                          </div>
                          <p className="mt-1">{act.content}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </div>
          ))
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
