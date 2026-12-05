import { initializeApp, getApps, getApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const emulated = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATOR === '1';
const config = (() => {
  if (emulated) return { apiKey: 'demo-filmfolks', authDomain: 'demo-filmfolks.firebaseapp.com', projectId: 'demo-filmfolks', appId: '1:1:web:filmfolks-demo' };
  try {
    const input = JSON.parse(import.meta.env.VITE_FIREBASE_WEB_CONFIG || 'null');
    if (!input || !['apiKey', 'authDomain', 'projectId', 'appId'].every(key => typeof input[key] === 'string' && input[key].trim())) return null;
    // Only browser SDK settings are used. Never spread service-account settings.
    return { apiKey: input.apiKey, authDomain: input.authDomain, projectId: input.projectId, appId: input.appId };
  } catch { return null; }
})();
const name = 'filmfolks';
const app = config ? (getApps().some(item => item.name === name) ? getApp(name) : initializeApp(config, name)) : null;

export const auth = app ? getAuth(app) : null;
// Authentication can be deployed separately. Never access Firestore before its rules are published.
export const db = app && (emulated || import.meta.env.VITE_FIREBASE_DATA_ENABLED === '1') ? getFirestore(app) : null;
export const accountsEnabled = Boolean(app);
if (emulated && app && !globalThis.__filmfolksEmulatorsAttached) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  globalThis.__filmfolksEmulatorsAttached = true;
}
