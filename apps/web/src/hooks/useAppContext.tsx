import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LANGUAGES, t, type LanguageCode, type UserRole } from '@cleanloop/shared';
import { apiFetch } from '../lib/api';

export interface SessionUser {
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  city: string;
  language: LanguageCode;
  theme: 'light' | 'dark' | 'system';
  role: UserRole;
  status: 'active' | 'suspended';
  collegeId: string | null;
  mfaEnrolled: boolean;
  mfaVerifiedInSession: boolean;
  onboardingCompleted: boolean;
}

export interface SessionResponse {
  authenticated: boolean;
  user: SessionUser | null;
  membershipSummary: {
    studentMembership: Record<string, unknown> | null;
    facultyApplication: Record<string, unknown> | null;
  } | null;
  localDevAuthEnabled: boolean;
  maintenanceNotice: { enabled: boolean; message: string };
}

type ThemeMode = 'light' | 'dark' | 'system';

interface AppContextValue {
  session: SessionResponse | undefined;
  isLoadingSession: boolean;
  refetchSession: () => Promise<void>;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
  translate: typeof t;
  prefersReducedMotion: boolean;
  isOnline: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

const LANG_KEY = 'cleanloop_lang';
const THEME_KEY = 'cleanloop_theme';

export function AppContextProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem(LANG_KEY) as LanguageCode | null;
    return saved && (LANGUAGES as readonly string[]).includes(saved) ? saved : 'en';
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_KEY) as ThemeMode | null;
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'light';
  });

  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onDark = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    const onMotion = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    mqDark.addEventListener('change', onDark);
    mqMotion.addEventListener('change', onMotion);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      mqDark.removeEventListener('change', onDark);
      mqMotion.removeEventListener('change', onMotion);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = language;
  }, [resolvedTheme, language]);

  const setLanguage = (next: LanguageCode) => {
    setLanguageState(next);
    localStorage.setItem(LANG_KEY, next);
  };

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
    localStorage.setItem(THEME_KEY, next);
  };

  const { data: session, isLoading: isLoadingSession } = useQuery({
    queryKey: ['session'],
    queryFn: () => apiFetch<SessionResponse>('/api/session'),
    retry: 1,
    staleTime: 30_000,
  });

  const refetchSession = async () => {
    await queryClient.refetchQueries({ queryKey: ['session'] });
  };

  const value = useMemo<AppContextValue>(
    () => ({
      session,
      isLoadingSession,
      refetchSession,
      language,
      setLanguage,
      theme,
      resolvedTheme,
      setTheme,
      translate: t,
      prefersReducedMotion,
      isOnline,
    }),
    [session, isLoadingSession, language, theme, resolvedTheme, prefersReducedMotion, isOnline]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppContextProvider');
  return ctx;
}
