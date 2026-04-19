import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";
import { app } from "./firebase";

let analyticsPromise: Promise<Analytics | null> | null = null;

export function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!analyticsPromise) {
    analyticsPromise = isSupported().then((ok) => (ok ? getAnalytics(app) : null));
  }
  return analyticsPromise;
}
