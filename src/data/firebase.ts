// Firebase se configura con variables de entorno (archivo .env.local, ver .env.example).
// Sin configuración, la app funciona igual pero solo guarda en este dispositivo.

import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | null = null;

export function firebase(): { app: FirebaseApp; auth: Auth; firestore: Firestore } | null {
  if (!isFirebaseConfigured) return null;
  app ??= initializeApp(config);
  return { app, auth: getAuth(app), firestore: getFirestore(app) };
}
