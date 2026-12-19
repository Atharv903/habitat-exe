import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  setPersistence,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  getDocs,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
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

export function isEmulatorActive(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  if (!isLocalHost) return false;
  if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true') return true;
  if (import.meta.env.DEV && window.location.search.includes('emulator=1')) {
    return true;
  }
  return false;
}

function getEmulatorPorts(): { authPort: number; firestorePort: number } {
  if (typeof window === 'undefined') {
    return { authPort: 9099, firestorePort: 8080 };
  }
  const params = new URLSearchParams(window.location.search);
  const authPort = Number(
    params.get('authPort') || import.meta.env.VITE_AUTH_EMULATOR_PORT || 9099
  );
  const firestorePort = Number(
    params.get('firestorePort') || import.meta.env.VITE_FIRESTORE_EMULATOR_PORT || 8080
  );
  return {
    authPort: Number.isFinite(authPort) ? authPort : 9099,
    firestorePort: Number.isFinite(firestorePort) ? firestorePort : 8080,
  };
}

export function isFirebaseConfigured(): boolean {
  if (isEmulatorActive()) return true;
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId &&
      !String(firebaseConfig.apiKey).startsWith('your_')
  );
}

export function getFirebaseRuntimeInfo(): {
  projectId: string;
  authDomain: string;
  appId: string;
  emulatorActive: boolean;
  initNotes: string[];
} {
  return {
    projectId: String(firebaseConfig.projectId || (isEmulatorActive() ? 'demo-habitat' : 'unconfigured')),
    authDomain: String(firebaseConfig.authDomain || 'localhost'),
    appId: String(firebaseConfig.appId || ''),
    emulatorActive: isEmulatorActive(),
    initNotes: [...initNotes],
  };
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let emulatorsConnected = false;
const initNotes: string[] = [];

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} | null {
  if (!isFirebaseConfigured()) {
    return null;
  }

  const useEmulator = isEmulatorActive();
  const effectiveConfig = useEmulator
    ? {
        apiKey: firebaseConfig.apiKey || 'demo-emulator-api-key',
        authDomain: firebaseConfig.authDomain || 'localhost',
        projectId: firebaseConfig.projectId || 'demo-habitat',
        storageBucket: firebaseConfig.storageBucket || 'demo-habitat.appspot.com',
        messagingSenderId: firebaseConfig.messagingSenderId || '000000000000',
        appId: firebaseConfig.appId || '1:000000000000:web:emulator',
      }
    : firebaseConfig;

  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(effectiveConfig);
    authInstance = getAuth(appInstance);
    setPersistence(authInstance, browserLocalPersistence).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Auth persistence fallback';
      initNotes.push(`Auth persistence warning: ${msg}`);
    });
    try {
      const tabManager = Capacitor.isNativePlatform()
        ? persistentSingleTabManager({})
        : persistentMultipleTabManager();
      dbInstance = useEmulator
        ? initializeFirestore(appInstance, {
            experimentalForceLongPolling: true,
            localCache: persistentLocalCache({ tabManager }),
          })
        : initializeFirestore(appInstance, {
            experimentalAutoDetectLongPolling: true,
            localCache: persistentLocalCache({ tabManager }),
          });
    } catch (err1: unknown) {
      const msg1 = err1 instanceof Error ? err1.message : 'persistentLocalCache failed';
      initNotes.push(`Firestore persistent cache fallback: ${msg1}`);
      try {
        dbInstance = initializeFirestore(appInstance, {
          experimentalAutoDetectLongPolling: true,
          localCache: memoryLocalCache(),
        });
      } catch (err2: unknown) {
        const msg2 = err2 instanceof Error ? err2.message : 'memoryLocalCache fallback';
        initNotes.push(`Firestore getFirestore fallback: ${msg2}`);
        dbInstance = getFirestore(appInstance);
      }
    }

    if (useEmulator && !emulatorsConnected && authInstance && dbInstance) {
      const { authPort, firestorePort } = getEmulatorPorts();
      connectAuthEmulator(authInstance, `http://127.0.0.1:${authPort}`, {
        disableWarnings: true,
      });
      connectFirestoreEmulator(dbInstance, '127.0.0.1', firestorePort);
      emulatorsConnected = true;
      initNotes.push(`Connected to Firebase Emulators (auth:${authPort}, firestore:${firestorePort})`);
    }
  }

  return {
    app: appInstance!,
    auth: authInstance!,
    db: dbInstance!,
  };
}

/**
 * Localhost-only emulator login helper used by multi-device Playwright tests
 * to sign two isolated contexts into the exact same Firebase Auth Emulator UID.
 */
export async function signInEmulatorAccount(
  email: string,
  password: string,
  displayName = 'Emulator Tester'
): Promise<User> {
  if (!isEmulatorActive()) {
    throw new Error('Emulator sign-in is disabled outside localhost emulator mode.');
  }
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase services unavailable.');
  }

  const createAccount = async () => {
    const created = await createUserWithEmailAndPassword(services.auth, email, password);
    if (displayName) {
      await updateProfile(created.user, { displayName });
    }
    return created.user;
  };

  try {
    const cred = await signInWithEmailAndPassword(services.auth, email, password);
    return cred.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/invalid-login-credentials'
    ) {
      try {
        return await createAccount();
      } catch (createErr: unknown) {
        const createCode = (createErr as { code?: string })?.code ?? '';
        if (createCode === 'auth/email-already-in-use') {
          const retry = await signInWithEmailAndPassword(services.auth, email, password);
          return retry.user;
        }
        throw createErr;
      }
    }
    throw err;
  }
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

interface HabitatAuthNativePlugin {
  signInWithGoogle(options?: {
    preferLegacy?: boolean;
    serverClientId?: string;
  }): Promise<{
    idToken: string;
    email?: string;
    displayName?: string;
    source?: string;
  }>;
  signOut(): Promise<void>;
}

const HabitatAuth = registerPlugin<HabitatAuthNativePlugin>('HabitatAuth');

function isNativeCancelError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'SIGN_IN_CANCELLED' ||
    /sign-in cancelled|12501|user_canceled|canceled by the user|activity is cancelled/i.test(msg)
  );
}

async function nativeGoogleIdTokenWithFallback(): Promise<string> {
  try {
    const direct = await HabitatAuth.signInWithGoogle();
    if (direct?.idToken) {
      return direct.idToken;
    }
  } catch (directErr: unknown) {
    if (isNativeCancelError(directErr)) {
      throw new Error('Sign-in cancelled.', { cause: directErr });
    }
    const directMsg = directErr instanceof Error ? directErr.message : String(directErr);
    if (!/not implemented|unimplemented/i.test(directMsg)) {
      throw new Error(directMsg, { cause: directErr });
    }
  }

  // Secondary fallback only if running inside an older APK shell without HabitatAuthPlugin
  try {
    const res = await FirebaseAuthentication.signInWithGoogle({
      skipNativeAuth: true,
    });
    if (res.credential?.idToken) return res.credential.idToken;
  } catch (nativeErr: unknown) {
    if (isNativeCancelError(nativeErr)) {
      throw new Error('Sign-in cancelled.', { cause: nativeErr });
    }
    const msg = nativeErr instanceof Error ? nativeErr.message : String(nativeErr);
    if (/not implemented|not installed/i.test(msg)) {
      throw new Error(
        'Native Firebase Auth could not initialize because android/app/google-services.json was missing when this APK was built.',
        { cause: nativeErr }
      );
    }
    try {
      const legacy = await FirebaseAuthentication.signInWithGoogle({
        skipNativeAuth: true,
        useCredentialManager: false,
      });
      if (legacy.credential?.idToken) return legacy.credential.idToken;
    } catch (legacyErr: unknown) {
      if (isNativeCancelError(legacyErr)) {
        throw new Error('Sign-in cancelled.', { cause: legacyErr });
      }
      const legacyMsg = legacyErr instanceof Error ? legacyErr.message : String(legacyErr);
      throw new Error(
        `Google Sign-In failed (${legacyMsg}). Ensure a Google account is signed in on this phone.`,
        { cause: legacyErr }
      );
    }
  }

  throw new Error(
    'Native Google Sign-In did not return an ID token. Verify google-services.json and SHA-1 setup in Firebase Console.'
  );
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

  if (Capacitor.isNativePlatform()) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error(
        'Internet connection required for your first Google Sign-In. Once signed in, the app works offline.'
      );
    }
    const idToken = await nativeGoogleIdTokenWithFallback();
    const credential = GoogleAuthProvider.credential(idToken);
    try {
      const cred = await signInWithCredential(services.auth, credential);
      return cred.user;
    } catch (fbErr: unknown) {
      const code = (fbErr as { code?: string })?.code ?? '';
      const msg = fbErr instanceof Error ? fbErr.message : String(fbErr);
      throw new Error(
        code ? `Firebase credential sign-in failed (${code}): ${msg}` : `Firebase credential sign-in failed: ${msg}`,
        { cause: fbErr }
      );
    }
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
  if (Capacitor.isNativePlatform()) return null;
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
  try {
    localStorage.removeItem('habitat_exe_preview_session');
  } catch {
    // Ignore storage errors
  }
  const services = getFirebaseServices();
  if (!services) return;
  if (Capacitor.isNativePlatform()) {
    await Promise.allSettled([
      HabitatAuth.signOut(),
      FirebaseAuthentication.signOut(),
    ]);
  }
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
      if (Capacitor.isNativePlatform()) {
        const idToken = await nativeGoogleIdTokenWithFallback();
        await reauthenticateWithCredential(
          currentUser,
          GoogleAuthProvider.credential(idToken)
        );
        await deleteUser(currentUser);
        return;
      }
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
