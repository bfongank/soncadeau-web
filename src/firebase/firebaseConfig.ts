// Firebase reste utilisé pour l'authentification et la base de données.
// Les médias (photos, vidéos, fichiers) passent par ImageKit : voir src/lib/imagekit.ts
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: 'AIzaSyDGBf-zUQk3p8q5GsjLQy0k05vQf9j6IDY',
  authDomain: 'soncadeau-a01ed.firebaseapp.com',
  databaseURL: 'https://soncadeau-a01ed-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'soncadeau-a01ed',
  storageBucket: 'soncadeau-a01ed.appspot.com',
  messagingSenderId: '273601505110',
  appId: '1:273601505110:web:70c91e32eda2d2950f18f7',
  measurementId: 'G-343HL06VH7',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const database = getDatabase(app);
export const googleProvider = new GoogleAuthProvider();

// Développement local uniquement : VITE_FIREBASE_EMULATOR=1 branche les émulateurs Firebase.
if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(database, '127.0.0.1', 9000);
}
