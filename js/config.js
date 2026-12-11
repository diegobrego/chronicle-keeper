// ---------------------------------------------------------------------------
// Settings.
// ---------------------------------------------------------------------------

// Firebase web-app config: this is what shares the chronicle between everyone's phones.
// Paste the `firebaseConfig` object from the Firebase console here (see the README).
// These values are public identifiers, not secrets; the Firestore rules (firestore.rules)
// are what protect the data.
// Leave it `null` for DEMO mode: everything is saved only in your own browser.
export const firebaseConfig = null;

// Firebase's JavaScript SDK, loaded from Google's CDN only when firebaseConfig is set.
export const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/11.10.0';
