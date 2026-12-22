import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lightbulb, Upload } from 'lucide-react';
import { INNOVATION_CATEGORIES, type InnovationCategory } from '@cleanloop/shared';
import { apiFetch } from '../../lib/api';
import { compressAndStripExif } from '../../lib/image';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui/primitives';

export function StudentInnovationsPage() {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<InnovationCategory>('edible_tableware');
  const [problemStatement, setProblemStatement] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');
  const [approach, setApproach] = useState('');
  const [sustainabilityImpact, setSustainabilityImpact] = useState('');
  const [materialsUsed, setMaterialsUsed] = useState('');
  const [progressStage, setProgressStage] = useState<'concept' | 'prototype' | 'tested' | 'deployed'>('prototype');
  const [projectUrl, setProjectUrl] = useState('');
  const [contributorCredits, setContributorCredits] = useState('');
  const [evidenceId, setEvidenceId] = useState<string | undefined>(undefined);
  const [publicOptIn, setPublicOptIn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['my-innovations'],
    queryFn: () =>
      apiFetch<{
        innovations: Array<{
          id: string;
          title: string;
          category: string;
          problem_statement: string;
          proposed_solution: string;
          approach: string;
          sustainability_impact: string;
          materials_used: string;
          progress_stage: 'concept' | 'prototype' | 'tested' | 'deployed';
          project_url: string;
          contributor_credits: string;
          status: string;
          faculty_feedback: string;
          public_opt_in: number;
          published_to_showcase: number;
        }>;
      }>('/api/innovations/mine'),
  });

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const clean = await compressAndStripExif(file);
      const fd = new FormData();
      fd.append('file', clean.file);
      fd.append('kind', 'innovation_media');
      const res = await apiFetch<{ evidenceId: string }>('/api/media/upload', {
        method: 'POST',
        body: fd,
      });
      setEvidenceId(res.evidenceId);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const submitInnovation = async (submitForReview: boolean) => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const payload = {
        title,
        category,
        problemStatement,
        proposedSolution,
        approach,
        sustainabilityImpact,
        materialsUsed,
        progressStage,
        projectUrl,
        contributorCredits,
        evidenceId,
        submitForReview,
        publicOptIn,
      };
      if (editingId) {
        await apiFetch(`/api/innovations/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/innovations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setEditingId(null);
      setTitle('');
      setProblemStatement('');
      setProposedSolution('');
      setApproach('');
      setSustainabilityImpact('');
      setMaterialsUsed('');
      setProjectUrl('');
      setFeedback(
        submitForReview
          ? 'Innovation submitted for faculty coordinator review.'
          : 'Innovation saved as draft.'
      );
      await queryClient.invalidateQueries({ queryKey: ['my-innovations'] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <RoleAwareWorkspace title="NSS Innovations">
      <div className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-extrabold">Sustainability Innovations</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Document real waste-reduction solutions (edible plates, biodegradable packaging, smarter sorting, composting). Published externally only after faculty approval & moderation.
          </p>
        </div>

        {error && <Alert variant="danger">{error}</Alert>}
        {feedback && <Alert variant="success">{feedback}</Alert>}

        <Card className="space-y-4">
          <h3 className="text-lg font-bold">
            {editingId ? 'Revise Innovation' : 'Create Innovation Proposal'}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Innovation Title" htmlFor="inn-title" required>
              <Input id="inn-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="Category" htmlFor="inn-cat-stu" required>
              <Select
                id="inn-cat-stu"
                value={category}
                onChange={(e) => setCategory(e.target.value as InnovationCategory)}
              >
                {INNOVATION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Progress Stage" htmlFor="inn-stage" required>
              <Select
                id="inn-stage"
                value={progressStage}
                onChange={(e) =>
                  setProgressStage(
                    e.target.value as 'concept' | 'prototype' | 'tested' | 'deployed'
                  )
                }
              >
                <option value="concept">Concept</option>
                <option value="prototype">Prototype</option>
                <option value="tested">Field Tested</option>
                <option value="deployed">Unit Deployed</option>
              </Select>
            </Field>
            <Field label="Materials Used" htmlFor="inn-mat" required>
              <Input
                id="inn-mat"
                value={materialsUsed}
                onChange={(e) => setMaterialsUsed(e.target.value)}
                placeholder="e.g. Fallen areca sheaths, rice husk..."
              />
            </Field>
          </div>

          <Field label="Problem Statement" htmlFor="inn-prob" required>
            <Textarea
              id="inn-prob"
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
            />
          </Field>
          <Field label="Proposed Solution" htmlFor="inn-sol" required>
            <Textarea
              id="inn-sol"
              value={proposedSolution}
              onChange={(e) => setProposedSolution(e.target.value)}
            />
          </Field>
          <Field label="Approach & Engineering" htmlFor="inn-app" required>
            <Textarea id="inn-app" value={approach} onChange={(e) => setApproach(e.target.value)} />
          </Field>
          <Field label="Expected Sustainability Impact (Honest, Realistic Scope)" htmlFor="inn-imp" required>
            <Textarea
              id="inn-imp"
              value={sustainabilityImpact}
              onChange={(e) => setSustainabilityImpact(e.target.value)}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contributor Credits" htmlFor="inn-cred">
              <Input
                id="inn-cred"
                value={contributorCredits}
                onChange={(e) => setContributorCredits(e.target.value)}
                placeholder="Your name / team members"
              />
            </Field>
            <Field label="Optional GitHub / Documentation Link" htmlFor="inn-url">
              <Input
                id="inn-url"
                type="url"
                value={projectUrl}
                onChange={(e) => setProjectUrl(e.target.value)}
                placeholder="https://github.com/..."
              />
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="cl-touch inline-flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] px-4 py-2 text-sm font-semibold cursor-pointer">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{evidenceId ? 'Prototype Photo Attached' : 'Attach Prototype Photo (Optional)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              />
            </label>
            <label className="flex items-center gap-2 text-xs sm:text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={publicOptIn}
                onChange={(e) => setPublicOptIn(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-leaf)]"
              />
              <span>Permit faculty/admin to publish to public Innovation Showcase if approved</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => submitInnovation(false)} loading={saving}>
              Save Draft
            </Button>
            <Button onClick={() => submitInnovation(true)} loading={saving}>
              Submit for Faculty Review
            </Button>
          </div>
        </Card>

        <Card className="space-y-4">
          <h3 className="text-lg font-bold">My Innovation Submissions</h3>
          {!query.data?.innovations.length ? (
            <EmptyState
              icon={Lightbulb}
              title="No innovations created yet"
              description="Use the form above to draft your sustainable innovation idea."
            />
          ) : (
            <div className="space-y-3">
              {query.data.innovations.map((inn) => (
                <div
                  key={inn.id}
                  className="rounded-2xl border border-[var(--border-subtle)] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-bold">{inn.title}</h4>
                    <StatusBadge status={inn.status} />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{inn.proposed_solution}</p>
                  {inn.faculty_feedback && (
                    <Alert variant="info" title="Faculty Review Feedback">
                      {inn.faculty_feedback}
                    </Alert>
                  )}
                  {(inn.status === 'draft' || inn.status === 'revision_requested') && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingId(inn.id);
                        setTitle(inn.title);
                        setCategory(inn.category as InnovationCategory);
                        setProblemStatement(inn.problem_statement);
                        setProposedSolution(inn.proposed_solution);
                        setApproach(inn.approach);
                        setSustainabilityImpact(inn.sustainability_impact);
                        setMaterialsUsed(inn.materials_used);
                        setProgressStage(inn.progress_stage);
                        setProjectUrl(inn.project_url || '');
                        setContributorCredits(inn.contributor_credits || '');
                        setPublicOptIn(inn.public_opt_in === 1);
                      }}
                    >
                      Edit & Resubmit
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </RoleAwareWorkspace>
  );
}
