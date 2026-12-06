import {
  clearIndexedDbPersistence,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  onSnapshotsInSync,
  serverTimestamp,
  setDoc,
  terminate,
  Timestamp,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { getFirebaseServices } from './firebase';
import {
  DEFAULT_SETTINGS,
  hasDeviceSettingsForUser,
  mergeRemoteSettingsWithDeviceLock,
  saveDeviceSettingsForUser,
  useHabitatStore,
} from '../store/useHabitatStore';
import type {
  Completion,
  Habit,
  UnlockedAchievement,
  UserSettings,
} from '../types/habitat';

const PREVIEW_STORAGE_KEY = 'habitat_exe_preview_data_v1';
const UID_CACHE_PREFIX = 'habitat_uid_cache_';

interface PreviewSnapshot {
  habits: Habit[];
  completions: Record<string, Completion>;
  settings: UserSettings;
  unlockedAchievements: UnlockedAchievement[];
}

let activeSyncUid: string | null = null;
let inFlightWrites = 0;
let hasPendingCacheWrites = false;
let hasServerHandshake = false;
let lastSyncErrorMessage: string | null = null;
let activeForceSyncFn: (() => Promise<void>) | null = null;
let diagHabits = 'wait';
let diagCompletions = 'wait';
let diagSettings = 'wait';

const pendingHabitUpserts = new Map<string, Habit>();
const pendingHabitDeletes = new Set<string>();
const pendingCompletionUpserts = new Map<string, Completion>();
const pendingCompletionDeletes = new Set<string>();

function resetPendingSyncState(): void {
  inFlightWrites = 0;
  hasPendingCacheWrites = false;
  hasServerHandshake = false;
  lastSyncErrorMessage = null;
  diagHabits = 'wait';
  diagCompletions = 'wait';
  diagSettings = 'wait';
  pendingHabitUpserts.clear();
  pendingHabitDeletes.clear();
  pendingCompletionUpserts.clear();
  pendingCompletionDeletes.clear();
}

function updateDiagnostics(): void {
  useHabitatStore
    .getState()
    .setSyncDiagnostics(
      `habits:${diagHabits} | comp:${diagCompletions} | prefs:${diagSettings} | pending:${hasPendingCacheWrites ? 'yes' : 'no'} | writes:${inFlightWrites}`
    );
}

function refreshSyncState(): void {
  const store = useHabitatStore.getState();
  updateDiagnostics();
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    store.setSyncState('offline', lastSyncErrorMessage);
    return;
  }
  if (lastSyncErrorMessage) {
    store.setSyncState('error', lastSyncErrorMessage);
    return;
  }
  if (!hasServerHandshake || inFlightWrites > 0 || hasPendingCacheWrites) {
    store.setSyncState('syncing');
    return;
  }
  store.setSyncState('synced');
}

export async function forceServerSync(): Promise<void> {
  if (activeForceSyncFn) {
    await activeForceSyncFn();
  }
}

export async function resetLocalSyncCache(uid: string): Promise<void> {
  if (typeof localStorage !== 'undefined' && uid) {
    try {
      localStorage.removeItem(`${UID_CACHE_PREFIX}${uid}`);
    } catch {
      // Ignore
    }
  }
  const services = getFirebaseServices();
  if (services) {
    try {
      await terminate(services.db);
      await clearIndexedDbPersistence(services.db);
    } catch {
      // Best-effort clear; reload will reinitialize
    }
  }
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

function persistUidCacheFor(uid: string | undefined): void {
  if (typeof localStorage === 'undefined' || !uid) return;
  try {
    const s = useHabitatStore.getState();
    localStorage.setItem(
      `${UID_CACHE_PREFIX}${uid}`,
      JSON.stringify({
        habits: s.habits,
        completions: s.completions,
        settings: s.settings,
        unlockedAchievements: s.unlockedAchievements,
      })
    );
  } catch {
    // Ignore quota errors
  }
}

function readTimestampMs(value: unknown, fallback = Date.now()): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Strips `undefined` properties recursively from plain objects/arrays so
 * Firestore setDoc never fails while preserving FieldValue / Timestamp / Date.
 */
export function stripUndefined<T extends Record<string, unknown>>(obj: T): DocumentData {
  const out: DocumentData = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      out[k] = v
        .filter((item) => item !== undefined)
        .map((item) => (isPlainObject(item) ? stripUndefined(item) : item));
    } else if (isPlainObject(v)) {
      out[k] = stripUndefined(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function savePreviewStoreToLocal(): void {
  if (typeof localStorage === 'undefined') return;
  const s = useHabitatStore.getState();
  const payload: PreviewSnapshot = {
    habits: s.habits,
    completions: s.completions,
    settings: s.settings,
    unlockedAchievements: s.unlockedAchievements,
  };
  try {
    localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPreviewStoreFromLocal(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<PreviewSnapshot>;
    const store = useHabitatStore.getState();
    if (Array.isArray(parsed.habits)) store.setHabits(parsed.habits);
    if (parsed.completions && typeof parsed.completions === 'object') {
      store.setCompletions(parsed.completions);
    }
    if (parsed.settings && typeof parsed.settings === 'object') {
      const uid = store.user?.uid;
      const scoped = uid
        ? mergeRemoteSettingsWithDeviceLock(parsed.settings, uid)
        : parsed.settings;
      store.setSettings({ ...DEFAULT_SETTINGS, ...store.settings, ...scoped });
    }
    if (Array.isArray(parsed.unlockedAchievements)) {
      store.setUnlockedAchievements(parsed.unlockedAchievements);
    }
  } catch {
    // Ignore malformed local cache
  }
}

export function clearPreviewStoreFromLocal(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(PREVIEW_STORAGE_KEY);
}

let lastMonotonicTs = 0;
function nextTimestampMs(): number {
  const now = Date.now();
  lastMonotonicTs = now > lastMonotonicTs ? now : lastMonotonicTs + 1;
  return lastMonotonicTs;
}

/**
 * Starts realtime Firestore listeners for `users/{uid}/habits`, `completions`,
 * `settings`, and `achievements`, plus online/offline & pending-write tracking.
 */
export function startUserSync(uid: string, isPreview = false): () => void {
  const store = useHabitatStore.getState();

  const updateNetworkState = () => {
    if (isPreview) {
      const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
      const current = useHabitatStore.getState().syncState;
      if (!online) {
        useHabitatStore.getState().setSyncState('offline');
      } else if (current === 'offline') {
        useHabitatStore.getState().setSyncState('synced');
      }
      return;
    }
    refreshSyncState();
  };

  window.addEventListener('online', updateNetworkState);
  window.addEventListener('offline', updateNetworkState);

  if (isPreview) {
    loadPreviewStoreFromLocal();
    store.setInitialSyncReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREVIEW_STORAGE_KEY) {
        loadPreviewStoreFromLocal();
      }
    };
    window.addEventListener('storage', onStorage);
    updateNetworkState();
    return () => {
      window.removeEventListener('online', updateNetworkState);
      window.removeEventListener('offline', updateNetworkState);
      window.removeEventListener('storage', onStorage);
    };
  }

  const services = getFirebaseServices();
  if (!services) {
    store.setSyncState('offline', 'Firebase not configured');
    return () => {
      window.removeEventListener('online', updateNetworkState);
      window.removeEventListener('offline', updateNetworkState);
    };
  }

  if (activeSyncUid !== uid) {
    resetPendingSyncState();
    activeSyncUid = uid;
  }

  const { db } = services;
  store.setInitialSyncReady(false);
  refreshSyncState();

  // Instant local hydration per uid so returning users never wait on network
  const uidCacheKey = `${UID_CACHE_PREFIX}${uid}`;
  try {
    const cachedRaw = localStorage.getItem(uidCacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as Partial<PreviewSnapshot>;
      if (Array.isArray(parsed.habits)) store.setHabits(parsed.habits);
      if (parsed.completions && typeof parsed.completions === 'object') {
        store.setCompletions(parsed.completions);
      }
      if (parsed.settings && typeof parsed.settings === 'object') {
        const scoped = mergeRemoteSettingsWithDeviceLock(parsed.settings, uid);
        store.setSettings({ ...DEFAULT_SETTINGS, ...store.settings, ...scoped });
      }
      if (Array.isArray(parsed.unlockedAchievements)) {
        store.setUnlockedAchievements(parsed.unlockedAchievements);
      }
      store.setInitialSyncReady(true);
    }
  } catch {
    // Ignore malformed cache
  }

  let habitsLoaded = false;
  let completionsLoaded = false;
  let settingsLoaded = false;
  let habitsPending = false;
  let completionsPending = false;
  let settingsPending = false;

  const updatePendingFlags = () => {
    hasPendingCacheWrites = habitsPending || completionsPending || settingsPending;
    refreshSyncState();
  };

  const maybeMarkReady = () => {
    if (habitsLoaded && completionsLoaded && settingsLoaded) {
      hasServerHandshake = true;
      useHabitatStore.getState().setInitialSyncReady(true);
      refreshSyncState();
    }
  };

  // Never block the UI longer than 2.5s if Firestore handshake is slow/blocked
  const syncTimeout = window.setTimeout(() => {
    useHabitatStore.getState().setInitialSyncReady(true);
  }, 2500);

  const isOnline = () =>
    typeof navigator === 'undefined' ? true : navigator.onLine;

  let disposed = false;

  const applyHabitsSnap = (snap: QuerySnapshot) => {
    if (disposed) return;
    const localMap = new Map(
      useHabitatStore.getState().habits.map((h) => [h.id, h])
    );
    const nextMap = new Map<string, Habit>();

    snap.forEach((d) => {
      if (pendingHabitDeletes.has(d.id)) return;
      const data = d.data({ serverTimestamps: 'estimate' });
      const remoteUpdated = readTimestampMs(
        data.updatedAt,
        localMap.get(d.id)?.updatedAt ?? Date.now()
      );
      const pending = pendingHabitUpserts.get(d.id);
      if (pending && (d.metadata.hasPendingWrites || pending.updatedAt > remoteUpdated)) {
        nextMap.set(d.id, pending);
        return;
      }
      const existing = localMap.get(d.id);
      // LWW check: keep local optimistic item if strictly newer and pending
      if (
        d.metadata.hasPendingWrites &&
        existing &&
        existing.updatedAt > remoteUpdated
      ) {
        nextMap.set(d.id, existing);
        return;
      }
      nextMap.set(d.id, {
        ...(data as Omit<Habit, 'id' | 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: readTimestampMs(data.createdAt, remoteUpdated),
        updatedAt: remoteUpdated,
      });
    });

    for (const [id, pending] of pendingHabitUpserts) {
      if (!pendingHabitDeletes.has(id) && !nextMap.has(id)) {
        nextMap.set(id, pending);
      }
    }

    useHabitatStore.getState().setHabits(Array.from(nextMap.values()));
    habitsPending = snap.metadata.hasPendingWrites;
    diagHabits = snap.metadata.fromCache ? 'cache' : 'server';
    if (!snap.metadata.fromCache || !isOnline()) {
      habitsLoaded = true;
      if (!snap.metadata.fromCache) {
        lastSyncErrorMessage = null;
      }
      maybeMarkReady();
    }
    updatePendingFlags();
  };

  const applyCompletionsSnap = (snap: QuerySnapshot) => {
    if (disposed) return;
    const prev = useHabitatStore.getState().completions;
    const next: Record<string, Completion> = {};
    snap.forEach((d) => {
      if (pendingCompletionDeletes.has(d.id)) return;
      const data = d.data({ serverTimestamps: 'estimate' });
      const remoteUpdated = readTimestampMs(
        data.updatedAt,
        prev[d.id]?.updatedAt ?? Date.now()
      );
      const pending = pendingCompletionUpserts.get(d.id);
      if (pending && (d.metadata.hasPendingWrites || pending.updatedAt > remoteUpdated)) {
        next[d.id] = pending;
        return;
      }
      const existing = prev[d.id];
      if (
        d.metadata.hasPendingWrites &&
        existing &&
        existing.updatedAt > remoteUpdated
      ) {
        next[d.id] = existing;
        return;
      }
      next[d.id] = {
        ...(data as Omit<Completion, 'id' | 'updatedAt'>),
        id: d.id,
        updatedAt: remoteUpdated,
      };
    });

    for (const [id, pending] of pendingCompletionUpserts) {
      if (!pendingCompletionDeletes.has(id) && !next[id]) {
        next[id] = pending;
      }
    }

    useHabitatStore.getState().setCompletions(next);
    completionsPending = snap.metadata.hasPendingWrites;
    diagCompletions = snap.metadata.fromCache ? 'cache' : 'server';
    if (!snap.metadata.fromCache || !isOnline()) {
      completionsLoaded = true;
      if (!snap.metadata.fromCache) {
        lastSyncErrorMessage = null;
      }
      maybeMarkReady();
    }
    updatePendingFlags();
  };

  const applySettingsSnap = (snap: DocumentSnapshot) => {
    if (disposed) return;
    settingsPending = snap.metadata.hasPendingWrites;
    diagSettings = snap.metadata.fromCache ? 'cache' : 'server';
    if (!snap.metadata.fromCache || !isOnline()) {
      settingsLoaded = true;
      if (!snap.metadata.fromCache) {
        lastSyncErrorMessage = null;
      }
      maybeMarkReady();
    }
    updatePendingFlags();

    if (!snap.exists()) return;
    const data = snap.data({ serverTimestamps: 'estimate' }) as Partial<UserSettings>;
    const remoteUpdated = readTimestampMs(data.updatedAt, 0);
    const hadDeviceSettings = hasDeviceSettingsForUser(uid);
    const currentSettings = useHabitatStore.getState().settings;
    const shouldAdoptRemote =
      remoteUpdated >= currentSettings.updatedAt ||
      !hadDeviceSettings ||
      (Boolean(data.onboardingCompleted) &&
        !currentSettings.onboardingCompleted &&
        !snap.metadata.hasPendingWrites);
    if (shouldAdoptRemote) {
      const filtered = mergeRemoteSettingsWithDeviceLock(data, uid);
      useHabitatStore.getState().setSettings({
        ...filtered,
        updatedAt: Math.max(currentSettings.updatedAt, remoteUpdated),
      });
      if (!hadDeviceSettings) {
        saveDeviceSettingsForUser(uid, useHabitatStore.getState().settings);
      }
    }
  };

  const applyAchievementsSnap = (snap: QuerySnapshot) => {
    if (disposed) return;
    const list: UnlockedAchievement[] = [];
    snap.forEach((d) => {
      const data = d.data({ serverTimestamps: 'estimate' });
      list.push({
        id: d.id,
        unlockedAt: readTimestampMs(data.unlockedAt, Date.now()),
        habitId: typeof data.habitId === 'string' ? data.habitId : undefined,
      });
    });
    useHabitatStore.getState().setUnlockedAchievements(list);
  };

  const syncFromServerNow = async () => {
    if (disposed || !isOnline()) return;
    try {
      const [habitsSnap, completionsSnap, settingsSnap, achievementsSnap] =
        await Promise.all([
          getDocsFromServer(collection(db, 'users', uid, 'habits')),
          getDocsFromServer(collection(db, 'users', uid, 'completions')),
          getDocFromServer(doc(db, 'users', uid, 'settings', 'preferences')),
          getDocsFromServer(collection(db, 'users', uid, 'achievements')),
        ]);
      if (disposed) return;
      applyHabitsSnap(habitsSnap);
      applyCompletionsSnap(completionsSnap);
      applySettingsSnap(settingsSnap);
      applyAchievementsSnap(achievementsSnap);
      persistUidCacheFor(uid);
    } catch (err: unknown) {
      if (disposed) return;
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : 'Server sync failed.';
      lastSyncErrorMessage = code ? `${code}: ${msg}` : msg;
      refreshSyncState();
    }
  };

  activeForceSyncFn = syncFromServerNow;
  void syncFromServerNow();

  const unsubHabits = onSnapshot(
    collection(db, 'users', uid, 'habits'),
    { includeMetadataChanges: true },
    applyHabitsSnap,
    (err) => {
      habitsLoaded = true;
      diagHabits = 'err';
      maybeMarkReady();
      lastSyncErrorMessage = err.message;
      refreshSyncState();
    }
  );

  const unsubCompletions = onSnapshot(
    collection(db, 'users', uid, 'completions'),
    { includeMetadataChanges: true },
    applyCompletionsSnap,
    (err) => {
      completionsLoaded = true;
      diagCompletions = 'err';
      maybeMarkReady();
      lastSyncErrorMessage = err.message;
      refreshSyncState();
    }
  );

  const unsubSettings = onSnapshot(
    doc(db, 'users', uid, 'settings', 'preferences'),
    { includeMetadataChanges: true },
    applySettingsSnap,
    (err) => {
      settingsLoaded = true;
      diagSettings = 'err';
      maybeMarkReady();
      lastSyncErrorMessage = err.message;
      refreshSyncState();
    }
  );

  const unsubAchievements = onSnapshot(
    collection(db, 'users', uid, 'achievements'),
    applyAchievementsSnap,
    (err) => {
      lastSyncErrorMessage = err.message;
      refreshSyncState();
    }
  );

  const unsubInSync = onSnapshotsInSync(db, () => {
    persistUidCacheFor(uid);
    refreshSyncState();
  });

  return () => {
    disposed = true;
    if (activeForceSyncFn === syncFromServerNow) {
      activeForceSyncFn = null;
    }
    window.clearTimeout(syncTimeout);
    window.removeEventListener('online', updateNetworkState);
    window.removeEventListener('offline', updateNetworkState);
    unsubHabits();
    unsubCompletions();
    unsubSettings();
    unsubAchievements();
    unsubInSync();
    if (activeSyncUid === uid) {
      activeSyncUid = null;
      resetPendingSyncState();
    }
  };
}

function dispatchWrite(
  label: string,
  op: () => Promise<unknown>,
  onSettled?: () => void
): void {
  inFlightWrites += 1;
  refreshSyncState();
  let promise: Promise<unknown>;
  try {
    promise = op();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : `${label} failed.`;
    lastSyncErrorMessage = msg;
    useHabitatStore.getState().pushToast({
      title: 'Cloud Sync Error',
      message: msg,
      kind: 'error',
    });
    onSettled?.();
    inFlightWrites = Math.max(0, inFlightWrites - 1);
    refreshSyncState();
    return;
  }

  void promise
    .then(() => {
      lastSyncErrorMessage = null;
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : `${label} failed.`;
      lastSyncErrorMessage = msg;
      useHabitatStore.getState().pushToast({
        title: 'Cloud Sync Error',
        message: msg,
        kind: 'error',
      });
    })
    .finally(() => {
      onSettled?.();
      inFlightWrites = Math.max(0, inFlightWrites - 1);
      refreshSyncState();
    });
}

export async function saveHabit(habit: Habit): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  const optimistic: Habit = { ...habit, updatedAt: now };
  store.upsertHabitLocal(optimistic);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);

  const services = getFirebaseServices();
  if (!services) return;

  pendingHabitDeletes.delete(habit.id);
  pendingHabitUpserts.set(habit.id, optimistic);

  const payload = stripUndefined({
    ...optimistic,
    updatedAt: serverTimestamp(),
  });
  dispatchWrite(
    'Save habit',
    () =>
      setDoc(doc(services.db, 'users', user.uid, 'habits', habit.id), payload, {
        merge: true,
      }),
    () => {
      if (pendingHabitUpserts.get(habit.id)?.updatedAt === optimistic.updatedAt) {
        pendingHabitUpserts.delete(habit.id);
      }
      persistUidCacheFor(user.uid);
    }
  );
}

export async function saveHabitOrders(orderedHabits: Habit[]): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  const updated = orderedHabits.map((h, index) => ({
    ...h,
    sortOrder: index,
    updatedAt: now,
  }));
  store.setHabits(updated);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);

  const services = getFirebaseServices();
  if (!services) return;

  for (const h of updated) {
    pendingHabitDeletes.delete(h.id);
    pendingHabitUpserts.set(h.id, h);
  }

  const batch = writeBatch(services.db);
  for (const h of updated) {
    batch.set(
      doc(services.db, 'users', user.uid, 'habits', h.id),
      { sortOrder: h.sortOrder, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }
  dispatchWrite(
    'Reorder habits',
    () => batch.commit(),
    () => {
      for (const h of updated) {
        if (pendingHabitUpserts.get(h.id)?.updatedAt === h.updatedAt) {
          pendingHabitUpserts.delete(h.id);
        }
      }
      persistUidCacheFor(user.uid);
    }
  );
}

export async function deleteHabit(habitId: string): Promise<void> {
  const store = useHabitatStore.getState();
  store.removeHabitLocal(habitId);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);

  const services = getFirebaseServices();
  if (!services) return;

  pendingHabitUpserts.delete(habitId);
  pendingHabitDeletes.add(habitId);
  dispatchWrite(
    'Delete habit',
    () => deleteDoc(doc(services.db, 'users', user.uid, 'habits', habitId)),
    () => {
      pendingHabitDeletes.delete(habitId);
      persistUidCacheFor(user.uid);
    }
  );
}

export async function saveCompletion(completion: Completion): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  const docId = `${completion.habitId}_${completion.date}`;
  const optimistic: Completion = { ...completion, id: docId, updatedAt: now };
  store.upsertCompletionLocal(optimistic);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);

  const services = getFirebaseServices();
  if (!services) return;

  pendingCompletionDeletes.delete(docId);
  pendingCompletionUpserts.set(docId, optimistic);

  dispatchWrite(
    'Save check-in',
    () =>
      setDoc(
        doc(services.db, 'users', user.uid, 'completions', docId),
        stripUndefined({ ...optimistic, updatedAt: serverTimestamp() }),
        { merge: true }
      ),
    () => {
      if (pendingCompletionUpserts.get(docId)?.updatedAt === optimistic.updatedAt) {
        pendingCompletionUpserts.delete(docId);
      }
      persistUidCacheFor(user.uid);
    }
  );
}

export async function deleteCompletion(completionId: string): Promise<void> {
  const store = useHabitatStore.getState();
  store.removeCompletionLocal(completionId);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);

  const services = getFirebaseServices();
  if (!services) return;

  pendingCompletionUpserts.delete(completionId);
  pendingCompletionDeletes.add(completionId);
  dispatchWrite(
    'Delete check-in',
    () => deleteDoc(doc(services.db, 'users', user.uid, 'completions', completionId)),
    () => {
      pendingCompletionDeletes.delete(completionId);
      persistUidCacheFor(user.uid);
    }
  );
}

export async function saveSettings(
  partial: Partial<UserSettings>
): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  const next: UserSettings = {
    ...store.settings,
    ...partial,
    updatedAt: now,
  };
  store.setSettings(next);

  const user = store.user;
  if (user) {
    saveDeviceSettingsForUser(user.uid, next);
  }
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);

  const services = getFirebaseServices();
  if (!services) return;

  dispatchWrite(
    'Save settings',
    () =>
      setDoc(
        doc(services.db, 'users', user.uid, 'settings', 'preferences'),
        stripUndefined({ ...next, updatedAt: serverTimestamp() }),
        { merge: true }
      ),
    () => {
      persistUidCacheFor(user.uid);
    }
  );
}

export async function saveUnlockedAchievement(
  item: UnlockedAchievement
): Promise<void> {
  const store = useHabitatStore.getState();
  if (store.unlockedAchievements.some((a) => a.id === item.id)) return;
  store.setUnlockedAchievements([...store.unlockedAchievements, item]);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);

  const services = getFirebaseServices();
  if (!services) return;
  dispatchWrite(
    'Save achievement',
    () =>
      setDoc(
        doc(services.db, 'users', user.uid, 'achievements', item.id),
        stripUndefined({
          ...item,
          unlockedAt: serverTimestamp(),
        }),
        { merge: true }
      ),
    () => {
      persistUidCacheFor(user.uid);
    }
  );
}
