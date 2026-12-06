import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  deleteUser,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  getDocs,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId &&
      !String(firebaseConfig.apiKey).startsWith('your_')
  );
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} | null {
  if (!isFirebaseConfigured()) {
    return null;
  }

  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    setPersistence(authInstance, browserLocalPersistence).catch(() => {
      // Fallback safely if browser blocks IndexedDB auth persistence
    });
    try {
      dbInstance = initializeFirestore(appInstance, {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      try {
        dbInstance = initializeFirestore(appInstance, {
          experimentalAutoDetectLongPolling: true,
          localCache: memoryLocalCache(),
        });
      } catch {
        dbInstance = getFirestore(appInstance);
      }
    }
  }

  return {
    app: appInstance!,
    auth: authInstance!,
    db: dbInstance!,
  };
}

function isEmbeddedInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|MicroMessenger|LinkedIn/i.test(ua);
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

/**
 * Signs in with Google using signInWithPopup first (even on mobile Safari/Chrome,
 * avoiding cross-origin redirect cookie partitioning on third-party hosts),
 * falling back to signInWithRedirect only in embedded WebViews or popup-blocked cases.
 */
export async function signInWithGoogle(): Promise<User | null> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured. Add VITE_FIREBASE_* variables to .env.');
  }
  const provider = createGoogleProvider();

  if (isEmbeddedInAppBrowser()) {
    await signInWithRedirect(services.auth, provider);
    return null;
  }

  try {
    const cred = await signInWithPopup(services.auth, provider);
    return cred.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-browser'
    ) {
      await signInWithRedirect(services.auth, provider);
      return null;
    }
    throw err;
  }
}

export async function resolveAuthRedirectResult(): Promise<User | null> {
  const services = getFirebaseServices();
  if (!services) return null;
  const result = await getRedirectResult(services.auth);
  return result?.user ?? null;
}

export function subscribeToAuthState(
  callback: (user: User | null) => void
): () => void {
  const services = getFirebaseServices();
  if (!services) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(services.auth, callback);
}

export async function signOutFirebase(): Promise<void> {
  const services = getFirebaseServices();
  if (!services) return;
  await signOut(services.auth);
}

/**
 * Deletes all user subcollections in Firestore and removes the Firebase Auth user.
 * If Firebase requires recent authentication, triggers Google reauthentication.
 */
export async function deleteAccountAndAllData(uid: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services) return;
  const { auth, db } = services;
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('No matching signed-in user found.');
  }

  const subcollections = ['habits', 'completions', 'settings', 'achievements'];
  for (const name of subcollections) {
    const snap = await getDocs(collection(db, 'users', uid, name));
    if (!snap.empty) {
      // Chunk batches under Firestore's 500-op limit
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of docs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
    }
  }

  try {
    await deleteUser(currentUser);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/requires-recent-login') {
      const provider = createGoogleProvider();
      if (isEmbeddedInAppBrowser()) {
        await reauthenticateWithRedirect(currentUser, provider);
        return;
      }
      await reauthenticateWithPopup(currentUser, provider);
      await deleteUser(currentUser);
      return;
    }
    throw err;
  }
}
