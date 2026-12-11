// ---------------------------------------------------------------------------
// Settings.
// ---------------------------------------------------------------------------

// Firebase web-app config: this is what shares the chronicle between everyone's phones.
// Paste the `firebaseConfig` object from the Firebase console here (see the README).
// These values are public identifiers, not secrets; the Firestore rules (firestore.rules)
// are what protect the data.
// Leave it `null` for DEMO mode: everything is saved only in your own browser.
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDnKMkQGNjSgz5F9J4FRrYOkUoCIMujjmw",
  authDomain: "oath-legacy.firebaseapp.com",
  projectId: "oath-legacy",
  storageBucket: "oath-legacy.firebasestorage.app",
  messagingSenderId: "756846697402",
  appId: "1:756846697402:web:7127db87f59b08aeb09b83",
  measurementId: "G-PX4837R6J7"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

// Firebase's JavaScript SDK, loaded from Google's CDN only when firebaseConfig is set.
export const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/11.10.0';
