export const USER_ROLES = ['contributor', 'student', 'faculty', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LANGUAGES = ['en', 'kn', 'hi', 'mr', 'gu', 'bn'] as const;
export type LanguageCode = (typeof LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<LanguageCode, { name: string; nativeName: string }> = {
  en: { name: 'English', nativeName: 'English' },
  kn: { name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  hi: { name: 'Hindi', nativeName: 'हिन्दी' },
  mr: { name: 'Marathi', nativeName: 'मराठी' },
  gu: { name: 'Gujarati', nativeName: 'ગુજરાતી' },
  bn: { name: 'Bengali', nativeName: 'বাংলা' },
};

export const WASTE_TYPES = [
  'plastic',
  'organic',
  'paper',
  'metal',
  'glass',
  'e_waste',
  'mixed',
  'other',
] as const;
export type WasteType = (typeof WASTE_TYPES)[number];

export const SEVERITIES = ['low', 'medium', 'high'] as const;
export type SeverityLevel = (typeof SEVERITIES)[number];

export const ESTIMATED_VOLUMES = [
  'small_bag',
  'multiple_bags',
  'cart_load',
  'large_dump',
] as const;
export type EstimatedVolume = (typeof ESTIMATED_VOLUMES)[number];

export const REPORT_STATUSES = [
  'queued',
  'verified',
  'rejected',
  'duplicate',
  'assigned',
  'in_progress',
  'evidence_submitted',
  'completed',
  'rechecked',
  'closed',
  'reopened',
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const BIN_TYPES = [
  'dry_wet_twin',
  'plastic_only',
  'ewaste_drop',
  'compost_bin',
  'general_public',
] as const;
export type BinType = (typeof BIN_TYPES)[number];

export const BIN_STATUSES = [
  'planned',
  'installed',
  'needs_maintenance',
  'decommissioned',
] as const;
export type BinStatus = (typeof BIN_STATUSES)[number];

export const INNOVATION_CATEGORIES = [
  'edible_tableware',
  'biodegradable_packaging',
  'smart_sorting',
  'composting',
  'recycling_device',
  'methodology',
  'other',
] as const;
export type InnovationCategory = (typeof INNOVATION_CATEGORIES)[number];

export const INNOVATION_STATUSES = [
  'draft',
  'submitted',
  'revision_requested',
  'approved',
  'rejected',
] as const;
export type InnovationStatus = (typeof INNOVATION_STATUSES)[number];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB strict cap

export const CONSUMER_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'rediffmail.com',
  'aol.com',
  'zoho.com',
]);

export const SAFE_CLEANUP_GUIDANCE = [
  'Wear gloves, sturdy closed-toe shoes, and a protective mask before touching mixed waste.',
  'Never touch syringes, medical waste, broken chemicals, sharp industrial scrap, or pressurized canisters.',
  'If hazardous materials are present, stop immediately, flag the assignment as hazardous, and notify your faculty coordinator.',
  'Avoid lifting oversized debris alone; coordinate safely with your NSS team.',
] as const;
