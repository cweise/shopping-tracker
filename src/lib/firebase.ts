import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Werte aus der Firebase-Konsole (Projekteinstellungen → Web-App). Siehe README und .env.example.
const config = {
  // Platzhalter, damit die App ohne Werte nicht abstürzt, sondern einen Hinweis zeigt (siehe app/index.tsx)
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'fehlt',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'fehlt',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = !!(process.env.EXPO_PUBLIC_FIREBASE_API_KEY && process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID);

const app = getApps()[0] ?? initializeApp(config);
export const auth = getAuth(app);
export const db = getFirestore(app);
