// Picks the database the app talks to:
// - Firestore (shared by everyone), when js/config.js has a firebaseConfig;
// - the DEMO store (js/store-local.js: this browser only), when it doesn't, or when the
//   address has ?demo, so you can try things without touching the real chronicle.
// Both offer the same small set of Firestore functions, so store.js doesn't care which it gets.
// ?emulator talks to a local Firestore emulator instead (for development).
import { firebaseConfig, FIREBASE_SDK } from './config.js';

const params = new URLSearchParams(location.search);
export const isDemo = !firebaseConfig || params.has('demo');

let backendPromise = null;
/** Resolves to { fs, db }: fs = the Firestore functions, db = the database handle to pass to them. */
export function backend() {
  if (!backendPromise) {
    backendPromise = (async () => {
      if (isDemo) {
        const fs = await import('./store-local.js');
        return { fs, db: fs.initializeFirestore() };
      }
      const [{ initializeApp }, fs] = await Promise.all([
        import(`${FIREBASE_SDK}/firebase-app.js`),
        import(`${FIREBASE_SDK}/firebase-firestore.js`),
      ]);
      const app = initializeApp(firebaseConfig);
      const db = fs.initializeFirestore(app, { ignoreUndefinedProperties: true });
      if (params.has('emulator')) fs.connectFirestoreEmulator(db, location.hostname, 8080);
      return { fs, db };
    })();
  }
  return backendPromise;
}
