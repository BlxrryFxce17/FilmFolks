import React, { createContext, useContext, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserRound, ArrowRight, LogOut } from 'lucide-react';
import { createUserWithEmailAndPassword, onIdTokenChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth';
import { accountsEnabled, auth, db } from './firebase.js';

const Account = createContext({ enabled: false, user: null, loading: false });
export function AccountsProvider({ children }) {
  const [session, setSession] = useState({ user: null, loading: accountsEnabled });
  useEffect(() => {
    if (!auth) return;
    return onIdTokenChanged(auth, user => setSession({ user, loading: false }), () => setSession({ user: null, loading: false }));
  }, []);
  return <Account.Provider value={{ enabled: accountsEnabled, ...session }}>{children}</Account.Provider>;
}

export function useAccount() { return useContext(Account); }

export function signInPath(next = '/my-list') {
  return '/account?' + new URLSearchParams({ next });
}
function safeTarget(value) {
  return value === '/my-list' || /^\/title\/(movie|tv)\/\d{1,10}$/.test(value || '') ? value : '/my-list';
}
function friendly(error, mode) {
  if (error.code === 'auth/invalid-email') return 'Enter a valid email address.';
  if (error.code === 'auth/too-many-requests') return 'Too many attempts. Please wait a bit and try again.';
  if (error.code === 'auth/network-request-failed') return 'Couldn’t reach the sign-in service. Check your connection and try again.';
  if (error.code === 'auth/weak-password' || error.code === 'auth/password-does-not-meet-requirements') return 'Try a stronger password with at least eight characters.';
  if (error.code === 'auth/operation-not-allowed' || error.code === 'auth/configuration-not-found') return 'Email sign-in is not enabled yet.';
  if (mode === 'reset') return 'Couldn’t request a reset right now. Please try again.';
  return mode === 'signup' ? 'Couldn’t create that account. Try signing in or resetting your password.' : 'Couldn’t sign in. Check your email and password.';
}

export function AccountPage() {
  const { enabled, user, loading } = useAccount();
  const [params] = useSearchParams();
  const next = safeTarget(params.get('next'));
  const navigate = useNavigate();
  const [mode, setMode] = useState('signin');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ error: false, text: '' });
  const heading = { signin: 'Sign in', signup: 'Create an account', reset: 'Reset your password' }[mode];
  function changeMode(nextMode) { setFeedback({ error: false, text: '' }); setMode(nextMode); }
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') || '').trim();
    const password = String(form.get('password') || '');
    const displayName = String(form.get('displayName') || '').trim();
    if (mode === 'signup' && (!/[^\s\p{Z}\p{Cf}]/u.test(displayName) || /[@\r\n]/.test(displayName))) {
      setFeedback({ error: true, text: 'Choose a display name without an email address.' });
      return;
    }
    setBusy(true);
    setFeedback({ error: false, text: '' });
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email);
        setFeedback({ error: false, text: 'If an account exists for that email, a reset link is on its way.' });
      } else if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        try {
          await updateProfile(credential.user, { displayName });
          await credential.user.getIdToken(true);
          navigate(next, { replace: true });
        } catch {
          setFeedback({ error: true, text: 'Your account was created, but your display name couldn’t be saved. You can still use your watchlist.' });
        }
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        navigate(next, { replace: true });
      }
    } catch (error) {
      setFeedback({ error: false, text: '' });
      if (mode === 'reset' && error.code === 'auth/user-not-found') {
        setFeedback({ error: false, text: 'If an account exists for that email, a reset link is on its way.' });
      } else {
        setFeedback({ error: true, text: friendly(error, mode) });
      }
    } finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true);
    try { await signOut(auth); setMode('signin'); setFeedback({ error: false, text: 'Signed out.' }); }
    catch { setFeedback({ error: true, text: 'Couldn’t sign out. Please try again.' }); }
    finally { setBusy(false); }
  }

  return <div className="page account-page">
    <section className="account-panel" aria-busy={loading || busy}>
      <span className="account-icon" aria-hidden="true"><UserRound size={23}/></span>
      <p className="eyebrow">Your FilmFolks account</p>
      <h1>{user ? 'Your account' : heading}</h1>
      {loading ? <p role="status">Checking your session…</p> :
        !enabled ? <><p>Account sign-in isn’t available on this deployment. You can still browse and save titles on this device.</p><Link className="pill primary" to="/my-list">Open My List <ArrowRight size={16}/></Link></> :
          user ? <>
            <p>You’re signed in as <strong>{user.displayName || user.email || 'FilmFolks member'}</strong>. {db ? 'Your watchlist is private and syncs when you sign in on another device.' : 'Watchlists are saved on this device only. Sync and comments aren’t enabled on this preview yet.'}</p>
            <div className="account-actions"><Link className="pill primary" to={next}>Continue <ArrowRight size={16}/></Link><button className="pill secondary" onClick={logout} disabled={busy}><LogOut size={16}/> {busy ? 'Signing out…' : 'Sign out'}</button></div>
          </> :
          <>
            <p>{mode === 'reset' ? 'We’ll send a reset link if there’s an account for this address.' : db ? 'Save a private watchlist across devices and join the discussion on any title.' : 'Sign in or create a FilmFolks account. Watchlist sync and comments aren’t enabled on this preview yet.'}</p>
            <form key={mode} className="account-form" onSubmit={submit}>
              {mode === 'signup' && <label>Display name<input name="displayName" required maxLength={40} autoComplete="nickname" /></label>}
              <label>Email<input name="email" type="email" required autoComplete="email" maxLength={254} /></label>
              {mode !== 'reset' && <label>Password<input name="password" type="password" required minLength={mode === 'signup' ? 8 : undefined} maxLength={256} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /></label>}
              <button className="pill primary" type="submit" disabled={busy}>{busy ? 'Working…' : mode === 'reset' ? 'Send reset link' : heading}</button>
            </form>
            {!busy && <div className="account-switch">
              {mode === 'signin' ? <><button type="button" onClick={() => changeMode('signup')}>Create an account</button><button type="button" onClick={() => changeMode('reset')}>Forgot password?</button></> : <button type="button" onClick={() => changeMode('signin')}>Back to sign in</button>}
            </div>}
          </>}
      {feedback.text && <p className={'inline-status' + (feedback.error ? ' has-error' : '')} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    </section>
  </div>;
}
