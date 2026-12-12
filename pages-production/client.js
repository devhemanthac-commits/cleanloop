import {idToken,googleLogin,emailLogin,signUp,signOutIdentity,recheckVerification,resendVerification,resetPassword,authMessage} from './identity.js';
async function exchange(){
 const token=await idToken(true);
 if(!token)return false;
 const r=await fetch('/api/firebase/session',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
 if(!r.ok)throw Error('Sign-in could not be verified. Please try again.');
 return true;
}
export async function restoreFirebaseSession(){try{return await exchange();}catch{return false;}}
export async function endFirebaseSession(){try{await signOutIdentity();}catch{}}
export function productionSignInMarkup(){return `<h2>Sign in</h2>
 <div class="actions"><button class="primary" type="button" data-identity="google">Continue with Google</button></div>
 <details><summary>Email sign-in</summary><form id="identity-form">
 <label>Your email<input type="email" name="email" autocomplete="email" required></label>
 <label>Password<input type="password" name="password" autocomplete="current-password"></label>
 <div class="actions"><button name="action" value="email" class="primary">Sign in</button><button name="action" value="register">Create account</button><button name="action" value="reset">Forgot password</button></div></form>
 <div class="actions"><button type="button" data-identity="check">I have verified my email</button><button type="button" data-identity="resend">Resend verification email</button></div></details>`;}
export function bindProductionSignIn(root,success,feedback,busy){
 for(const button of root.querySelectorAll('[data-identity]'))button.addEventListener('click',()=>busy(button,async()=>{
  const method=button.dataset.identity;
  try{
   if(method==='google')await googleLogin();
   if(method==='check')await recheckVerification();
   if(method==='resend'){await resendVerification();feedback('Check your inbox for the verification email.');return;}
   if(await exchange())await success();
   else feedback('Verify your email before continuing.',true);
  }catch(e){feedback(authMessage(e,method),true);}
 }));
 root.querySelector('#identity-form')?.addEventListener('submit',e=>{
  e.preventDefault();busy(e.submitter,async()=>{
   const f=new FormData(e.target), email=String(f.get('email')||'').trim(),password=String(f.get('password')||''),action=e.submitter?.value||'email';
   try{
    if(action==='reset'){await resetPassword(email);feedback('If that account exists, a reset link was sent.');return;}
    if(!password){feedback('Enter your password.',true);return;}
    if(action==='register'){await signUp(email,password);feedback('Check your inbox for the verification email.');return;}
    await emailLogin(email,password);
    if(await exchange())await success();
    else feedback('Verify your email before continuing.',true);
   }catch(e){feedback(authMessage(e,action),true);}
  });
 });
}
