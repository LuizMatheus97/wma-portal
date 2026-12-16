import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCR-k9shroyYH1YMNuEIVk1udffwCw4f10",
  authDomain: "wma-home-solutions-system.firebaseapp.com",
  projectId: "wma-home-solutions-system",
  storageBucket: "wma-home-solutions-system.firebasestorage.app",
  messagingSenderId: "864621756816",
  appId: "1:864621756816:web:f982e2876a1b7f862b7315"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {});

export const db = getFirestore(app);
export const STATE_DOC_REF = doc(db, "wma_system", "main_state");

export {
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  getDoc,
  setDoc,
  onSnapshot
};
