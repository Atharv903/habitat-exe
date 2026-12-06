import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  onSnapshotsInSync,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
  type DocumentData,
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

interface PreviewSnapshot {
  habits: Habit[];
  completions: Record<string, Completion>;
  settings: UserSettings;
  unlockedAchievements: UnlockedAchievement[];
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

/**
 * Strips `undefined` properties recursively so Firestore setDoc never fails.
 */
function stripUndefined<T extends Record<string, unknown>>(obj: T): DocumentData {
  const out: DocumentData = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      out[k] = v.map((item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? stripUndefined(item as Record<string, unknown>)
          : item
      );
    } else if (v && typeof v === 'object' && !(v instanceof Date)) {
      out[k] = stripUndefined(v as Record<string, unknown>);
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

/**
 * Starts realtime Firestore listeners for `users/{uid}/habits`, `completions`,
 * `settings`, and `achievements`, plus online/offline & pending-write tracking.
 */
export function startUserSync(uid: string, isPreview = false): () => void {
  const store = useHabitatStore.getState();

  const updateNetworkState = () => {
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const current = useHabitatStore.getState().syncState;
    if (!online) {
      useHabitatStore.getState().setSyncState('offline');
    } else if (current === 'offline') {
      useHabitatStore.getState().setSyncState('synced');
    }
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

  const { db } = services;
  store.setInitialSyncReady(false);
  store.setSyncState(navigator.onLine ? 'syncing' : 'offline');

  // Instant local hydration per uid so returning users never wait on network
  const uidCacheKey = `habitat_uid_cache_${uid}`;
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
  let settingsLoaded = false;
  const maybeMarkReady = () => {
    if (habitsLoaded && settingsLoaded) {
      useHabitatStore.getState().setInitialSyncReady(true);
    }
  };

  // Never block the UI longer than 1.2s if Firestore handshake is slow/blocked
  const syncTimeout = window.setTimeout(() => {
    useHabitatStore.getState().setInitialSyncReady(true);
  }, 1200);

  const persistUidCache = () => {
    try {
      const s = useHabitatStore.getState();
      localStorage.setItem(
        uidCacheKey,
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
  };

  const unsubHabits = onSnapshot(
    collection(db, 'users', uid, 'habits'),
    { includeMetadataChanges: true },
    (snap) => {
      const localMap = new Map(
        useHabitatStore.getState().habits.map((h) => [h.id, h])
      );
      const next: Habit[] = [];

      snap.forEach((d) => {
        const data = d.data();
        const remoteUpdated = readTimestampMs(
          data.updatedAt,
          localMap.get(d.id)?.updatedAt ?? Date.now()
        );
        const existing = localMap.get(d.id);
        // LWW check: keep local optimistic item if strictly newer and pending
        if (
          d.metadata.hasPendingWrites &&
          existing &&
          existing.updatedAt > remoteUpdated
        ) {
          next.push(existing);
          return;
        }
        next.push({
          ...(data as Omit<Habit, 'id' | 'createdAt' | 'updatedAt'>),
          id: d.id,
          createdAt: readTimestampMs(data.createdAt, remoteUpdated),
          updatedAt: remoteUpdated,
        });
      });

      useHabitatStore.getState().setHabits(next);
      habitsLoaded = true;
      maybeMarkReady();
      if (snap.metadata.hasPendingWrites) {
        useHabitatStore
          .getState()
          .setSyncState(navigator.onLine ? 'syncing' : 'offline');
      }
    },
    (err) => {
      habitsLoaded = true;
      maybeMarkReady();
      useHabitatStore.getState().setSyncState('error', err.message);
    }
  );

  const unsubCompletions = onSnapshot(
    collection(db, 'users', uid, 'completions'),
    { includeMetadataChanges: true },
    (snap) => {
      const prev = useHabitatStore.getState().completions;
      const next: Record<string, Completion> = {};
      snap.forEach((d) => {
        const data = d.data();
        const remoteUpdated = readTimestampMs(
          data.updatedAt,
          prev[d.id]?.updatedAt ?? Date.now()
        );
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
      useHabitatStore.getState().setCompletions(next);
    },
    (err) => {
      habitsLoaded = true;
      maybeMarkReady();
      useHabitatStore.getState().setSyncState('error', err.message);
    }
  );

  const unsubSettings = onSnapshot(
    doc(db, 'users', uid, 'settings', 'preferences'),
    (snap) => {
      settingsLoaded = true;
      maybeMarkReady();
      if (!snap.exists()) return;
      const data = snap.data() as Partial<UserSettings>;
      const remoteUpdated = readTimestampMs(data.updatedAt, 0);
      const hadDeviceSettings = hasDeviceSettingsForUser(uid);
      const localUpdated = useHabitatStore.getState().settings.updatedAt;
      if (remoteUpdated >= localUpdated || !hadDeviceSettings) {
        const filtered = mergeRemoteSettingsWithDeviceLock(data, uid);
        useHabitatStore.getState().setSettings({
          ...filtered,
          updatedAt: Math.max(localUpdated, remoteUpdated),
        });
        if (!hadDeviceSettings) {
          saveDeviceSettingsForUser(uid, useHabitatStore.getState().settings);
        }
      }
    },
    (err) => {
      habitsLoaded = true;
      maybeMarkReady();
      useHabitatStore.getState().setSyncState('error', err.message);
    }
  );

  const unsubAchievements = onSnapshot(
    collection(db, 'users', uid, 'achievements'),
    (snap) => {
      const list: UnlockedAchievement[] = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          unlockedAt: readTimestampMs(data.unlockedAt, Date.now()),
          habitId: typeof data.habitId === 'string' ? data.habitId : undefined,
        });
      });
      useHabitatStore.getState().setUnlockedAchievements(list);
    }
  );

  const unsubInSync = onSnapshotsInSync(db, () => {
    persistUidCache();
    if (!navigator.onLine) {
      useHabitatStore.getState().setSyncState('offline');
    } else {
      useHabitatStore.getState().setSyncState('synced');
    }
  });

  return () => {
    window.clearTimeout(syncTimeout);
    window.removeEventListener('online', updateNetworkState);
    window.removeEventListener('offline', updateNetworkState);
    unsubHabits();
    unsubCompletions();
    unsubSettings();
    unsubAchievements();
    unsubInSync();
  };
}

async function commitWrite(
  label: string,
  op: () => Promise<unknown>
): Promise<void> {
  try {
    await op();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : `${label} failed.`;
    const store = useHabitatStore.getState();
    store.setSyncState('error', msg);
    store.pushToast({
      title: 'Cloud Sync Error',
      message: msg,
      kind: 'error',
    });
  }
}

export async function saveHabit(habit: Habit): Promise<void> {
  const store = useHabitatStore.getState();
  const now = Date.now();
  const optimistic: Habit = { ...habit, updatedAt: now };
  store.upsertHabitLocal(optimistic);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }

  const services = getFirebaseServices();
  if (!services) return;
  store.setSyncState(navigator.onLine ? 'syncing' : 'offline');

  const payload = stripUndefined({
    ...optimistic,
    updatedAt: serverTimestamp(),
  });
  await commitWrite('Save habit', () =>
    setDoc(doc(services.db, 'users', user.uid, 'habits', habit.id), payload, {
      merge: true,
    })
  );
}

export async function saveHabitOrders(orderedHabits: Habit[]): Promise<void> {
  const store = useHabitatStore.getState();
  const now = Date.now();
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

  const services = getFirebaseServices();
  if (!services) return;
  store.setSyncState(navigator.onLine ? 'syncing' : 'offline');

  const batch = writeBatch(services.db);
  for (const h of updated) {
    batch.set(
      doc(services.db, 'users', user.uid, 'habits', h.id),
      { sortOrder: h.sortOrder, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }
  await commitWrite('Reorder habits', () => batch.commit());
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

  const services = getFirebaseServices();
  if (!services) return;
  store.setSyncState(navigator.onLine ? 'syncing' : 'offline');
  await commitWrite('Delete habit', () =>
    deleteDoc(doc(services.db, 'users', user.uid, 'habits', habitId))
  );
}

export async function saveCompletion(completion: Completion): Promise<void> {
  const store = useHabitatStore.getState();
  const now = Date.now();
  const docId = `${completion.habitId}_${completion.date}`;
  const optimistic: Completion = { ...completion, id: docId, updatedAt: now };
  store.upsertCompletionLocal(optimistic);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }

  const services = getFirebaseServices();
  if (!services) return;
  store.setSyncState(navigator.onLine ? 'syncing' : 'offline');

  await commitWrite('Save check-in', () =>
    setDoc(
      doc(services.db, 'users', user.uid, 'completions', docId),
      stripUndefined({ ...optimistic, updatedAt: serverTimestamp() }),
      { merge: true }
    )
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

  const services = getFirebaseServices();
  if (!services) return;
  store.setSyncState(navigator.onLine ? 'syncing' : 'offline');
  await commitWrite('Delete check-in', () =>
    deleteDoc(doc(services.db, 'users', user.uid, 'completions', completionId))
  );
}

export async function saveSettings(
  partial: Partial<UserSettings>
): Promise<void> {
  const store = useHabitatStore.getState();
  const now = Date.now();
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

  const services = getFirebaseServices();
  if (!services) return;
  store.setSyncState(navigator.onLine ? 'syncing' : 'offline');

  await commitWrite('Save settings', () =>
    setDoc(
      doc(services.db, 'users', user.uid, 'settings', 'preferences'),
      stripUndefined({ ...next, updatedAt: serverTimestamp() }),
      { merge: true }
    )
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

  const services = getFirebaseServices();
  if (!services) return;
  await setDoc(
    doc(services.db, 'users', user.uid, 'achievements', item.id),
    stripUndefined({
      ...item,
      unlockedAt: serverTimestamp(),
    }),
    { merge: true }
  );
}
