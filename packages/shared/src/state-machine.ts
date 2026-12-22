import type { ReportStatus, UserRole } from './constants';

export interface TransitionRule {
  to: ReportStatus;
  allowedRoles: readonly UserRole[];
  requiresReason?: boolean;
  requiresTeam?: boolean;
  requiresDuplicateTarget?: boolean;
  requiresEvidence?: boolean;
}

export const REPORT_TRANSITIONS: Record<ReportStatus, readonly TransitionRule[]> = {
  queued: [
    { to: 'verified', allowedRoles: ['faculty', 'admin'] },
    { to: 'rejected', allowedRoles: ['faculty', 'admin'], requiresReason: true },
    {
      to: 'duplicate',
      allowedRoles: ['faculty', 'admin'],
      requiresReason: true,
      requiresDuplicateTarget: true,
    },
  ],
  verified: [
    { to: 'assigned', allowedRoles: ['faculty', 'admin'], requiresTeam: true },
    { to: 'rejected', allowedRoles: ['faculty', 'admin'], requiresReason: true },
    {
      to: 'duplicate',
      allowedRoles: ['faculty', 'admin'],
      requiresReason: true,
      requiresDuplicateTarget: true,
    },
  ],
  assigned: [
    { to: 'in_progress', allowedRoles: ['student', 'faculty', 'admin'] },
    { to: 'verified', allowedRoles: ['faculty', 'admin'], requiresReason: true },
    { to: 'rejected', allowedRoles: ['faculty', 'admin'], requiresReason: true },
  ],
  in_progress: [
    {
      to: 'evidence_submitted',
      allowedRoles: ['student', 'faculty', 'admin'],
      requiresEvidence: true,
    },
    { to: 'assigned', allowedRoles: ['faculty', 'admin'], requiresReason: true },
    { to: 'reopened', allowedRoles: ['faculty', 'admin'], requiresReason: true },
  ],
  evidence_submitted: [
    // Students can NEVER approve or complete their own cleanup evidence
    { to: 'completed', allowedRoles: ['faculty', 'admin'] },
    { to: 'in_progress', allowedRoles: ['faculty', 'admin'], requiresReason: true },
    { to: 'reopened', allowedRoles: ['faculty', 'admin'], requiresReason: true },
  ],
  completed: [
    { to: 'rechecked', allowedRoles: ['faculty', 'admin'] },
    { to: 'closed', allowedRoles: ['faculty', 'admin'] },
    { to: 'reopened', allowedRoles: ['faculty', 'admin'], requiresReason: true },
  ],
  rechecked: [
    { to: 'closed', allowedRoles: ['faculty', 'admin'] },
    { to: 'reopened', allowedRoles: ['faculty', 'admin'], requiresReason: true },
  ],
  reopened: [
    { to: 'assigned', allowedRoles: ['faculty', 'admin'], requiresTeam: true },
    { to: 'in_progress', allowedRoles: ['student', 'faculty', 'admin'] },
    { to: 'closed', allowedRoles: ['faculty', 'admin'], requiresReason: true },
  ],
  closed: [
    { to: 'reopened', allowedRoles: ['faculty', 'admin'], requiresReason: true },
  ],
  rejected: [
    { to: 'queued', allowedRoles: ['admin'], requiresReason: true },
  ],
  duplicate: [
    { to: 'queued', allowedRoles: ['admin'], requiresReason: true },
  ],
};

export interface TransitionCheckInput {
  from: ReportStatus;
  to: ReportStatus;
  actorRole: UserRole;
  reason?: string | null;
  teamId?: string | null;
  duplicateOfReportId?: string | null;
  hasEvidence?: boolean;
}

export type TransitionCheckResult =
  | { ok: true }
  | { ok: false; code: 'INVALID_TRANSITION' | 'FORBIDDEN_ROLE' | 'MISSING_REQUIREMENT'; message: string };

export function validateReportTransition(input: TransitionCheckInput): TransitionCheckResult {
  const rules = REPORT_TRANSITIONS[input.from];
  const rule = rules?.find((r) => r.to === input.to);
  if (!rule) {
    return {
      ok: false,
      code: 'INVALID_TRANSITION',
      message: `Transition from "${input.from}" to "${input.to}" is not allowed.`,
    };
  }

  if (!rule.allowedRoles.includes(input.actorRole)) {
    return {
      ok: false,
      code: 'FORBIDDEN_ROLE',
      message: `Role "${input.actorRole}" is not authorized to transition a report from "${input.from}" to "${input.to}".`,
    };
  }

  if (rule.requiresReason && (!input.reason || input.reason.trim().length < 4)) {
    return {
      ok: false,
      code: 'MISSING_REQUIREMENT',
      message: 'A clear reason (at least 4 characters) is required for this status change.',
    };
  }

  if (rule.requiresTeam && (!input.teamId || input.teamId.trim().length === 0)) {
    return {
      ok: false,
      code: 'MISSING_REQUIREMENT',
      message: 'An NSS team assignment is required.',
    };
  }

  if (
    rule.requiresDuplicateTarget &&
    (!input.duplicateOfReportId || input.duplicateOfReportId.trim().length === 0)
  ) {
    return {
      ok: false,
      code: 'MISSING_REQUIREMENT',
      message: 'Target original report ID is required when marking a duplicate.',
    };
  }

  if (rule.requiresEvidence && !input.hasEvidence) {
    return {
      ok: false,
      code: 'MISSING_REQUIREMENT',
      message: 'Before/after cleanup evidence is required before submitting for verification.',
    };
  }

  return { ok: true };
}
