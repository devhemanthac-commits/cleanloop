import React, { useEffect, useState } from 'react';
import { Globe, ImageOff, Moon, Sun, WifiOff } from 'lucide-react';
import { LANGUAGE_LABELS, LANGUAGES, type LanguageCode } from '@cleanloop/shared';
import { useApp } from '../../hooks/useAppContext';

export function CleanLoopLogo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-bold tracking-tight ${className}`}>
      <img
        src="/icons/cleanloop-mark.svg"
        alt=""
        width={34}
        height={34}
        className="h-8 w-8 rounded-xl shadow-xs"
      />
      <span className="text-lg font-extrabold text-[var(--brand-forest)]">
        Clean<span className="text-[var(--brand-leaf)]">Loop</span>
        <span className="ml-1 rounded-md bg-[var(--bg-sage)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--brand-leaf)]">
          2.0
        </span>
      </span>
    </span>
  );
}

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, translate } = useApp();

  return (
    <div className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 hover:bg-[var(--bg-sage-muted)] transition-colors">
      <Globe className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
      <label htmlFor={compact ? 'lang-select-compact' : 'lang-select'} className="sr-only">
        {translate(language, 'common', 'languageLabel')}
      </label>
      <select
        id={compact ? 'lang-select-compact' : 'lang-select'}
        value={language}
        onChange={(e) => setLanguage(e.target.value as LanguageCode)}
        className="min-h-[36px] bg-transparent pr-1 text-xs sm:text-sm font-semibold text-[var(--text-primary)] cursor-pointer focus:outline-none"
      >
        {LANGUAGES.map((code) => (
          <option key={code} value={code} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
            {LANGUAGE_LABELS[code].nativeName}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme, language, translate } = useApp();
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="cl-touch inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-sage-muted)] transition-colors cursor-pointer"
    >
      {isDark ? (
        <>
          <Sun className="h-4 w-4 text-[var(--accent-lime)]" aria-hidden="true" />
          <span className="hidden sm:inline">{translate(language, 'common', 'themeLight')}</span>
        </>
      ) : (
        <>
          <Moon className="h-4 w-4 text-[var(--brand-forest)]" aria-hidden="true" />
          <span className="hidden sm:inline">{translate(language, 'common', 'themeDark')}</span>
        </>
      )}
    </button>
  );
}

export function GlobalStatusBanners() {
  const { isOnline, session, language, translate } = useApp();

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-[var(--accent-terracotta)] px-4 py-2 text-xs sm:text-sm font-semibold text-white"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{translate(language, 'common', 'offlineTitle')} — drafts stay saved on this device.</span>
        </div>
      )}
      {session?.maintenanceNotice?.enabled && session.maintenanceNotice.message && (
        <div
          role="status"
          className="bg-[var(--brand-forest)] px-4 py-2 text-center text-xs sm:text-sm font-medium text-white"
        >
          {session.maintenanceNotice.message}
        </div>
      )}
    </>
  );
}

/**
 * Loads authenticated private evidence images via signed Worker URLs
 * using credentials so R2 buckets remain completely private.
 */
export function PrivateMediaImage({
  src,
  alt,
  className = 'h-48 w-full rounded-2xl object-cover',
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src) {
      setObjectUrl(null);
      return;
    }
    let revoked = false;
    let activeUrl: string | null = null;

    fetch(src, { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error('Media load failed');
        return res.blob();
      })
      .then((blob) => {
        if (revoked) return;
        activeUrl = URL.createObjectURL(blob);
        setObjectUrl(activeUrl);
        setFailed(false);
      })
      .catch(() => {
        if (!revoked) setFailed(true);
      });

    return () => {
      revoked = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [src]);

  if (!src || failed) {
    return (
      <div className="flex h-40 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-sage-muted)] text-xs text-[var(--text-muted)]">
        <ImageOff className="h-4 w-4" aria-hidden="true" />
        <span>Private evidence preview unavailable</span>
      </div>
    );
  }

  if (!objectUrl) {
    return <div className={`animate-pulse bg-[var(--bg-sage)] ${className}`} aria-hidden="true" />;
  }

  return <img src={objectUrl} alt={alt} className={className} loading="lazy" />;
}
