// ---------------------------------------------------------------------------
// Settings.
// ---------------------------------------------------------------------------

// Firebase web-app config: this is what shares the chronicle between everyone's phones.
// Only the config object goes here (no imports, no initializeApp: the app does that itself).
// These values are public identifiers, not secrets; the Firestore rules (firestore.rules)
// are what protect the data.
// Set it to `null` for DEMO mode: everything is saved only in your own browser.
export const firebaseConfig = {
  apiKey: "AIzaSyDnKMkQGNjSgz5F9J4FRrYOkUoCIMujjmw",
  authDomain: "oath-legacy.firebaseapp.com",
  projectId: "oath-legacy",
  storageBucket: "oath-legacy.firebasestorage.app",
  messagingSenderId: "756846697402",
  appId: "1:756846697402:web:7127db87f59b08aeb09b83",
  measurementId: "G-PX4837R6J7"
};

// Firebase's JavaScript SDK, loaded from Google's CDN only when firebaseConfig is set.
export const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/11.10.0';
