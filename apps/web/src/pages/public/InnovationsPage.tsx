import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Lightbulb, Sparkles } from 'lucide-react';
import { INNOVATION_CATEGORIES } from '@cleanloop/shared';
import { apiFetch } from '../../lib/api';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Card, EmptyState, Select, Skeleton } from '../../components/ui/primitives';

interface ShowcaseItem {
  id: string;
  title: string;
  category: string;
  problem_statement: string;
  proposed_solution: string;
  sustainability_impact: string;
  materials_used: string;
  progress_stage: string;
  project_url: string;
  contributor_credits: string;
  college_name: string;
  city: string;
}

export function InnovationsPage() {
  const [category, setCategory] = useState('all');

  const query = useQuery({
    queryKey: ['public-innovations', category],
    queryFn: () =>
      apiFetch<{ innovations: ShowcaseItem[] }>(
        `/api/innovations/public?category=${encodeURIComponent(category)}`
      ),
  });

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold sm:text-4xl">NSS Sustainability Innovations</h1>
            <p className="max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
              Practical student solutions — edible tableware, biodegradable packaging, smarter sorting, and composting tools — reviewed by faculty and approved for public sharing.
            </p>
          </div>
          <div className="w-full sm:w-64">
            <label htmlFor="inn-cat" className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
              Filter by Category
            </label>
            <Select id="inn-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All categories</option>
              {INNOVATION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, ' ')}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {query.isLoading ? (
          <div className="grid gap-5 md:grid-cols-2">
            <Skeleton className="h-48 w-full rounded-[24px]" />
            <Skeleton className="h-48 w-full rounded-[24px]" />
          </div>
        ) : !query.data?.innovations.length ? (
          <EmptyState
            icon={Lightbulb}
            title="No published innovations yet"
            description="Only faculty-approved, moderated NSS student sustainability projects with contributor consent appear in the public showcase."
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {query.data.innovations.map((item) => (
              <Card key={item.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-sage)] px-3 py-1 text-[var(--brand-leaf)]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.category.replace(/_/g, ' ')}
                    </span>
                    <span className="rounded-full border border-[var(--border-subtle)] px-3 py-1 capitalize">
                      Stage: {item.progress_stage}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold">{item.title}</h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    <strong>Problem:</strong> {item.problem_statement}
                  </p>
                  <p className="text-sm text-[var(--text-secondary)]">
                    <strong>Solution:</strong> {item.proposed_solution}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    <strong>Materials:</strong> {item.materials_used}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    <strong>Impact Note:</strong> {item.sustainability_impact}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
                  <span>
                    {item.contributor_credits} · {item.college_name} ({item.city})
                  </span>
                  {item.project_url && (
                    <a
                      href={item.project_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[var(--brand-leaf)] hover:underline"
                    >
                      Project Link
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
