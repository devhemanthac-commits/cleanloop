import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Camera, CheckCircle2, Play } from 'lucide-react';
import { SAFE_CLEANUP_GUIDANCE } from '@cleanloop/shared';
import { apiFetch } from '../../lib/api';
import { compressAndStripExif, type ProcessedImageResult } from '../../lib/image';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { PrivateMediaImage } from '../../components/common/CommonControls';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  Skeleton,
  StatusBadge,
  Textarea,
} from '../../components/ui/primitives';

export function CleanupWorkPage() {
  const query = useQuery({
    queryKey: ['my-assignments'],
    queryFn: () =>
      apiFetch<{
        assignments: Array<{
          id: string;
          tracking_code: string;
          waste_type: string;
          severity: string;
          landmark: string;
          area_label: string;
          team_name: string;
          status: string;
          due_date: string | null;
          hazards_flagged: number;
        }>;
      }>('/api/assignments/mine'),
  });

  return (
    <RoleAwareWorkspace title="Cleanup Work">
      <div className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-extrabold">Team Cleanup Assignments</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Only assignments allocated to your verified NSS team appear here. Student volunteers upload evidence for faculty verification and cannot mark cleanups completed directly.
          </p>
        </div>

        <Alert variant="warning" title="Field Safety Guidelines">
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
            {SAFE_CLEANUP_GUIDANCE.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </Alert>

        {query.isLoading ? (
          <Skeleton className="h-44 w-full rounded-[24px]" />
        ) : !query.data?.assignments.length ? (
          <EmptyState
            title="No assigned cleanup tasks"
            description="Check back once your faculty coordinator assigns verified reports to your team."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {query.data.assignments.map((a) => (
              <Link key={a.id} to={`/app/student/work/${a.id}`} className="block">
                <Card className="space-y-2.5 transition-colors hover:bg-[var(--bg-sage-muted)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[var(--brand-forest)]">
                      {a.tracking_code}
                    </span>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="text-sm font-semibold">{a.landmark}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Team: {a.team_name} · {a.waste_type.replace('_', ' ')} ({a.severity})
                    {a.due_date ? ` · Due ${a.due_date}` : ''}
                  </p>
                  {a.hazards_flagged === 1 && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-terracotta)]">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Hazard precaution flagged
                    </span>
                  )}
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}

export function AssignmentDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();

  const [beforePhoto, setBeforePhoto] = useState<ProcessedImageResult | null>(null);
  const [afterPhoto, setAfterPhoto] = useState<ProcessedImageResult | null>(null);
  const [studentNote, setStudentNote] = useState('');
  const [hazardEscalated, setHazardEscalated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['assignment-detail', id],
    queryFn: () =>
      apiFetch<{
        assignment: {
          id: string;
          tracking_code: string;
          landmark: string;
          area_label: string;
          description: string;
          waste_type: string;
          severity: string;
          exact_lat: number;
          exact_lng: number;
          instructions: string;
          due_date: string | null;
          status: string;
          report_status: string;
          faculty_review_note: string;
          team_name: string;
          reportEvidenceUrl: string | null;
          beforeEvidenceUrl: string | null;
          afterEvidenceUrl: string | null;
        };
      }>(`/api/assignments/${id}`),
    enabled: Boolean(id),
  });

  const handleStart = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/assignments/${id}/start`, { method: 'POST' });
      setSuccess('Cleanup marked as In Progress.');
      await queryClient.invalidateQueries({ queryKey: ['assignment-detail', id] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoPick = async (
    file: File | undefined,
    which: 'before' | 'after'
  ) => {
    if (!file) return;
    setError(null);
    try {
      const clean = await compressAndStripExif(file);
      if (which === 'before') setBeforePhoto(clean);
      else setAfterPhoto(clean);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const uploadEvidenceFile = async (
    file: File,
    kind: 'cleanup_before' | 'cleanup_after'
  ): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', kind);
    const res = await apiFetch<{ evidenceId: string }>('/api/media/upload', {
      method: 'POST',
      body: fd,
    });
    return res.evidenceId;
  };

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!afterPhoto) {
      setError('An after-cleanup photo is required for faculty verification.');
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const afterEvidenceId = await uploadEvidenceFile(afterPhoto.file, 'cleanup_after');
      const beforeEvidenceId = beforePhoto
        ? await uploadEvidenceFile(beforePhoto.file, 'cleanup_before')
        : undefined;

      await apiFetch(`/api/cleanup/${id}/evidence`, {
        method: 'POST',
        body: JSON.stringify({
          beforeEvidenceId,
          afterEvidenceId,
          studentNote,
          hazardEscalated,
        }),
      });
      setSuccess('Before/after evidence submitted for faculty coordinator review.');
      await queryClient.invalidateQueries({ queryKey: ['assignment-detail', id] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const a = query.data?.assignment;

  return (
    <RoleAwareWorkspace title="Assignment Details">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          to="/app/student/work"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-leaf)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Cleanup Work
        </Link>

        {query.isLoading ? (
          <Skeleton className="h-64 w-full rounded-[24px]" />
        ) : !a ? (
          <Alert variant="danger">Assignment not found or access denied.</Alert>
        ) : (
          <>
            {error && <Alert variant="danger">{error}</Alert>}
            {success && <Alert variant="success">{success}</Alert>}

            <Card className="grid gap-6 md:grid-cols-12">
              <div className="md:col-span-5">
                <PrivateMediaImage
                  src={a.reportEvidenceUrl}
                  alt={`Reported site photo for ${a.tracking_code}`}
                  className="h-56 w-full rounded-2xl object-cover"
                />
              </div>
              <div className="space-y-3 md:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-2xl font-extrabold">{a.tracking_code}</h2>
                  <StatusBadge status={a.status} />
                </div>
                <p className="font-semibold">{a.landmark}</p>
                <p className="text-sm text-[var(--text-secondary)]">{a.description}</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Exact Site Pin (Authorized Team Only): {a.exact_lat}, {a.exact_lng}
                </p>
                <div className="rounded-2xl bg-[var(--bg-sage-muted)] p-3 text-xs">
                  <strong>Instructions:</strong> {a.instructions}
                </div>
                {a.faculty_review_note && (
                  <Alert variant="info" title="Faculty Review Note">
                    {a.faculty_review_note}
                  </Alert>
                )}
              </div>
            </Card>

            {(a.report_status === 'assigned' || a.report_status === 'reopened') && (
              <Card className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold">Ready on site with protective gear?</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Mark work started when your NSS team begins the cleanup safely.
                  </p>
                </div>
                <Button onClick={handleStart} loading={busy}>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Mark Work Started
                </Button>
              </Card>
            )}

            {a.report_status === 'in_progress' && (
              <Card>
                <form onSubmit={handleSubmitEvidence} className="space-y-4">
                  <h3 className="text-lg font-bold">Submit Before & After Evidence</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    All photos are EXIF-stripped before upload. Faculty coordinators verify completions.
                  </p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold">
                        Before Cleanup Photo (Optional)
                      </label>
                      <label className="cl-touch inline-flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] px-4 py-2 text-sm font-semibold cursor-pointer">
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>{beforePhoto ? 'Change Before Photo' : 'Choose Before Photo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(e) => handlePhotoPick(e.target.files?.[0], 'before')}
                        />
                      </label>
                      {beforePhoto && (
                        <img
                          src={beforePhoto.previewUrl}
                          alt="Before cleanup preview"
                          className="h-36 w-full rounded-xl object-cover"
                        />
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-semibold">
                        After Cleanup Photo <span className="text-[var(--status-danger)]">*</span>
                      </label>
                      <label className="cl-touch inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-leaf)] px-4 py-2 text-sm font-semibold text-white cursor-pointer">
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>{afterPhoto ? 'Change After Photo' : 'Upload After Photo'}</span>
                        <input
                          id="after-evidence-input"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(e) => handlePhotoPick(e.target.files?.[0], 'after')}
                        />
                      </label>
                      {afterPhoto && (
                        <img
                          src={afterPhoto.previewUrl}
                          alt="After cleanup preview"
                          className="h-36 w-full rounded-xl object-cover"
                        />
                      )}
                    </div>
                  </div>

                  <Field label="Cleanup Progress Note" htmlFor="stu-ev-note">
                    <Textarea
                      id="stu-ev-note"
                      value={studentNote}
                      onChange={(e) => setStudentNote(e.target.value)}
                      placeholder="Summarize bags segregated, collection handover, or recurrence notes..."
                    />
                  </Field>

                  <label className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hazardEscalated}
                      onChange={(e) => setHazardEscalated(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[var(--accent-terracotta)]"
                    />
                    <span>
                      Escalate hazardous waste found on site (left untouched for specialist referral)
                    </span>
                  </label>

                  <Button type="submit" loading={busy}>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Submit Evidence to Faculty
                  </Button>
                </form>
              </Card>
            )}

            {(a.beforeEvidenceUrl || a.afterEvidenceUrl) && (
              <Card className="space-y-3">
                <h3 className="text-lg font-bold">Submitted Cleanup Evidence</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {a.beforeEvidenceUrl && (
                    <div>
                      <p className="mb-1 text-xs font-semibold text-[var(--text-muted)]">Before</p>
                      <PrivateMediaImage src={a.beforeEvidenceUrl} alt="Before cleanup" />
                    </div>
                  )}
                  {a.afterEvidenceUrl && (
                    <div>
                      <p className="mb-1 text-xs font-semibold text-[var(--text-muted)]">After</p>
                      <PrivateMediaImage src={a.afterEvidenceUrl} alt="After cleanup" />
                    </div>
                  )}
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </RoleAwareWorkspace>
  );
}
