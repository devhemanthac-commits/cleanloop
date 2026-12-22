import { z } from 'zod';
import {
  BIN_STATUSES,
  BIN_TYPES,
  ESTIMATED_VOLUMES,
  INNOVATION_CATEGORIES,
  LANGUAGES,
  SEVERITIES,
  WASTE_TYPES,
} from './constants';

export const coordinateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  city: z.string().trim().max(80).optional().default(''),
  language: z.enum(LANGUAGES).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  notificationPrefs: z
    .object({
      reportUpdates: z.boolean(),
      teamUpdates: z.boolean(),
      communityDigest: z.boolean(),
    })
    .optional(),
  privacyConsent: z.boolean().optional(),
});

export const createReportSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(100),
  evidenceId: z.string().trim().min(4).max(120),
  wasteType: z.enum(WASTE_TYPES),
  severity: z.enum(SEVERITIES),
  estimatedVolume: z.enum(ESTIMATED_VOLUMES),
  landmark: z.string().trim().min(2).max(160),
  areaLabel: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(10).max(1500),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  gpsAccuracyM: z.number().min(0).max(50000).nullable().optional(),
  locationSource: z.enum(['gps', 'manual']),
  photoConsent: z.literal(true, {
    error: 'Explicit photo and location upload consent is required.',
  }),
  aiOptIn: z.boolean().default(false),
  hazardsFlagged: z.boolean().default(false),
  hazardNote: z.string().trim().max(500).optional(),
});

export const reviewReportSchema = z.object({
  action: z.enum(['verify', 'reject', 'duplicate', 'assign', 'request_correction', 'reopen', 'close']),
  reason: z.string().trim().max(600).optional(),
  teamId: z.string().trim().max(100).optional(),
  collegeId: z.string().trim().max(100).optional(),
  duplicateOfReportId: z.string().trim().max(100).optional(),
  instructions: z.string().trim().max(1000).optional(),
  dueDate: z.string().trim().max(40).optional(),
  publicSummary: z.string().trim().max(500).optional(),
});

export const studentMembershipApplySchema = z.object({
  collegeId: z.string().trim().min(2).max(100),
  studentUsn: z.string().trim().max(40).optional(),
  department: z.string().trim().max(100).optional(),
  academicYear: z.string().trim().max(30).optional(),
  nssUnit: z.string().trim().max(80).optional(),
});

export const facultyApplicationSchema = z.object({
  collegeId: z.string().trim().max(100).optional(),
  collegeName: z.string().trim().min(3).max(160),
  department: z.string().trim().min(2).max(120),
  position: z.string().trim().min(2).max(120),
  officialEmail: z.string().trim().email().max(160),
  verificationProofEvidenceId: z.string().trim().max(120).optional(),
  verificationNote: z.string().trim().min(10).max(1000),
});

export const facultyStudentDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject', 'revoke']),
  reason: z.string().trim().max(500).optional(),
  teamId: z.string().trim().max(100).optional(),
});

export const collegeDomainRequestSchema = z.object({
  domain: z
    .string()
    .trim()
    .min(4)
    .max(120)
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, 'Enter a valid domain name (e.g. college.ac.in)'),
});

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(100),
  mission: z.string().trim().min(5).max(500),
  scheduleNote: z.string().trim().max(300).optional(),
  leaderUserId: z.string().trim().max(100).optional(),
  memberUserIds: z.array(z.string().trim().max(100)).max(100).optional(),
});

export const submitEvidenceSchema = z.object({
  beforeEvidenceId: z.string().trim().min(4).max(120).optional(),
  afterEvidenceId: z.string().trim().min(4).max(120),
  studentNote: z.string().trim().max(1000).optional(),
  hazardEscalated: z.boolean().optional(),
});

export const verifyCleanupSchema = z.object({
  decision: z.enum(['approve', 'request_changes', 'reopen', 'recheck', 'close']),
  note: z.string().trim().max(800).optional(),
  recheckDueAt: z.string().trim().max(40).optional(),
  publicSummary: z.string().trim().max(400).optional(),
});

export const createInnovationSchema = z.object({
  title: z.string().trim().min(4).max(140),
  category: z.enum(INNOVATION_CATEGORIES),
  problemStatement: z.string().trim().min(10).max(1500),
  proposedSolution: z.string().trim().min(10).max(1500),
  approach: z.string().trim().min(10).max(1500),
  sustainabilityImpact: z.string().trim().min(5).max(1000),
  materialsUsed: z.string().trim().min(3).max(600),
  progressStage: z.enum(['concept', 'prototype', 'tested', 'deployed']),
  projectUrl: z
    .string()
    .trim()
    .url()
    .max(300)
    .optional()
    .or(z.literal('')),
  contributorCredits: z.string().trim().max(300).optional(),
  evidenceId: z.string().trim().max(120).optional(),
  submitForReview: z.boolean().default(false),
  publicOptIn: z.boolean().default(false),
});

export const reviewInnovationSchema = z.object({
  decision: z.enum(['approve', 'request_revision', 'reject']),
  feedback: z.string().trim().min(4).max(1000),
  publishToShowcase: z.boolean().optional(),
});

export const createBinSchema = z.object({
  name: z.string().trim().min(3).max(120),
  zoneId: z.string().trim().max(100).optional(),
  binType: z.enum(BIN_TYPES),
  capacityLiters: z.number().int().min(10).max(5000),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  areaLabel: z.string().trim().min(2).max(120),
  installationApprovalRef: z.string().trim().min(2).max(120),
  maintenanceParty: z.string().trim().min(2).max(140),
  status: z.enum(BIN_STATUSES).default('installed'),
});

export const sponsorshipSchema = z.discriminatedUnion('supportType', [
  z.object({
    supportType: z.literal('financial_pledge'),
    collegeId: z.string().trim().max(100).optional(),
    projectTitle: z.string().trim().min(3).max(160),
    pledgeAmountInr: z.number().int().min(100).max(1000000),
    contactConsent: z.boolean(),
  }),
  z.object({
    supportType: z.literal('dustbin_donation'),
    collegeId: z.string().trim().max(100).optional(),
    projectTitle: z.string().trim().min(3).max(160),
    itemType: z.string().trim().min(2).max(120),
    itemQuantity: z.number().int().min(1).max(200),
    preferredArea: z.string().trim().min(2).max(160),
    deliveryPreference: z.enum(['pickup', 'dropoff']),
    maintenanceConfirmed: z.literal(true, {
      error: 'Please confirm ongoing bin maintenance responsibility.',
    }),
    contactConsent: z.literal(true, {
      error: 'Contact consent is required to coordinate physical donations.',
    }),
  }),
]);

export const volunteerRequestSchema = z.object({
  collegeId: z.string().trim().max(100).optional(),
  driveTitle: z.string().trim().min(3).max(160),
  availability: z.string().trim().min(2).max(200),
  skills: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(600).optional(),
});

export const contactMessageSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  topic: z.enum(['general', 'college_onboarding', 'sponsorship', 'privacy', 'accessibility']),
  message: z.string().trim().min(10).max(2000),
});
