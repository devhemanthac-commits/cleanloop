import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  ESTIMATED_VOLUMES,
  SEVERITIES,
  WASTE_TYPES,
  type EstimatedVolume,
  type SeverityLevel,
  type WasteType,
} from '@cleanloop/shared';
import { useApp } from '../../hooks/useAppContext';
import { apiFetch } from '../../lib/api';
import { compressAndStripExif, type ProcessedImageResult } from '../../lib/image';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import { LocationPicker, type PickedLocation } from '../../components/map/LocationPicker';
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Select,
  Textarea,
} from '../../components/ui/primitives';

const DRAFT_STORAGE_KEY = 'cleanloop_report_draft_v1';
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

interface SavedDraft {
  savedAt: number;
  wasteType: WasteType;
  severity: SeverityLevel;
  estimatedVolume: EstimatedVolume;
  landmark: string;
  areaLabel: string;
  description: string;
  location: PickedLocation;
  hazardsFlagged: boolean;
  hazardNote: string;
  idempotencyKey: string;
}

export function ReportWastePage() {
  const { language, translate } = useApp();
  const queryClient = useQueryClient();

  const [photo, setPhoto] = useState<ProcessedImageResult | null>(null);
  const [wasteType, setWasteType] = useState<WasteType>('plastic');
  const [severity, setSeverity] = useState<SeverityLevel>('medium');
  const [estimatedVolume, setEstimatedVolume] = useState<EstimatedVolume>('multiple_bags');
  const [landmark, setLandmark] = useState('');
  const [areaLabel, setAreaLabel] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<PickedLocation>({
    lat: 12.3365,
    lng: 76.6188,
    gpsAccuracyM: null,
    source: 'manual',
  });
  const [hazardsFlagged, setHazardsFlagged] = useState(false);
  const [hazardNote, setHazardNote] = useState('');
  const [photoConsent, setPhotoConsent] = useState(false);
  const [aiOptIn, setAiOptIn] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  const [pendingDraft, setPendingDraft] = useState<SavedDraft | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    id: string;
    trackingCode: string;
    status: string;
    aiAdvisory?: { label: string | null; note: string };
  } | null>(null);

  // Load non-expired draft explicitly so user can resume or discard
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedDraft;
      if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
        return;
      }
      if (parsed.landmark || parsed.description) {
        setPendingDraft(parsed);
      }
    } catch {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  }, []);

  // Auto-save text/location draft locally (never uploads automatically!)
  useEffect(() => {
    if (submittedResult) return;
    if (!landmark && !description && !areaLabel) return;
    const draft: SavedDraft = {
      savedAt: Date.now(),
      wasteType,
      severity,
      estimatedVolume,
      landmark,
      areaLabel,
      description,
      location,
      hazardsFlagged,
      hazardNote,
      idempotencyKey,
    };
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  }, [
    wasteType,
    severity,
    estimatedVolume,
    landmark,
    areaLabel,
    description,
    location,
    hazardsFlagged,
    hazardNote,
    idempotencyKey,
    submittedResult,
  ]);

  const resumeDraft = () => {
    if (!pendingDraft) return;
    setWasteType(pendingDraft.wasteType);
    setSeverity(pendingDraft.severity);
    setEstimatedVolume(pendingDraft.estimatedVolume);
    setLandmark(pendingDraft.landmark);
    setAreaLabel(pendingDraft.areaLabel);
    setDescription(pendingDraft.description);
    setLocation(pendingDraft.location);
    setHazardsFlagged(pendingDraft.hazardsFlagged);
    setHazardNote(pendingDraft.hazardNote);
    setIdempotencyKey(pendingDraft.idempotencyKey || crypto.randomUUID());
    setPendingDraft(null);
  };

  const discardDraft = () => {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    setPendingDraft(null);
  };

  const handlePhotoChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setProcessingImage(true);
    try {
      const processed = await compressAndStripExif(file);
      if (photo?.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      setPhoto(processed);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProcessingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!photo) {
      setError('Please capture or choose a waste photo first.');
      return;
    }
    if (!photoConsent) {
      setError('Please confirm the photo and location upload consent checkbox.');
      return;
    }
    if (landmark.trim().length < 2 || description.trim().length < 10) {
      setError('Please enter a landmark and a short description (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      setUploadStage('Uploading compressed, EXIF-stripped photo...');
      const fd = new FormData();
      fd.append('file', photo.file);
      fd.append('kind', 'report_initial');
      const uploaded = await apiFetch<{ evidenceId: string }>('/api/media/upload', {
        method: 'POST',
        body: fd,
      });

      setUploadStage('Saving report safely...');
      const result = await apiFetch<{
        id: string;
        trackingCode: string;
        status: string;
        aiAdvisory?: { label: string | null; note: string };
      }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey,
          evidenceId: uploaded.evidenceId,
          wasteType,
          severity,
          estimatedVolume,
          landmark,
          areaLabel: areaLabel || landmark,
          description,
          lat: location.lat,
          lng: location.lng,
          gpsAccuracyM: location.gpsAccuracyM,
          locationSource: location.source,
          photoConsent: true,
          aiOptIn,
          hazardsFlagged,
          hazardNote,
        }),
      });

      localStorage.removeItem(DRAFT_STORAGE_KEY);
      setSubmittedResult(result);
      await queryClient.invalidateQueries({ queryKey: ['my-reports-recent'] });
    } catch (err) {
      setError(
        `${(err as Error).message} Your draft and submission reference key remain safe so retrying will not duplicate your report.`
      );
    } finally {
      setSubmitting(false);
      setUploadStage(null);
    }
  };

  if (submittedResult) {
    return (
      <RoleAwareWorkspace title="Report Submitted">
        <Card className="mx-auto max-w-2xl space-y-5 p-6 sm:p-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-extrabold">Waste Report Received</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Tracking Reference: <strong className="text-[var(--brand-forest)]">{submittedResult.trackingCode}</strong>
            </p>
            <p className="text-sm text-[var(--text-secondary)]">
              Current Status: <strong className="capitalize">{submittedResult.status}</strong>
            </p>
          </div>

          <Alert variant="info" title="What happens next?">
            An NSS faculty coordinator in the area reviews the photo and location pin manually before assigning a student cleanup team. Follow-up timing depends on local unit schedules and cannot be guaranteed.
          </Alert>

          {submittedResult.aiAdvisory?.label && (
            <Alert variant="info" title="Optional Advisory AI Note">
              Suggested category label: <strong>{submittedResult.aiAdvisory.label}</strong>. {submittedResult.aiAdvisory.note}
            </Alert>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/app/reports">
              <Button>View My Reports</Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                setSubmittedResult(null);
                setPhoto(null);
                setLandmark('');
                setAreaLabel('');
                setDescription('');
                setPhotoConsent(false);
                setIdempotencyKey(crypto.randomUUID());
              }}
            >
              Submit Another Report
            </Button>
          </div>
        </Card>
      </RoleAwareWorkspace>
    );
  }

  return (
    <RoleAwareWorkspace title={translate(language, 'reportForm', 'title')}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="space-y-2">
          <h2 className="text-2xl font-extrabold sm:text-3xl">
            {translate(language, 'reportForm', 'title')}
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {translate(language, 'reportForm', 'subtitle')}
          </p>
        </div>

        {pendingDraft && (
          <Alert variant="info" title={translate(language, 'reportForm', 'resumeDraftTitle')}>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={resumeDraft}>
                {translate(language, 'reportForm', 'resumeDraft')}
              </Button>
              <Button size="sm" variant="outline" onClick={discardDraft}>
                {translate(language, 'reportForm', 'discardDraft')}
              </Button>
            </div>
          </Alert>
        )}

        <Alert variant="warning">
          <span className="text-xs sm:text-sm">
            {translate(language, 'reportForm', 'hazardWarning')}
          </span>
        </Alert>

        {error && <Alert variant="danger">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Step 1: Photo */}
          <Card className="space-y-4">
            <h3 className="text-lg font-bold">{translate(language, 'reportForm', 'stepPhoto')}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Avoid capturing faces, private home addresses, or vehicle number plates. Selected photos never upload automatically until you press Submit.
            </p>

            {!photo ? (
              <div className="flex flex-wrap gap-3">
                <label className="cl-touch inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-leaf)] px-5 py-3 text-sm font-semibold text-white cursor-pointer hover:bg-[var(--brand-leaf-hover)]">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>Take Photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    className="sr-only"
                    onChange={(e) => handlePhotoChange(e.target.files?.[0])}
                  />
                </label>
                <label className="cl-touch inline-flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-semibold cursor-pointer hover:bg-[var(--bg-sage-muted)]">
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  <span>Choose Existing Photo</span>
                  <input
                    id="report-photo-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => handlePhotoChange(e.target.files?.[0])}
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <img
                  src={photo.previewUrl}
                  alt="Prepared waste report preview"
                  className="max-h-72 w-full rounded-2xl object-cover border border-[var(--border-subtle)]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span>
                    EXIF stripped · {(photo.processedBytes / 1024).toFixed(0)} KB JPEG ready
                  </span>
                  <div className="flex gap-2">
                    <label className="cl-touch inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold cursor-pointer">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retake
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => handlePhotoChange(e.target.files?.[0])}
                      />
                    </label>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        URL.revokeObjectURL(photo.previewUrl);
                        setPhoto(null);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {processingImage && (
              <p className="text-xs font-semibold text-[var(--brand-leaf)]">
                Compressing photo & stripping EXIF metadata...
              </p>
            )}
          </Card>

          {/* Step 2: Details */}
          <Card className="space-y-4">
            <h3 className="text-lg font-bold">{translate(language, 'reportForm', 'stepDetails')}</h3>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Waste Type" htmlFor="rep-waste" required>
                <Select
                  id="rep-waste"
                  value={wasteType}
                  onChange={(e) => setWasteType(e.target.value as WasteType)}
                >
                  {WASTE_TYPES.map((w) => (
                    <option key={w} value={w}>
                      {translate(language, 'wasteTypes', w)}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Severity" htmlFor="rep-sev" required>
                <Select
                  id="rep-sev"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s} className="capitalize">
                      {s}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Approximate Volume" htmlFor="rep-vol" required>
                <Select
                  id="rep-vol"
                  value={estimatedVolume}
                  onChange={(e) => setEstimatedVolume(e.target.value as EstimatedVolume)}
                >
                  {ESTIMATED_VOLUMES.map((v) => (
                    <option key={v} value={v}>
                      {v.replace(/_/g, ' ')}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Nearest Public Landmark"
                htmlFor="rep-landmark"
                hint="Avoid private house numbers."
                required
              >
                <Input
                  id="rep-landmark"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Near Gokulam Park North Gate"
                  required
                />
              </Field>
              <Field
                label="Locality / Area Label"
                htmlFor="rep-area"
                hint="Used in aggregate area filters."
              >
                <Input
                  id="rep-area"
                  value={areaLabel}
                  onChange={(e) => setAreaLabel(e.target.value)}
                  placeholder="e.g. Gokulam 3rd Stage, Mysuru"
                />
              </Field>
            </div>

            <Field label="Description" htmlFor="rep-desc" required>
              <Textarea
                id="rep-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe access notes, roadside edge, or recurring dumping context..."
                required
              />
            </Field>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sage-muted)]/60 p-4 space-y-2">
              <label className="flex items-start gap-2.5 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={hazardsFlagged}
                  onChange={(e) => setHazardsFlagged(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--accent-terracotta)]"
                />
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-[var(--accent-terracotta)]" aria-hidden="true" />
                  Possible sharp glass, medical, chemical, or hazardous material present (do not handle)
                </span>
              </label>
              {hazardsFlagged && (
                <Input
                  aria-label="Describe suspected hazard"
                  value={hazardNote}
                  onChange={(e) => setHazardNote(e.target.value)}
                  placeholder="Briefly describe the suspected hazard so NSS coordinators refer specialists..."
                />
              )}
            </div>
          </Card>

          {/* Step 3: Location */}
          <Card className="space-y-4">
            <h3 className="text-lg font-bold">{translate(language, 'reportForm', 'stepLocation')}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Exact pins are visible only to authorized NSS coordinators reviewing this report. Public heatmaps snap locations to ~400m cells.
            </p>
            <LocationPicker value={location} onChange={setLocation} />
          </Card>

          {/* Step 4: Consent */}
          <Card className="space-y-4">
            <h3 className="text-lg font-bold">{translate(language, 'reportForm', 'stepConsent')}</h3>

            <label className="flex items-start gap-3 rounded-2xl border border-[var(--border-strong)] p-3.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={photoConsent}
                onChange={(e) => setPhotoConsent(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0 accent-[var(--brand-leaf)]"
              />
              <span>
                <strong className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4 text-[var(--brand-leaf)]" aria-hidden="true" />
                  Required Consent:
                </strong>{' '}
                {translate(language, 'reportForm', 'photoConsentLabel')}
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sage-muted)]/50 p-3.5 text-xs sm:text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={aiOptIn}
                onChange={(e) => setAiOptIn(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand-leaf)]"
              />
              <span>{translate(language, 'reportForm', 'aiOptInLabel')}</span>
            </label>

            {uploadStage && (
              <p className="text-sm font-semibold text-[var(--brand-leaf)]">{uploadStage}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-[var(--text-muted)]">
                Retry-safe idempotency key active
              </span>
              <Button
                type="submit"
                size="lg"
                loading={submitting}
                disabled={!photo || !photoConsent || processingImage || submitting}
              >
                {submitting
                  ? translate(language, 'reportForm', 'submitting')
                  : translate(language, 'reportForm', 'submit')}
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </RoleAwareWorkspace>
  );
}
