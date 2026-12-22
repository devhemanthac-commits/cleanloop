import { describe, expect, it } from 'vitest';
import {
  LANGUAGES,
  isExactInstitutionalDomainMatch,
  snapToCoarseGrid,
  t,
  validateReportTransition,
} from '../../packages/shared/src';
import { detectImageMime, stripJpegMetadata } from '../../apps/api/src/lib/media';

describe('CleanLoop 2.0 State Machine', () => {
  it('allows valid faculty/admin verification and team assignment transitions', () => {
    expect(
      validateReportTransition({
        from: 'queued',
        to: 'verified',
        actorRole: 'faculty',
      }).ok
    ).toBe(true);

    expect(
      validateReportTransition({
        from: 'verified',
        to: 'assigned',
        actorRole: 'faculty',
        teamId: 'tm_1',
      }).ok
    ).toBe(true);
  });

  it('forbids students from approving or verifying cleanup completion', () => {
    const res = validateReportTransition({
      from: 'evidence_submitted',
      to: 'completed',
      actorRole: 'student',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('FORBIDDEN_ROLE');
    }
  });

  it('requires a reason for rejection and duplicate target for duplicate', () => {
    expect(
      validateReportTransition({
        from: 'queued',
        to: 'rejected',
        actorRole: 'faculty',
        reason: '',
      }).ok
    ).toBe(false);

    expect(
      validateReportTransition({
        from: 'queued',
        to: 'duplicate',
        actorRole: 'faculty',
        reason: 'Same spot',
      }).ok
    ).toBe(false);
  });
});

describe('Privacy Geo Snapping & Exact Domain Verification', () => {
  it('snaps coordinates to coarse ~400m cells so exact pins stay private', () => {
    const p1 = snapToCoarseGrid(12.33651, 76.61881);
    const p2 = snapToCoarseGrid(12.33699, 76.61899);
    expect(p1.cellId).toBe(p2.cellId);
    expect(p1.lat).not.toBe(12.33651);
  });

  it('matches exact institutional domains and rejects substring/suffix spoofing & gmail', () => {
    expect(isExactInstitutionalDomainMatch('student@vvce.ac.in', 'vvce.ac.in')).toBe(true);
    expect(isExactInstitutionalDomainMatch('STUDENT@VVCE.AC.IN', '@vvce.ac.in')).toBe(true);
    expect(isExactInstitutionalDomainMatch('attacker@fake-vvce.ac.in', 'vvce.ac.in')).toBe(false);
    expect(isExactInstitutionalDomainMatch('attacker@vvce.ac.in.evil.com', 'vvce.ac.in')).toBe(false);
    expect(isExactInstitutionalDomainMatch('user@gmail.com', 'gmail.com')).toBe(false);
  });
});

describe('Media Signature & EXIF Metadata Stripping', () => {
  it('detects valid JPEG, PNG, WebP magic bytes and rejects disguised text/HTML', () => {
    const fakeJpg = new TextEncoder().encode('<script>alert(1)</script>');
    expect(detectImageMime(fakeJpg)).toBeNull();

    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(detectImageMime(validPng)).toBe('image/png');
  });

  it('strips JPEG APP1 EXIF segment while preserving image scan', () => {
    // Minimal JPEG: SOI (FF D8) + APP1 EXIF (FF E1 len=8 "Exif\0\0") + SOS (FF DA 00 02) + EOI (FF D9)
    const jpegWithExif = new Uint8Array([
      0xff, 0xd8,
      0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
      0xff, 0xda, 0x00, 0x02,
      0xff, 0xd9,
    ]);
    const stripped = stripJpegMetadata(jpegWithExif);
    expect(detectImageMime(stripped)).toBe('image/jpeg');
    expect(stripped.length).toBeLessThan(jpegWithExif.length);
    expect(new TextDecoder().decode(stripped)).not.toContain('Exif');
  });
});

describe('6-Language i18n Catalog', () => {
  it('resolves core translations across English, Kannada, Hindi, Marathi, Gujarati, Bengali', () => {
    for (const lang of LANGUAGES) {
      expect(t(lang, 'brand', 'tagline').length).toBeGreaterThan(3);
      expect(t(lang, 'nav', 'home').length).toBeGreaterThan(1);
      expect(t(lang, 'statuses', 'queued').length).toBeGreaterThan(2);
    }
  });
});
