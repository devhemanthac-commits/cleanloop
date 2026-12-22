import React from 'react';
import { Leaf, MapPin, Recycle, Trash2, Users } from 'lucide-react';

/**
 * Accessible lightweight SVG fallback for reduced-motion or low-powered devices
 * where Three.js WebGL is disabled or unsupported.
 */
export function EcoOrbFallback() {
  return (
    <div
      className="relative flex h-[320px] w-full items-center justify-center rounded-[28px] border border-[var(--border-subtle)] bg-gradient-to-br from-[var(--bg-sage)] via-[var(--bg-surface)] to-[var(--bg-sage-muted)] p-6 shadow-sm sm:h-[360px]"
      role="img"
      aria-label="Circular community cleanup ecosystem connecting citizens, NSS volunteers, map pins, bins, and recycling"
    >
      <svg
        viewBox="0 0 320 320"
        className="h-60 w-60 sm:h-72 sm:w-72"
        aria-hidden="true"
      >
        <circle
          cx="160"
          cy="160"
          r="122"
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth="3"
          strokeDasharray="10 8"
        />
        <circle
          cx="160"
          cy="160"
          r="84"
          fill="var(--bg-sage)"
          stroke="var(--brand-leaf)"
          strokeWidth="4"
        />
        <path
          d="M128 182c0-32 24-58 60-58 0 36-24 62-60 58Z"
          fill="var(--brand-leaf)"
        />
        <path
          d="M128 182c16-14 34-26 52-36"
          stroke="var(--bg-surface)"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>

      {/* Orbital badges around the central Earth/Leaf emblem */}
      <div className="absolute top-5 left-6 flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold shadow-sm">
        <MapPin className="h-4 w-4 text-[var(--accent-terracotta)]" aria-hidden="true" />
        <span>Report Pin</span>
      </div>
      <div className="absolute top-5 right-6 flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold shadow-sm">
        <Users className="h-4 w-4 text-[var(--brand-leaf)]" aria-hidden="true" />
        <span>NSS Team</span>
      </div>
      <div className="absolute bottom-5 left-6 flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold shadow-sm">
        <Trash2 className="h-4 w-4 text-[var(--brand-forest)]" aria-hidden="true" />
        <span>Public Bins</span>
      </div>
      <div className="absolute bottom-5 right-6 flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold shadow-sm">
        <Recycle className="h-4 w-4 text-[var(--brand-leaf)]" aria-hidden="true" />
        <span>Clean Loop</span>
      </div>
      <div className="sr-only">
        <Leaf />
      </div>
    </div>
  );
}
