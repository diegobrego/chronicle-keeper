// Connects to Firebase.
// - On Firebase Hosting the project config is read from /__/firebase/init.json, so there is nothing to paste.
// - Anywhere else, put the config in /firebase-config.json (see README).
// - On localhost the app talks to the local Firestore emulator (npm run dev), no Firebase account needed.
import { initializeApp } from 'firebase/app';
import { initializeFirestore, connectFirestoreEmulator } from 'firebase/firestore';

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname) && !new URLSearchParams(location.search).has('prod');

async function loadConfig() {
  if (LOCAL) return { projectId: 'demo-chronicle-keeper', apiKey: 'demo-key', appId: 'demo' };
  for (const url of ['/__/firebase/init.json', '/firebase-config.json']) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch { /* try the next one */ }
  }
  throw new Error('Firebase is not configured for this site. See the README: "Host it on Firebase".');
}

let dbPromise = null;
export function getDb() {
  if (!dbPromise) {
    dbPromise = loadConfig().then((config) => {
      const app = initializeApp(config);
      const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
      if (LOCAL) connectFirestoreEmulator(db, location.hostname, Number(window.FIRESTORE_EMULATOR_PORT || 8080));
      return db;
    });
  }
  return dbPromise;
}

export const isLocal = LOCAL;
