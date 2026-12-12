// Firebase se configura con variables de entorno (archivo .env.local, ver .env.example).
// Sin configuración, la app funciona igual pero solo guarda en este dispositivo.

import { initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** Base de Firestore con nombre (por ejemplo gestor-de-tareas). Vacío = la base (default). */
const databaseId = (env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim() || undefined;

/** Con VITE_FIREBASE_EMULATORS=true se usa el emulador local de Firebase (para probar sin tocar la nube). */
const useEmulators = env.VITE_FIREBASE_EMULATORS === 'true';

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

let services: { app: FirebaseApp; auth: Auth; firestore: Firestore } | null = null;

export function firebase(): { app: FirebaseApp; auth: Auth; firestore: Firestore } | null {
  if (!isFirebaseConfigured) return null;
  if (!services) {
    const app = initializeApp(config);
    const auth = getAuth(app);
    const firestore = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
    if (useEmulators) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
    }
    services = { app, auth, firestore };
  }
  return services;
}
