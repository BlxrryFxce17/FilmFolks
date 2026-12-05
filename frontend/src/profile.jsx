import React, { useEffect, useState } from 'react';
import { ArrowRight, Bookmark, CalendarDays, ChevronLeft, KeyRound, LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { sendPasswordResetEmail, signOut, updateProfile } from 'firebase/auth';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { auth, db } from './firebase.js';
import { signInPath, useAccount, validDisplayName } from './accounts.jsx';

export function ProfileAvatar({ user, className = '' }) {
  const name = user?.displayName?.trim() || '';
  const initial = name.match(/[\p{L}\p{N}]/u)?.[0];
  return <span className={'profile-avatar ' + className} aria-hidden="true">
    {initial ? initial.toLocaleUpperCase() : <UserRound size={19}/>}
  </span>;
}

function memberSince(value) {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(date);
}

function ProfileSettings({ user, watch, refreshProfile }) {
  const savedName = user.displayName || '';
  const [draft, setDraft] = useState(savedName);
  const [pending, setPending] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const navigate = useNavigate();
  const name = draft.trim();
  const since = memberSince(user.metadata?.creationTime);
  const canReset = user.email && user.providerData.some(provider => provider.providerId === 'password');

  useEffect(() => { setDraft(savedName); }, [savedName]);

  async function run(action, work, success, failure) {
    if (pending || auth.currentUser?.uid !== user.uid) return;
    setFeedback(null);
    setPending(action);
    try {
      await work();
      if (success) setFeedback({ action, text: success });
    } catch {
      setFeedback({ action, text: failure, error: true });
    } finally { setPending(''); }
  }

  function save(event) {
    event.preventDefault();
    if (name === savedName) return;
    if (!validDisplayName(name)) {
      setFeedback({ action: 'name', error: true, text: 'Use 1–40 characters, without an email address or line breaks.' });
      return;
    }
    run('name', async () => {
      await updateProfile(user, { displayName: name });
      refreshProfile();
      if (db) await user.getIdToken(true).catch(() => {});
    }, 'Display name updated.', 'Couldn’t save your display name. Please try again.');
  }

  function feedbackFor(action) {
    return feedback?.action === action && <p className={'inline-status' + (feedback.error ? ' has-error' : '')}
      role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>;
  }

  return <div className="page profile-page">
    <div className="profile-shell">
      <Link className="back" to="/"><ChevronLeft size={16}/> Back to Discover</Link>
      <section className="profile-hero" aria-labelledby="profile-heading">
        <ProfileAvatar user={user} className="profile-avatar-large"/>
        <div>
          <p className="eyebrow">FilmFolks account</p>
          <h1 id="profile-heading">{savedName || 'Your profile'}</h1>
          {since && <p className="member-since"><CalendarDays size={15}/> Member since {since}</p>}
        </div>
      </section>
      <div className="profile-grid">
        <section className="profile-card" aria-labelledby="profile-details">
          <div className="profile-card-head"><UserRound size={20}/><h2 id="profile-details">Profile details</h2></div>
          <form className="profile-name-form" onSubmit={save}>
            <label htmlFor="display-name">Display name</label>
            <p id="display-name-help">This name appears on your profile and new comments when comments are enabled.</p>
            <input id="display-name" value={draft} onChange={event => setDraft(event.target.value)} required maxLength={40}
              placeholder="Add a display name" autoComplete="nickname" aria-describedby="display-name-help"/>
            <button className="pill primary" type="submit" disabled={Boolean(pending) || name === savedName}>
              {pending === 'name' ? 'Saving…' : 'Save name'}
            </button>
            {feedbackFor('name')}
          </form>
          {user.email && <div className="profile-email"><Mail size={17}/><div><p>Sign-in email</p><strong>{user.email}</strong></div></div>}
        </section>
        <section className="profile-card" aria-labelledby="profile-watchlist">
          <div className="profile-card-head"><Bookmark size={20}/><h2 id="profile-watchlist">My List</h2></div>
          <p className="profile-stat">{watch.loading || watch.error ? '—' : watch.items.length}</p>
          <p>{watch.items.length === 1 ? 'Saved title' : 'Saved titles'}</p>
          <p className="profile-note">{db ? 'Your list is private and syncs across devices.' : 'Your list is saved in this browser. Cross-device sync isn’t on yet.'}</p>
          <Link className="pill secondary" to="/my-list">Open My List <ArrowRight size={16}/></Link>
        </section>
        <section className="profile-card profile-security" aria-labelledby="profile-security">
          <div className="profile-card-head"><ShieldCheck size={20}/><h2 id="profile-security">Account security</h2></div>
          {canReset && <div className="profile-security-row">
            <div><h3>Password</h3><p>Send a reset link to your sign-in email.</p></div>
            {!confirmReset ? <button className="pill secondary" type="button" disabled={Boolean(pending)} onClick={() => setConfirmReset(true)}><KeyRound size={16}/> Reset password</button> :
              <div className="profile-security-actions">
                <button className="pill secondary" type="button" disabled={Boolean(pending)} onClick={() => setConfirmReset(false)}>Cancel</button>
                <button className="pill primary" type="button" disabled={Boolean(pending)} onClick={() => run('reset', async () => {
                  await sendPasswordResetEmail(auth, user.email);
                  setConfirmReset(false);
                }, 'Password reset link sent. Check your inbox.', 'Couldn’t send a reset link. Please try again.')}>{pending === 'reset' ? 'Sending…' : 'Send reset link'}</button>
              </div>}
          </div>}
          {feedbackFor('reset')}
          <div className="profile-security-row">
            <div><h3>Session</h3><p>Sign out of FilmFolks on this device.</p></div>
            <button className="pill secondary profile-signout" type="button" disabled={Boolean(pending)} onClick={() =>
              run('logout', async () => { await signOut(auth); navigate('/', { replace: true }); },
                null, 'Couldn’t sign out. Please try again.')}><LogOut size={16}/> {pending === 'logout' ? 'Signing out…' : 'Sign out'}</button>
          </div>
          {feedbackFor('logout')}
        </section>
      </div>
    </div>
  </div>;
}

export function ProfilePage({ watch }) {
  const { user, loading, refreshProfile } = useAccount();
  if (loading) return <div className="page account-page"><p role="status">Loading your profile…</p></div>;
  if (!user) return <Navigate replace to={signInPath('/profile')}/>;
  return <ProfileSettings key={user.uid} user={user} watch={watch} refreshProfile={refreshProfile}/>;
}
