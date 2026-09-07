// firebase-config.js — Firebase initialization (compat SDK for non-bundled usage)

const firebaseConfig = {
  apiKey: "AIzaSyBr7-cauGdG6QUOY2nWRXK-j2U3N0sLqWE",
  authDomain: "eventspark-1a168.firebaseapp.com",
  projectId: "eventspark-1a168",
  storageBucket: "eventspark-1a168.firebasestorage.app",
  messagingSenderId: "1029890718069",
  appId: "1:1029890718069:web:80881101b6676ec877bb3c",
  measurementId: "G-1C64X3K11M"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Global references
const db   = firebase.firestore();
const auth = firebase.auth();

// Make available globally
window.db   = db;
window.auth = auth;
