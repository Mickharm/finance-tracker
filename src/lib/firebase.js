import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from 'firebase/firestore';
import { firebaseConfig, appId, LEDGER_ID } from './firebaseConfig';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Persistent local cache: onSnapshot serves cached docs from IndexedDB instantly
// on app restart, then syncs from the server in the background. This is the main
// reason cold-starts can show the home screen near-instantly.
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

export { auth, db, appId, LEDGER_ID };
