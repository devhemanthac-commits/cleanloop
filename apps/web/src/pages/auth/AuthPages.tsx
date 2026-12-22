import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, Mail, ShieldAlert, Sparkles } from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';
import {
  isFirebaseConfigured,
  localDevSignIn,
  resetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../../lib/auth';
import { PublicLayout, getDashboardPathForRole } from '../../components/layout/PublicLayout';
import { Alert, Button, Card, Field, Input } from '../../components/ui/primitives';

export function SignInPage({ adminMode = false }: { adminMode?: boolean }) {
  const { session, refetchSession } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const explicitIntent = searchParams.get('intent');
  const intent = explicitIntent || 'contributor';
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [devEmail, setDevEmail] = useState(
    adminMode ? 'admin@cleanloop.local.example' : 'citizen@cleanloop.local.example'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (session?.authenticated && session.user) {
    if (adminMode) {
      if (session.user.role === 'admin') {
        return <Navigate to="/admin" replace />;
      }
    } else {
      if (intent === 'student' && session.user.role === 'contributor') {
        return <Navigate to="/onboarding/student" replace />;
      }
      if (intent === 'faculty' && session.user.role === 'contributor') {
        return <Navigate to="/onboarding/faculty" replace />;
      }
      if (!explicitIntent && session.user.role === 'contributor') {
        const facStatus = String(session.membershipSummary?.facultyApplication?.status || '');
        if (['pending', 'rejected', 'revoked', 'clarification_needed'].includes(facStatus)) {
          return <Navigate to="/onboarding/faculty" replace />;
        }
        const stuStatus = String(session.membershipSummary?.studentMembership?.status || '');
        if (['pending', 'rejected', 'revoked'].includes(stuStatus)) {
          return <Navigate to="/onboarding/student" replace />;
        }
      }
      if (!session.user.onboardingCompleted && session.user.role === 'contributor') {
        return <Navigate to={`/onboarding/${intent}`} replace />;
      }
      return <Navigate to={getDashboardPathForRole(session.user.role)} replace />;
    }
  }

  const afterAuthNavigate = async () => {
    await refetchSession();
    if (adminMode) {
      navigate('/admin');
      return;
    }
    navigate(`/onboarding/${intent}`);
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      await afterAuthNavigate();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'reset') {
        await resetPasswordEmail(email);
        setInfo('Password reset email sent. Check your inbox and return to sign in.');
      } else if (mode === 'signup') {
        await signUpWithEmail(email, password, displayName);
        setInfo(
          'Verification email sent! Please click the verification link in your inbox, then sign in.'
        );
        setMode('signin');
      } else {
        const res = await signInWithEmail(email, password);
        if (res.needsEmailVerification) {
          setInfo(
            'Your email is not verified yet. We sent a fresh verification email — please verify before continuing.'
          );
        } else {
          await afterAuthNavigate();
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleLocalDevLogin = async (presetEmail?: string, mfa = false) => {
    setError(null);
    setLoading(true);
    try {
      await localDevSignIn(presetEmail || devEmail, undefined, mfa || adminMode);
      await refetchSession();
      if (presetEmail === 'admin@cleanloop.local.example') {
        navigate('/admin');
      } else if (presetEmail === 'pending.faculty@rvce.example.edu') {
        navigate('/onboarding/faculty');
      } else if (presetEmail === 'pending.student@vvce.example.edu') {
        navigate('/onboarding/student');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const firebaseReady = isFirebaseConfigured();
  const showLocalDevTools =
    import.meta.env.DEV &&
    import.meta.env.VITE_LOCAL_DEV_AUTH === 'true' &&
    Boolean(session?.localDevAuthEnabled);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-lg space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-2 text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-leaf)]">
            {adminMode ? 'Protected System Owner Portal' : `Onboarding path: ${intent}`}
          </p>
          <h1 className="text-3xl font-extrabold">
            {adminMode
              ? 'Administrator Sign In'
              : mode === 'signup'
                ? 'Create Your Account'
                : mode === 'reset'
                  ? 'Reset Password'
                  : 'Sign In to CleanLoop'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {adminMode
              ? 'Admin privileges are provisioned explicitly by the system owner and require server verification.'
              : 'Use Google Sign-In or a verified email address. Selecting a role on the previous page never grants elevated permissions on its own.'}
          </p>
        </div>

        {adminMode && session?.authenticated && session.user?.role !== 'admin' && (
          <Alert variant="danger" title="Access Denied">
            Your signed-in account ({session.user?.email}) does not hold administrator privileges.
          </Alert>
        )}

        {error && <Alert variant="danger">{error}</Alert>}
        {info && <Alert variant="success">{info}</Alert>}

        <Card className="space-y-5">
          {!firebaseReady && (
            <Alert variant="warning" title="Firebase Auth not configured in environment">
              Configure <code>VITE_FIREBASE_*</code> and Worker <code>FIREBASE_PROJECT_ID</code> to enable live Google and Email authentication.
            </Alert>
          )}

          {!adminMode && (
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={handleGoogle}
              disabled={!firebaseReady}
              loading={loading}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Continue with Google
            </Button>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
            <span className="mx-3 shrink text-xs font-semibold text-[var(--text-muted)]">
              Verified Email Authentication
            </span>
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'signup' && !adminMode && (
              <Field label="Display Name" htmlFor="auth-name" required>
                <Input
                  id="auth-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  required
                />
              </Field>
            )}

            <Field label="Email Address" htmlFor="auth-email" required>
              <Input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@college.ac.in or name@example.com"
                required
              />
            </Field>

            {mode !== 'reset' && (
              <Field label="Password" htmlFor="auth-password" required>
                <Input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  minLength={6}
                  required
                />
              </Field>
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={!firebaseReady}
              loading={loading}
            >
              {mode === 'reset' ? (
                <>
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  Send Password Reset Link
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {mode === 'signup' ? 'Create Account & Send Verification' : 'Sign In with Email'}
                </>
              )}
            </Button>
          </form>

          {!adminMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--brand-leaf)]">
              <button
                type="button"
                onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}
                className="underline cursor-pointer"
              >
                {mode === 'signup' ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
              </button>
              <button
                type="button"
                onClick={() => setMode(mode === 'reset' ? 'signin' : 'reset')}
                className="underline cursor-pointer"
              >
                {mode === 'reset' ? 'Back to sign in' : 'Forgot password?'}
              </button>
            </div>
          )}
        </Card>

        {showLocalDevTools && (
          <Card variant="sage" className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--brand-forest)]">
              <ShieldAlert className="h-4 w-4 text-[var(--accent-terracotta)]" aria-hidden="true" />
              <span>Direct Demo Role Access (Local & Preview Only)</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Jump directly into any role workspace for quick verification. Excluded automatically from production builds.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label="Local test account email"
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
                placeholder="citizen@cleanloop.local.example"
              />
              <Button size="sm" onClick={() => handleLocalDevLogin(undefined, adminMode)} loading={loading}>
                Local Sign In
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {adminMode ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleLocalDevLogin('admin@cleanloop.local.example', true)}
                >
                  Seeded Admin
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleLocalDevLogin('citizen@cleanloop.local.example')}
                  >
                    Seeded Citizen
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleLocalDevLogin('student1@vvce.example.edu')}
                  >
                    Seeded Student
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleLocalDevLogin('pending.student@vvce.example.edu')}
                  >
                    Pending Student
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleLocalDevLogin('faculty1@vvce.example.edu')}
                  >
                    Seeded Faculty
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleLocalDevLogin('pending.faculty@rvce.example.edu')}
                  >
                    Pending Faculty
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleLocalDevLogin('admin@cleanloop.local.example', true)}
                  >
                    Seeded Admin
                  </Button>
                </>
              )}
            </div>
          </Card>
        )}

        <p className="text-center text-xs text-[var(--text-muted)]">
          <Link to="/get-started" className="underline">
            Change onboarding role selection
          </Link>
        </p>
      </div>
    </PublicLayout>
  );
}
