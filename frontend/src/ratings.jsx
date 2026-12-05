import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { signInPath, useAccount } from './accounts.jsx';

const scores = [1, 2, 3, 4, 5];
const empty = { count: 0, sum: 0 };
const totalsRef = key => doc(db, 'filmfolksTitles', key, 'community', 'rating');
const voteRef = (key, uid) => doc(db, 'filmfolksTitles', key, 'ratings', uid);

function readTotals(snapshot) {
  if (!snapshot.exists()) return empty;
  const { count, sum } = snapshot.data();
  if (!Number.isSafeInteger(count) || !Number.isSafeInteger(sum) || count < 0 || sum < count || sum > count * 5) {
    throw new Error('Invalid rating totals');
  }
  return { count, sum };
}

export function MovieRating({ id }) {
  const { user, loading, enabled } = useAccount();
  const uid = user?.uid;
  const key = 'movie-' + id;
  const scope = key + '/' + (uid || 'guest');
  const [summary, setSummary] = useState(null);
  const [mine, setMine] = useState(null);
  const [action, setAction] = useState(null);
  const pending = useRef(new Set());
  const current = summary?.key === key ? summary : null;
  const own = mine?.scope === scope ? mine : null;
  const message = action?.scope === scope ? action : null;

  useEffect(() => {
    if (!db) return;
    const fail = () => setSummary({ key, error: true });
    return onSnapshot(totalsRef(key), snapshot => {
      try { setSummary({ key, totals: readTotals(snapshot) }); }
      catch { fail(); }
    }, fail);
  }, [key]);

  useEffect(() => {
    if (!db || !uid) return;
    return onSnapshot(voteRef(key, uid), snapshot => {
      const saved = snapshot.exists() ? snapshot.data().score : 0;
      setMine(scores.includes(saved) || saved === 0 ? { scope, saved } : { scope, error: true });
    }, () => setMine({ scope, error: true }));
  }, [key, scope, uid]);

  async function rate(score) {
    if (!db || !uid || !own || own.error || score === own.saved || auth.currentUser?.uid !== uid || pending.current.has(scope)) return;
    pending.current.add(scope);
    setAction({ scope, busy: true });
    try {
      await runTransaction(db, async tx => {
        if (auth.currentUser?.uid !== uid) throw new Error('Session changed');
        const v = voteRef(key, uid);
        const a = totalsRef(key);
        const [previous, totals] = await Promise.all([tx.get(v), tx.get(a)]);
        const oldScore = previous.exists() ? previous.data().score : 0;
        if (score === oldScore) return;
        const { count, sum } = readTotals(totals);
        if (score === 0) tx.delete(v);
        else tx.set(v, { score });
        tx.set(a, { count: count + Number(score > 0) - Number(oldScore > 0), sum: sum + score - oldScore });
      });
      setAction({ scope, text: score ? 'Rating saved.' : 'Rating removed.' });
    } catch { setAction({ scope, error: true, text: 'Couldn’t save your rating. Please try again.' }); }
    finally { pending.current.delete(scope); }
  }

  const count = current?.totals?.count ?? 0;
  return <section className="rating-panel" aria-labelledby="movie-rating-heading">
    <p className="eyebrow"><Star size={15}/> FilmFolks community</p>
    <h2 id="movie-rating-heading">Community rating</h2>
    {!db ? <p className="rating-note">Community ratings aren’t enabled on this preview yet.</p> : <>
      <p className="rating-summary" aria-live="polite">
        {!current ? 'Loading ratings…' : current.error ? 'Community ratings couldn’t load.' :
          count === 0 ? 'No ratings yet' : <><strong>{(current.totals.sum / count).toFixed(1)} / 5</strong><span>{count.toLocaleString()} {count === 1 ? 'rating' : 'ratings'}</span></>}
      </p>
      {loading ? <p className="rating-note" role="status">Checking your account…</p> :
        uid ? <fieldset className="rating-picker" disabled={!own || own.error || current?.error || message?.busy}>
          <legend>How would you rate it?</legend>
          <div className="rating-stars">
            {scores.map(score => <button type="button" key={score} onClick={() => rate(score)}
              aria-label={score + (score === 1 ? ' star' : ' stars')} aria-pressed={own?.saved === score}
              className={score <= (own?.saved || 0) ? 'filled' : ''}><Star size={22}/></button>)}
          </div>
          <div className="rating-own">
            <p>{own?.error ? 'Your rating couldn’t load.' : own?.saved ? 'Your rating: ' + own.saved + ' / 5' : 'One rating per account. You can change it anytime.'}</p>
            {Boolean(own?.saved) && <button type="button" className="rating-remove" onClick={() => rate(0)}>Remove my rating</button>}
          </div>
        </fieldset> : enabled && <Link className="pill secondary" to={signInPath('/title/movie/' + id)}>Sign in to rate</Link>}
      {message?.text && <p className={'inline-status' + (message.error ? ' has-error' : '')} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    </>}
  </section>;
}
