import { CONSUMER_EMAIL_DOMAINS } from './constants';

const GRID_STEP_DEG = 0.004; // ~440m latitude grid cell to protect exact reporter location

export interface CoarseGridCell {
  cellId: string;
  lat: number;
  lng: number;
}

/**
 * Snaps exact coordinates to a coarse ~440m public grid center so public maps
 * never expose exact residential addresses or private reporter pinpoints.
 */
export function snapToCoarseGrid(lat: number, lng: number): CoarseGridCell {
  const snappedLat = Number((Math.floor(lat / GRID_STEP_DEG) * GRID_STEP_DEG + GRID_STEP_DEG / 2).toFixed(4));
  const snappedLng = Number((Math.floor(lng / GRID_STEP_DEG) * GRID_STEP_DEG + GRID_STEP_DEG / 2).toFixed(4));
  return {
    cellId: `cell_${snappedLat.toFixed(4)}_${snappedLng.toFixed(4)}`,
    lat: snappedLat,
    lng: snappedLng,
  };
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(3));
}

export function extractEmailDomain(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return '';
  return trimmed.slice(atIndex + 1);
}

export function normalizeDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^@+/, '').replace(/\.+$/, '');
}

export function isConsumerEmailDomain(domain: string): boolean {
  const normalized = normalizeDomain(domain);
  return CONSUMER_EMAIL_DOMAINS.has(normalized);
}

/**
 * Strictly compares exact normalized domain equality.
 * Never performs substring or suffix matches (e.g. fake-vvce.ac.in must NEVER match vvce.ac.in).
 */
export function isExactInstitutionalDomainMatch(email: string, verifiedDomain: string): boolean {
  const emailDomain = extractEmailDomain(email);
  const targetDomain = normalizeDomain(verifiedDomain);
  if (!emailDomain || !targetDomain) return false;
  if (isConsumerEmailDomain(emailDomain)) return false;
  return emailDomain === targetDomain;
}
