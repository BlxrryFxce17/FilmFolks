import { useEffect, useRef, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { useAccount } from './accounts.jsx';

const localKey = 'filmfolks-watchlist-v1';
const entryId = (item, kind) => kind + '-' + item.id;
const same = (entry, item, kind) => entry.id === item.id && entry.media_type === kind;

function normalize(item, kind) {
  const id = Number(item.id);
  if (!Number.isSafeInteger(id) || id < 1 || !['movie', 'tv'].includes(kind)) throw new Error('Invalid title');
  const release = String(item.release_date || item.first_air_date || '').slice(0, 4);
  const vote = Number(item.vote_average);
  return {
    id, kind, title: String(item.title || item.name || 'Untitled').trim().slice(0, 200) || 'Untitled',
    year: /^\d{4}$/.test(release) ? release : '',
    score: Number.isFinite(vote) ? Math.max(0, Math.min(10, vote)) : 0,
    posterPath: typeof item.poster_path === 'string' && /^\/[\w.-]{1,119}$/.test(item.poster_path) ? item.poster_path : null,
  };
}

function cardItem(item) {
  return { id: item.id, media_type: item.kind, title: item.title, release_date: item.year, vote_average: item.score, poster_path: item.posterPath };
}

function loadLocalItems(key = localKey) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(list) ? list.flatMap(item => {
      try { return [cardItem(normalize(item, item.media_type))]; } catch { return []; }
    }).slice(0, 200) : [];
  } catch { return []; }
}

export function useWatchlist() {
  const { user, loading: authLoading } = useAccount();
  const uid = db ? user?.uid : undefined;
  const localScope = !db && user?.uid ? localKey + ':' + user.uid : localKey;
  const [local, setLocal] = useState({});
  const [guest, setGuest] = useState(() => loadLocalItems());
  const localItems = localScope === localKey ? guest : (local[localScope] ?? loadLocalItems(localScope));
  const [remote, setRemote] = useState({ uid: null, items: [], error: '' });
  const [messages, setMessages] = useState({ uid: null, text: '', error: false });
  const [pending, setPending] = useState(new Set());
  const inFlight = useRef(new Set());
  const state = uid && remote.uid === uid ? remote : null;
  const previousList = uid ? loadLocalItems(localKey + ':' + uid) : [];

  useEffect(() => { try { localStorage.setItem(localKey, JSON.stringify(guest)); } catch { /* use memory if storage is unavailable */ } }, [guest]);
  useEffect(() => {
    if (!db || !uid) return;
    return onSnapshot(query(collection(db, 'filmfolksUsers', uid, 'watchlist'), orderBy('savedAt', 'desc')),
      change => setRemote({ uid, items: change.docs.map(snapshot => cardItem(snapshot.data())), error: '' }),
      () => setRemote({ uid, items: [], error: 'Your synced watchlist couldn’t load. Check your connection and reload.' }));
  }, [uid]);

  const items = uid ? (state?.items || []) : authLoading ? [] : localItems;
  const has = (item, kind) => items.some(entry => same(entry, item, kind));
  const loading = authLoading || Boolean(uid && !state);
  const status = messages.uid === uid ? messages : null;
  const busy = (item, kind) => loading || Boolean(uid && state?.error) || pending.has((uid || 'guest') + '/' + entryId(item, kind));

  async function toggle(item, kind) {
    if (busy(item, kind)) return;
    try {
      const value = normalize(item, kind);
      if (!uid) {
        const update = list => list.some(entry => same(entry, item, kind)) ? list.filter(entry => !same(entry, item, kind)) : [cardItem(value), ...list].slice(0, 200);
        if (localScope === localKey) setGuest(update);
        else {
          const next = update(localItems);
          setLocal(all => ({ ...all, [localScope]: next }));
          try { localStorage.setItem(localScope, JSON.stringify(next)); } catch { /* use memory if storage is unavailable */ }
        }
        return;
      }
      if (auth.currentUser?.uid !== uid) return;
      const id = entryId(value, kind);
      const pendingId = uid + '/' + id;
      if (inFlight.current.has(pendingId)) return;
      inFlight.current.add(pendingId);
      setPending(current => new Set(current).add(pendingId));
      setMessages({ uid, text: '', error: false });
      const ref = doc(db, 'filmfolksUsers', uid, 'watchlist', id);
      try {
        if (has(item, kind)) await deleteDoc(ref);
        else await setDoc(ref, { ...value, savedAt: serverTimestamp() });
      } finally {
        inFlight.current.delete(pendingId);
        setPending(current => { const rest = new Set(current); rest.delete(pendingId); return rest; });
      }
    } catch {
      setMessages({ uid, text: 'Couldn’t save that change. Please try again.', error: true });
    }
  }
  async function importList(source) {
    if (!uid || !state || state.error || auth.currentUser?.uid !== uid || inFlight.current.has(uid + '/import')) return;
    const key = uid + '/import';
    inFlight.current.add(key);
    setPending(current => new Set(current).add(key));
    try {
      const additions = source.filter(i => !state.items.some(existing => same(existing, i, i.media_type)));
      const batch = writeBatch(db);
      for (const item of additions) {
        const value = normalize(item, item.media_type);
        batch.set(doc(db, 'filmfolksUsers', uid, 'watchlist', entryId(value, value.kind)), { ...value, savedAt: serverTimestamp() });
      }
      if (additions.length) await batch.commit();
      setMessages({ uid, text: additions.length ? 'This device’s saved titles were added to your account.' : 'Those titles are already in your account.', error: false });
    } catch { setMessages({ uid, text: 'Couldn’t import this device’s titles. Please try again.', error: true }); }
    finally {
      inFlight.current.delete(key);
      setPending(current => { const rest = new Set(current); rest.delete(key); return rest; });
    }
  }
  return { items, has, toggle, busy, sync: Boolean(uid), loading, error: state?.error, status, importGuest: () => importList(guest), importPrevious: () => importList(previousList),
    importing: pending.has(uid + '/import'), guestCount: guest.length,
    previousCount: previousList.filter(item => !has(item, item.media_type)).length };
}
