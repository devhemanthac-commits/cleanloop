import {firebaseConfig} from './firebase-config.js';

export const authConfigured = ['apiKey','authDomain','projectId','appId'].every(k =>
  typeof firebaseConfig[k] === 'string' && firebaseConfig[k].trim().length>0);
let boot;
async function init(){
  if(!authConfigured)throw Error('Sign-in is not configured on this preview.');
  if(!boot){
    boot=(async()=>{
      const [app,sdk]=await Promise.all([
        import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js')
      ]);
      const auth=sdk.getAuth(app.initializeApp(firebaseConfig));
      await auth.authStateReady();
      return {auth,sdk};
    })().catch(e=>{boot=undefined;throw e;});
  }
  return boot;
}
export async function currentIdentity(){
  if(!authConfigured)return null;
  return (await init()).auth.currentUser;
}
export async function idToken(force=false){
  const user=await currentIdentity();
  if(!user?.emailVerified)return null;
  return user.getIdToken(force);
}
export async function emailLogin(email,password){
  const {auth,sdk}=await init();
  return (await sdk.signInWithEmailAndPassword(auth,email,password)).user;
}
export async function googleLogin(){
  const {auth,sdk}=await init();
  const provider=new sdk.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  try{return (await sdk.signInWithPopup(auth,provider)).user;}
  catch(e){
    // The popup can close just after Google returns a valid Firebase session.
    if(e?.code==='auth/popup-closed-by-user'&&auth.currentUser?.emailVerified)return auth.currentUser;
    throw e;
  }
}
export async function signUp(email,password){
  const {auth,sdk}=await init();
  const {user}=await sdk.createUserWithEmailAndPassword(auth,email,password);
  await sdk.sendEmailVerification(user);
}
export async function resendVerification(){
  const {auth,sdk}=await init();
  if(auth.currentUser&&!auth.currentUser.emailVerified)await sdk.sendEmailVerification(auth.currentUser);
}
export async function recheckVerification(){
  const {auth}=await init();
  if(!auth.currentUser)throw Error('Sign in first.');
  await auth.currentUser.reload();
  if(!auth.currentUser.emailVerified)throw Error('Your email is not verified yet. Open the link in your inbox and try again.');
  await auth.currentUser.getIdToken(true);
}
export async function resetPassword(email){
  const {auth,sdk}=await init();
  try{await sdk.sendPasswordResetEmail(auth,email);}
  catch(e){if(e.code!=='auth/user-not-found')throw e;}
}
export async function signOutIdentity(){
  const {auth,sdk}=await init();await sdk.signOut(auth);
}
export function authMessage(error,method){
  if(method==='google'){
    const googleCodes={
      'auth/popup-blocked':'Google’s sign-in window was blocked. Open CleanLoop in Chrome and try again, or use email sign-in.',
      'auth/popup-closed-by-user':'Google sign-in didn’t finish. If you opened CleanLoop inside another app, open it in Chrome and try again.',
      'auth/cancelled-popup-request':'Finish the Google sign-in window that’s already open, or use email sign-in.',
      'auth/web-storage-unsupported':'This browser blocks storage needed for Google sign-in. Open CleanLoop in Chrome or use email sign-in.',
      'auth/operation-not-supported-in-this-environment':'Google sign-in isn’t supported in this app browser. Open CleanLoop in Chrome or use email sign-in.',
      'auth/account-exists-with-different-credential':'This email already uses a different sign-in method. Try email and password or use Forgot password.'
    };
    if(googleCodes[error?.code])return googleCodes[error.code];
  }
  const codes={
    'auth/invalid-credential':'The email or password did not match.',
    'auth/wrong-password':'The email or password did not match.',
    'auth/user-not-found':'The email or password did not match.',
    'auth/email-already-in-use':'Try signing in or resetting your password.',
    'auth/weak-password':'Choose a stronger password.',
    'auth/invalid-email':'Enter a valid email address.',
    'auth/operation-not-allowed':'This sign-in method has not been enabled.',
    'auth/unauthorized-domain':'This site has not been authorized for Firebase sign-in.',
    'auth/popup-blocked':'Allow pop-ups for this site, or sign in with email.',
    'auth/popup-closed-by-user':'The Google sign-in window closed before you finished.',
    'auth/network-request-failed':'Sign-in could not reach the authentication service.',
    'auth/too-many-requests':'Too many attempts. Try again later.'
  };
  return error.code?(codes[error.code]||'Sign-in was not completed. Try again.'):error.message;
}
