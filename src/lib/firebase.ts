// src/lib/firebase.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyA4BSil5Suxqsi0VGOL2zvYyhowbebCt7Y",
  authDomain: "gastos-de-ruta.firebaseapp.com",
  projectId: "gastos-de-ruta",
  storageBucket: "gastos-de-ruta.appspot.com",
  messagingSenderId: "497795022453",
  appId: "1:497795022453:web:4bb994bdec1d5dab1b423c"
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const auth = getAuth(app);