import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Circle, ClipboardCheck, GraduationCap, Lightbulb, Users } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { Button, Card, EmptyState, Skeleton, StatusBadge } from '../../components/ui/primitives';

export function StudentDashboard() {
  const query = useQuery({
    queryKey: ['student-dashboard'],
    queryFn: () =>
      apiFetch<{
        membership: {
          college_name: string;
          nss_unit_code: string;
          team_name: string | null;
          faculty_name: string | null;
          student_usn: string;
          department: string;
          status: string;
        } | null;
        assignments: Array<{
          id: string;
          tracking_code: string;
          landmark: string;
          waste_type: string;
          status: string;
          due_date: string | null;
        }>;
        innovations: Array<{
          id: string;
          title: string;
          status: string;
          progress_stage: string;
        }>;
        hasTeam: boolean;
      }>('/api/student/dashboard'),
  });

  const m = query.data?.membership;
  const assignments = query.data?.assignments ?? [];
  const hasSubmittedEvidence = assignments.some((a) =>
    ['evidence_submitted', 'completed', 'rechecked', 'closed'].includes(a.status)
  );

  const checklist = [
    { label: 'Complete NSS student profile', done: Boolean(m?.department || m?.student_usn) },
    { label: 'Join an assigned NSS team', done: Boolean(query.data?.hasTeam) },
    { label: 'Review cleanup assignment', done: assignments.length > 0 },
    { label: 'Submit before/after cleanup evidence', done: hasSubmittedEvidence },
  ];

  return (
    <RoleAwareWorkspace title="NSS Student Workspace">
      <div className="space-y-6">
        {query.isLoading ? (
          <Skeleton className="h-48 w-full rounded-[24px]" />
        ) : (
          <>
            <Card variant="sage" className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
                  <h2 className="text-xl font-extrabold">{m?.college_name || 'NSS Unit'}</h2>
                  {m?.status && <StatusBadge status={m.status} />}
                </div>
                <p className="text-sm text-[var(--text-secondary)]">
                  Unit: {m?.nss_unit_code || 'Assigned Unit'} · Team: {m?.team_name || 'Not yet assigned to a team'} · Coordinator:{' '}
                  {m?.faculty_name || 'College NSS Faculty'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/app/student/work">
                  <Button size="sm">View Cleanup Work</Button>
                </Link>
                <Link to="/app/student/innovations">
                  <Button size="sm" variant="outline">Submit Innovation</Button>
                </Link>
              </div>
            </Card>

            <Card className="space-y-3">
              <h3 className="text-lg font-bold">Student Volunteer Checklist</h3>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {checklist.map((step) => (
                  <div
                    key={step.label}
                    className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] p-3 text-sm"
                  >
                    {step.done ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--brand-leaf)]" aria-hidden="true" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    )}
                    <span className={step.done ? 'font-semibold' : 'text-[var(--text-secondary)]'}>
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-lg font-bold">
                    <ClipboardCheck className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
                    Team Cleanup Assignments
                  </h3>
                  <Link to="/app/student/work" className="text-xs font-bold text-[var(--brand-leaf)] hover:underline">
                    All Work
                  </Link>
                </div>
                {!assignments.length ? (
                  <EmptyState
                    icon={Users}
                    title="No cleanup assignments yet"
                    description="Once your faculty coordinator assigns a verified report to your NSS team, it will appear here."
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {assignments.map((a) => (
                      <li key={a.id}>
                        <Link
                          to={`/app/student/work/${a.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] p-3.5 hover:bg-[var(--bg-sage-muted)]"
                        >
                          <div>
                            <p className="font-bold">{a.tracking_code}</p>
                            <p className="text-xs text-[var(--text-muted)]">
                              {a.landmark} · {a.waste_type.replace('_', ' ')}
                            </p>
                          </div>
                          <StatusBadge status={a.status} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-lg font-bold">
                    <Lightbulb className="h-5 w-5 text-[var(--accent-terracotta)]" aria-hidden="true" />
                    My Innovations
                  </h3>
                  <Link to="/app/student/innovations" className="text-xs font-bold text-[var(--brand-leaf)] hover:underline">
                    Manage
                  </Link>
                </div>
                {!query.data?.innovations.length ? (
                  <EmptyState
                    title="Share a sustainability innovation"
                    description="Document edible plates, biodegradable packaging, sorting tools, or composting methods for faculty review."
                    action={
                      <Link to="/app/student/innovations">
                        <Button size="sm">Create Innovation Draft</Button>
                      </Link>
                    }
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {query.data.innovations.map((inn) => (
                      <li
                        key={inn.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] p-3.5"
                      >
                        <div>
                          <p className="font-bold">{inn.title}</p>
                          <p className="text-xs capitalize text-[var(--text-muted)]">
                            Stage: {inn.progress_stage}
                          </p>
                        </div>
                        <StatusBadge status={inn.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
