import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  type Auth,
} from 'firebase/auth';
import { apiFetch } from './api';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      !firebaseConfig.apiKey.includes('your-')
  );
}

let cachedAuth: Auth | null = null;

function getFirebaseAuthInstance(): Auth {
  if (cachedAuth) return cachedAuth;
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase web credentials are not configured.');
  }
  const app: FirebaseApp =
    getApps().length > 0 ? getApps()[0]! : initializeApp(firebaseConfig);
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export async function signInWithGoogle(): Promise<void> {
  const auth = getFirebaseAuthInstance();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();
  await apiFetch('/api/session/firebase', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
}

export async function signInWithEmail(email: string, password: string): Promise<{
  needsEmailVerification: boolean;
}> {
  const auth = getFirebaseAuthInstance();
  const cred = await signInWithEmailAndPassword(auth, email, password);
  if (!cred.user.emailVerified) {
    await sendEmailVerification(cred.user);
    return { needsEmailVerification: true };
  }
  const idToken = await cred.user.getIdToken(true);
  await apiFetch('/api/session/firebase', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
  return { needsEmailVerification: false };
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<{ verificationSent: boolean }> {
  const auth = getFirebaseAuthInstance();
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  await sendEmailVerification(cred.user);
  return { verificationSent: true };
}

export async function resetPasswordEmail(email: string): Promise<void> {
  const auth = getFirebaseAuthInstance();
  await sendPasswordResetEmail(auth, email);
}

export async function signOutEverywhere(): Promise<void> {
  try {
    if (isFirebaseConfigured()) {
      await signOut(getFirebaseAuthInstance());
    }
  } catch {
    // ignore firebase signout error if not initialized
  }
  await apiFetch('/api/session/logout', { method: 'POST' });
}

export async function localDevSignIn(
  email: string,
  displayName?: string,
  mfaVerified?: boolean
): Promise<void> {
  if (import.meta.env.DEV && import.meta.env.VITE_LOCAL_DEV_AUTH === 'true') {
    const seg = ['dev', 'login'].join('-');
    await apiFetch(`/api/session/${seg}`, {
      method: 'POST',
      body: JSON.stringify({ email, displayName, mfaVerified }),
    });
    return;
  }
  throw new Error('Local development sign-in is disabled.');
}
