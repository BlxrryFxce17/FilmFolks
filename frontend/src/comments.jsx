import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Send, Pencil, Trash2 } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { signInPath, useAccount } from './accounts.jsx';

const fallback = 'FilmFolks member';
function publicName(tokenName) {
  return typeof tokenName === 'string' && tokenName.length <= 40 && !/[@\r\n]/.test(tokenName) && /[^\s\p{Z}\p{Cf}]/u.test(tokenName) ? tokenName : fallback;
}
function formatted(timestamp) {
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(timestamp.toDate()); }
  catch { return ''; }
}

export function TitleComments({ kind, id }) {
  const { enabled, user, loading } = useAccount();
  const uid = user?.uid;
  const titleKey = kind + '-' + id;
  const scope = titleKey + '/' + (uid || 'guest');
  const [state, setState] = useState({ key: '', comments: [], error: '' });
  const [form, setForm] = useState({ scope: '', draft: '', editId: '', removeId: '' });
  const [task, setTask] = useState({ scope: '', busy: false, error: '' });
  const current = form.scope === scope ? form : { scope, draft: '', editId: '', removeId: '' };
  const operation = task.scope === scope ? task : { busy: false, error: '' };
  const list = state.key === titleKey ? state : null;

  useEffect(() => {
    if (!enabled || !db) return;
    const ref = collection(db, 'filmfolksTitles', titleKey, 'comments');
    return onSnapshot(query(ref, orderBy('createdAt', 'desc'), limit(30)),
      update => setState({ key: titleKey, comments: update.docs.map(d => ({ ...d.data(), id: d.id })), error: '' }),
      () => setState({ key: titleKey, comments: [], error: 'Comments couldn’t load right now.' }));
  }, [enabled, titleKey]);

  if (!db) return kind === 'movie' ? <section className="comments-panel" aria-labelledby="comments-heading">
    <p className="eyebrow"><MessageCircle size={14}/> FilmFolks community</p>
    <h2 id="comments-heading">Comments</h2>
    <p className="comments-intro">Comments aren’t enabled on this preview yet.</p>
  </section> : null;

  async function post(event) {
    event.preventDefault();
    const text = current.draft.trim();
    if (!uid || auth.currentUser?.uid !== uid || !text || text.length > 500 || operation.busy) return;
    setTask({ scope, busy: true, error: '' });
    try {
      const path = ['filmfolksTitles', titleKey, 'comments'];
      if (current.editId) await updateDoc(doc(db, ...path, current.editId), { text, updatedAt: serverTimestamp() });
      else {
        const token = await user.getIdTokenResult();
        if (auth.currentUser?.uid !== uid) return;
        await addDoc(collection(db, ...path), {
          authorUid: uid, authorName: publicName(token.claims.name), text,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      }
      setForm({ scope, draft: '', editId: '', removeId: '' });
    } catch { setTask({ scope, busy: true, error: 'Couldn’t save your comment. Please try again.' }); }
    finally { setTask(value => value.scope === scope ? { ...value, busy: false } : value); }
  }

  async function remove(idToDelete) {
    if (!uid || auth.currentUser?.uid !== uid || operation.busy) return;
    setTask({ scope, busy: true, error: '' });
    try {
      await deleteDoc(doc(db, 'filmfolksTitles', titleKey, 'comments', idToDelete));
      setForm({ scope, draft: current.editId === idToDelete ? '' : current.draft, editId: current.editId === idToDelete ? '' : current.editId, removeId: '' });
    } catch { setTask({ scope, busy: true, error: 'Couldn’t delete your comment. Please try again.' }); }
    finally { setTask(value => value.scope === scope ? { ...value, busy: false } : value); }
  }

  return <section className="comments-panel" aria-labelledby="comments-heading">
    <p className="eyebrow"><MessageCircle size={14}/> FilmFolks community</p>
    <h2 id="comments-heading">Comments</h2>
    <p className="comments-intro">Share your take with other FilmFolks viewers.</p>
    {loading ? <p role="status" className="muted">Checking your session…</p> : uid ? <form className="comment-form" onSubmit={post}>
      <label htmlFor="title-comment">{current.editId ? 'Edit your comment' : 'Write a comment'}</label>
      <textarea id="title-comment" required maxLength={500} value={current.draft} onChange={e => setForm({ ...current, draft: e.target.value })} placeholder="What did you think?" />
      <div className="comment-actions">
        <span className="muted">{current.draft.length}/500</span>
        {current.editId && <button type="button" className="pill secondary" disabled={operation.busy} onClick={() => setForm({ scope, draft: '', editId: '', removeId: '' })}>Cancel edit</button>}
        <button type="submit" className="pill primary" disabled={operation.busy || !current.draft.trim()}><Send size={15}/> {current.editId ? 'Save comment' : 'Post comment'}</button>
      </div>
    </form> : <Link className="pill secondary" to={signInPath('/title/' + kind + '/' + id)}>Sign in to comment</Link>}
    {operation.error && <p className="inline-status has-error" role="alert">{operation.error}</p>}
    {(!list || list.error) && <p className="comments-empty muted" role="status">{list?.error || 'Loading comments…'}</p>}
    {list && !list.error && !list.comments.length && <p className="comments-empty muted">No comments yet.</p>}
    {!!list?.comments.length && <ol className="comment-list">
      {list.comments.map(comment => <li className="community-comment" key={comment.id}>
        <div className="comment-meta"><strong>{comment.authorName || fallback}</strong><span>{formatted(comment.createdAt)}</span>
          {comment.authorUid === uid && <div className="comment-owner-actions">
            <button className="icon-button" type="button" aria-label="Edit comment" disabled={operation.busy} onClick={() => setForm({ scope, editId: comment.id, draft: comment.text, removeId: '' })}><Pencil size={14}/></button>
            <button className="icon-button" type="button" aria-label="Delete comment" disabled={operation.busy} onClick={() => setForm({ ...current, removeId: comment.id })}><Trash2 size={14}/></button>
          </div>}
        </div>
        <p>{comment.text}</p>
        {current.removeId === comment.id && <div className="comment-confirm">
          <span>Delete this comment?</span>
          <button className="pill secondary" onClick={() => setForm({ ...current, removeId: '' })}>Cancel</button>
          <button className="pill primary" disabled={operation.busy} onClick={() => remove(comment.id)}>Confirm delete</button>
        </div>}
      </li>)}
    </ol>}
  </section>;
}
