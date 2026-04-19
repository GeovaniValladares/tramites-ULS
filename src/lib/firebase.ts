import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

/**
 * Valores por defecto (mismo proyecto que RECURSOS/firebase/config.ts).
 * `PUBLIC_FIREBASE_*` en .env sobrescribe cada campo si está definido.
 */
const DEFAULTS = {
  apiKey: "AIzaSyCVJ6fXBi9n7j6N_lICKgYEMDAXj0Psy_U",
  authDomain: "astro-auth-a86e4.firebaseapp.com",
  projectId: "astro-auth-a86e4",
  storageBucket: "astro-auth-a86e4.firebasestorage.app",
  messagingSenderId: "668011512758",
  appId: "1:668011512758:web:04e481f5464d3c8d1db717",
  measurementId: "G-JT9MWCHYF9",
} as const;

function pick(envKey: string, fallback: string): string {
  const env = import.meta.env as Record<string, string | undefined>;
  const v = env[envKey];
  if (v != null && String(v).trim() !== "") return String(v);
  return fallback;
}

const firebaseConfig = {
  apiKey: pick("PUBLIC_FIREBASE_API_KEY", DEFAULTS.apiKey),
  authDomain: pick("PUBLIC_FIREBASE_AUTH_DOMAIN", DEFAULTS.authDomain),
  projectId: pick("PUBLIC_FIREBASE_PROJECT_ID", DEFAULTS.projectId),
  storageBucket: pick("PUBLIC_FIREBASE_STORAGE_BUCKET", DEFAULTS.storageBucket),
  messagingSenderId: pick("PUBLIC_FIREBASE_MESSAGING_SENDER_ID", DEFAULTS.messagingSenderId),
  appId: pick("PUBLIC_FIREBASE_APP_ID", DEFAULTS.appId),
  measurementId: pick("PUBLIC_FIREBASE_MEASUREMENT_ID", DEFAULTS.measurementId),
};

function getFirebaseApp(): FirebaseApp {
  if (getApps().length) return getApp();
  return initializeApp(firebaseConfig);
}

/** App secundaria: crear otro usuario sin cerrar la sesión del superadmin. */
const AUX_APP_NAME = "UserCreationAux";

function getAuxFirebaseApp(): FirebaseApp {
  const apps = getApps();
  const found = apps.find((a) => a.name === AUX_APP_NAME);
  if (found) return found;
  return initializeApp(firebaseConfig, AUX_APP_NAME);
}

export const app = getFirebaseApp();
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);
export const userCreationAuth: Auth = getAuth(getAuxFirebaseApp());

if (typeof window !== "undefined") {
  auth.languageCode = "es";
  userCreationAuth.languageCode = "es";
}
