import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lightbulb } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  StatusBadge,
  Textarea,
} from '../../components/ui/primitives';

export function FacultyInnovationsPage() {
  const queryClient = useQueryClient();
  const [feedbackById, setFeedbackById] = useState<Record<string, string>>({});
  const [publishMap, setPublishMap] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['faculty-innovations'],
    queryFn: () =>
      apiFetch<{
        innovations: Array<{
          id: string;
          title: string;
          category: string;
          creator_name: string;
          problem_statement: string;
          proposed_solution: string;
          sustainability_impact: string;
          materials_used: string;
          progress_stage: string;
          status: string;
          public_opt_in: number;
          published_to_showcase: number;
        }>;
      }>('/api/innovations/faculty'),
  });

  const review = async (
    id: string,
    decision: 'approve' | 'request_revision' | 'reject'
  ) => {
    setBusyId(id);
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/innovations/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          feedback: feedbackById[id] || 'Reviewed by NSS faculty coordinator.',
          publishToShowcase: Boolean(publishMap[id]),
        }),
      });
      setMsg(`Innovation updated (${decision}).`);
      await queryClient.invalidateQueries({ queryKey: ['faculty-innovations'] });
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <RoleAwareWorkspace title="Review Student Innovations">
      <div className="space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}
        {err && <Alert variant="danger">{err}</Alert>}

        {!query.data?.innovations.length ? (
          <EmptyState
            icon={Lightbulb}
            title="No college innovation submissions yet"
            description="Student innovation drafts and submissions from your college appear here."
          />
        ) : (
          <div className="space-y-4">
            {query.data.innovations.map((inn) => (
              <Card key={inn.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold">{inn.title}</h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      By {inn.creator_name} · {inn.category.replace(/_/g, ' ')} · Stage: {inn.progress_stage}
                    </p>
                  </div>
                  <StatusBadge status={inn.status} />
                </div>

                <p className="text-sm text-[var(--text-secondary)]">
                  <strong>Problem:</strong> {inn.problem_statement}
                </p>
                <p className="text-sm text-[var(--text-secondary)]">
                  <strong>Solution:</strong> {inn.proposed_solution}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  <strong>Materials:</strong> {inn.materials_used} · <strong>Impact:</strong>{' '}
                  {inn.sustainability_impact}
                </p>

                <Textarea
                  aria-label={`Feedback for ${inn.title}`}
                  placeholder="Provide structured review feedback..."
                  value={feedbackById[inn.id] || ''}
                  onChange={(e) =>
                    setFeedbackById((p) => ({ ...p, [inn.id]: e.target.value }))
                  }
                />

                {inn.public_opt_in === 1 && (
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publishMap[inn.id] ?? inn.published_to_showcase === 1}
                      onChange={(e) =>
                        setPublishMap((p) => ({ ...p, [inn.id]: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[var(--brand-leaf)]"
                    />
                    <span>Publish sanitized entry to Public Innovation Showcase on approval</span>
                  </label>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => review(inn.id, 'approve')} loading={busyId === inn.id}>
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={(feedbackById[inn.id] || '').trim().length < 4}
                    onClick={() => review(inn.id, 'request_revision')}
                    loading={busyId === inn.id}
                  >
                    Request Revision
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={(feedbackById[inn.id] || '').trim().length < 4}
                    onClick={() => review(inn.id, 'reject')}
                    loading={busyId === inn.id}
                  >
                    Reject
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
