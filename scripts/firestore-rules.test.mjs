import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';

// Accept an isolated tool installation without adding Firebase CLI to production.
const require = process.env.FIREBASE_RULE_TEST_MODULES
  ? createRequire(resolve(process.env.FIREBASE_RULE_TEST_MODULES, 'package.json'))
  : createRequire(import.meta.url);
const { assertFails, assertSucceeds, initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch } = require('firebase/firestore');

const watchEntry = overrides => ({
  id: 101, kind: 'movie', title: 'Fixture movie', year: '2026',
  score: 7.6, posterPath: '/catalog.jpg', savedAt: serverTimestamp(), ...overrides,
});
const comment = (overrides) => ({
  authorUid: 'alice', authorName: 'Alice', text: 'A good film.',
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...overrides,
});
const list = (db, owner) => collection(db, 'filmfolksUsers', owner, 'watchlist');
const watchDoc = (db, owner, key = 'movie-101') => doc(list(db, owner), key);
const comments = (db, key = 'movie-101') => collection(db, 'filmfolksTitles', key, 'comments');
const commentDoc = (db, key = 'movie-101', id = 'one') => doc(comments(db, key), id);

test('FilmFolks rules keep watchlists private and comments author-owned', async t => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-filmfolks',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
  t.after(() => env.cleanup());
  await env.clearFirestore();
  const alice = env.authenticatedContext('alice', { name: 'Alice' }).firestore();
  const bob = env.authenticatedContext('bob', { name: 'Bob' }).firestore();
  const unnamed = env.authenticatedContext('unnamed').firestore();
  const legacy = env.authenticatedContext('legacy', { name: 'old@example.test' }).firestore();
  const anonymous = env.unauthenticatedContext().firestore();

  await assertSucceeds(setDoc(watchDoc(alice, 'alice'), watchEntry()));
  await assertSucceeds(getDoc(watchDoc(alice, 'alice')));
  await assertSucceeds(getDocs(query(list(alice, 'alice'), orderBy('savedAt', 'desc'), limit(100))));
  await assertFails(getDoc(watchDoc(bob, 'alice')));
  await assertFails(getDocs(list(bob, 'alice')));
  await assertFails(getDoc(watchDoc(anonymous, 'alice')));
  await assertFails(setDoc(watchDoc(bob, 'alice'), watchEntry()));
  await assertFails(deleteDoc(watchDoc(bob, 'alice')));
  await assertFails(setDoc(watchDoc(alice, 'alice', 'tv-101'), watchEntry()));
  await assertFails(setDoc(watchDoc(alice, 'alice'), watchEntry({ privateEmail: 'a@example.test' })));
  await assertFails(setDoc(watchDoc(alice, 'alice'), watchEntry({ score: 12 })));
  await assertFails(updateDoc(watchDoc(alice, 'alice'), { title: 'Updated without timestamp' }));
  await assertSucceeds(updateDoc(watchDoc(alice, 'alice'), { title: 'Fresh title', savedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(watchDoc(alice, 'alice')));

  await assertSucceeds(setDoc(commentDoc(alice), comment()));
  assert.equal((await assertSucceeds(getDoc(commentDoc(anonymous)))).data().text, 'A good film.');
  await assertSucceeds(getDocs(query(comments(anonymous), orderBy('createdAt', 'desc'), limit(30))));
  await assertFails(getDocs(comments(anonymous)));
  await assertFails(getDocs(query(comments(anonymous), limit(31))));
  await assertFails(setDoc(commentDoc(anonymous, 'movie-101', 'guest'), comment()));
  await assertFails(setDoc(commentDoc(bob, 'movie-101', 'spoof'), comment()));
  await assertFails(setDoc(commentDoc(alice, 'movie-101', 'bad-name'), comment({ authorName: 'Bob' })));
  await assertFails(setDoc(commentDoc(alice, 'movie-101', 'bad-email'), comment({ authorName: 'alice@example.test' })));
  await assertFails(setDoc(commentDoc(alice, 'movie-101', 'empty'), comment({ text: ' \n\t\u00a0' })));
  await assertFails(setDoc(commentDoc(alice, 'movie-101', 'long'), comment({ text: 'a'.repeat(501) })));
  await assertFails(setDoc(commentDoc(alice, 'person-101', 'wrong-type'), comment()));
  await assertFails(updateDoc(commentDoc(bob), { text: 'Not Bob’s comment', updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(commentDoc(bob)));
  await assertFails(updateDoc(commentDoc(alice), { authorUid: 'bob', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(commentDoc(alice), { authorName: 'Bob', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(commentDoc(alice), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(commentDoc(alice), { text: 'No timestamp' }));
  await assertSucceeds(updateDoc(commentDoc(alice), { text: 'Still good after rewatching.\nRecommended.', updatedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(commentDoc(alice)));
  await assertSucceeds(setDoc(commentDoc(legacy, 'tv-101', 'legacy'), comment({ authorUid: 'legacy', authorName: 'FilmFolks member' })));
  await assertFails(setDoc(commentDoc(alice, 'movie-101', 'unexpected-fallback'), comment({ authorName: 'FilmFolks member' })));
  await assertSucceeds(setDoc(commentDoc(unnamed, 'tv-101', 'fallback'), comment({ authorUid: 'unnamed', authorName: 'FilmFolks member' })));
});

test('only the owning account can rate, and public totals always match the vote change', async t => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-filmfolks',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
  t.after(() => env.cleanup());
  await env.clearFirestore();
  const alice = env.authenticatedContext('alice').firestore();
  const bob = env.authenticatedContext('bob').firestore();
  const guest = env.unauthenticatedContext().firestore();
  const vote = (db, uid, key = 'movie-101') => doc(db, 'filmfolksTitles', key, 'ratings', uid);
  const totals = (db, key = 'movie-101') => doc(db, 'filmfolksTitles', key, 'community', 'rating');
  const save = (db, uid, score, count, sum, key = 'movie-101') => {
    const batch = writeBatch(db);
    if (score === null) batch.delete(vote(db, uid, key));
    else batch.set(vote(db, uid, key), { score });
    batch.set(totals(db, key), { count, sum });
    return batch.commit();
  };

  await assertFails(setDoc(vote(alice, 'alice'), { score: 4 }));
  await assertFails(setDoc(totals(alice), { count: 1, sum: 4 }));
  await assertFails(save(guest, 'alice', 4, 1, 4));
  await assertFails(save(alice, 'bob', 4, 1, 4));
  await assertFails(save(alice, 'alice', 0, 0, 0));
  await assertFails(save(alice, 'alice', 6, 1, 6));
  await assertFails(save(alice, 'alice', 2.5, 1, 2.5));
  await assertFails(save(alice, 'alice', 4, 2, 4));
  await assertFails(save(alice, 'alice', 4, 1, 5));
  await assertFails(save(alice, 'alice', 4, 1, 4, 'tv-101'));

  await assertSucceeds(save(alice, 'alice', 4, 1, 4));
  assert.deepEqual((await assertSucceeds(getDoc(vote(alice, 'alice')))).data(), { score: 4 });
  assert.deepEqual((await assertSucceeds(getDoc(totals(guest)))).data(), { count: 1, sum: 4 });
  await assertFails(getDoc(vote(bob, 'alice')));
  await assertFails(getDoc(vote(guest, 'alice')));
  await assertFails(getDocs(collection(alice, 'filmfolksTitles', 'movie-101', 'ratings')));
  await assertFails(updateDoc(vote(alice, 'alice'), { score: 2 }));
  await assertFails(save(alice, 'alice', 4, 2, 8));
  await assertFails(save(alice, 'alice', 5, 1, 4));
  await assertFails(deleteDoc(vote(alice, 'alice')));
  await assertFails(deleteDoc(totals(alice)));

  await assertSucceeds(save(bob, 'bob', 2, 2, 6));
  await assertSucceeds(save(alice, 'alice', 5, 2, 7));
  assert.deepEqual((await assertSucceeds(getDoc(totals(guest)))).data(), { count: 2, sum: 7 });
  await assertFails(save(alice, 'bob', null, 1, 5));
  await assertSucceeds(save(bob, 'bob', null, 1, 5));
  await assertSucceeds(save(alice, 'alice', null, 0, 0));
  assert.deepEqual((await assertSucceeds(getDoc(totals(guest)))).data(), { count: 0, sum: 0 });
  await assertSucceeds(save(bob, 'bob', 1, 1, 1, 'movie-102'));
  assert.deepEqual((await assertSucceeds(getDoc(totals(guest, 'movie-102')))).data(), { count: 1, sum: 1 });
});
