import React from 'react';
import { ExternalLink, GitBranch, Globe } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  CLEANLOOP_V2_REPO_URL,
  ORIGINAL_V1_REPO_URL,
  TEAM_MEMBERS,
} from '../../config/team';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Alert, Button, Card } from '../../components/ui/primitives';

export function TeamPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        <div className="space-y-3">
          <p className="text-sm font-bold text-[var(--brand-leaf)]">CleanLoop Contributors</p>
          <h1 className="text-3xl font-extrabold sm:text-4xl">Meet Our Team</h1>
          <p className="max-w-2xl text-base text-[var(--text-secondary)]">
            CleanLoop is built as an NSS-aligned community waste-management initiative dedicated to connecting citizens, college volunteers, and faculty coordinators.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM_MEMBERS.map((member) => (
            <Card key={member.name} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-3.5">
                  <div
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-forest)] text-lg font-extrabold text-white dark:text-[#0C1B14]"
                  >
                    {member.initials}
                  </div>
                  <div>
                    <h2 className="text-lg font-bold">{member.name}</h2>
                    {member.role ? (
                      <p className="text-xs font-semibold text-[var(--brand-leaf)]">{member.role}</p>
                    ) : (
                      <p className="text-xs text-[var(--text-muted)]">CleanLoop Team Contributor</p>
                    )}
                  </div>
                </div>
                <p className="text-sm text-[var(--text-secondary)]">{member.bio}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                {member.githubUrl ? (
                  <a
                    href={member.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-sage-muted)] px-3 py-1.5 font-semibold hover:underline"
                  >
                    <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                    GitHub
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-sage-muted)] px-3 py-1.5 text-[var(--text-muted)]">
                    <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                    GitHub link not yet verified
                  </span>
                )}
                {member.linkedinUrl ? (
                  <a
                    href={member.linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-sage-muted)] px-3 py-1.5 font-semibold hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    LinkedIn
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-sage-muted)] px-3 py-1.5 text-[var(--text-muted)]">
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    LinkedIn link pending verification
                  </span>
                )}
              </div>
            </Card>
          ))}
        </div>

        <Card variant="sage" className="space-y-4">
          <h2 className="text-xl font-bold">Source Repositories</h2>
          <div className="flex flex-wrap gap-3">
            <a href={ORIGINAL_V1_REPO_URL} target="_blank" rel="noreferrer">
              <Button variant="outline">
                Original CleanLoop (v1) Repository
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </Button>
            </a>
            {CLEANLOOP_V2_REPO_URL ? (
              <a href={CLEANLOOP_V2_REPO_URL} target="_blank" rel="noreferrer">
                <Button>
                  CleanLoop 2.0 Repository
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </Button>
              </a>
            ) : (
              <Alert variant="info">
                The CleanLoop 2.0 (`cleanloop-v2`) repository URL will be linked here once published by the maintainers. Team metadata is maintained in `src/config/team.ts`.
              </Alert>
            )}
          </div>
          <div className="pt-2">
            <Link to="/contact">
              <Button variant="secondary" size="sm">Contact the Team</Button>
            </Link>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
