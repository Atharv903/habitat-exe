import {
  clearIndexedDbPersistence,
  collection,
  deleteField,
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
import { getFirebaseRuntimeInfo, getFirebaseServices } from './firebase';
import { buildDedupeMigrationPlan } from './dedupe';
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
  SyncCollectionName,
  UnlockedAchievement,
  UserSettings,
} from '../types/habitat';

const PREVIEW_STORAGE_KEY = 'habitat_exe_preview_data_v1';
const UID_CACHE_PREFIX = 'habitat_uid_cache_';
const OUTBOX_PREFIX = 'habitat_sync_outbox_v1:';
const TOMBSTONE_GRACE_MS = 1000 * 60 * 60 * 24 * 30; // keep tombstone filtering for 30 days

interface PreviewSnapshot {
  habits: Habit[];
  completions: Record<string, Completion>;
  settings: UserSettings;
  unlockedAchievements: UnlockedAchievement[];
}

export interface OutboxEntry {
  key: string;
  kind:
    | 'habit_upsert'
    | 'habit_delete'
    | 'habit_order'
    | 'completion_upsert'
    | 'completion_delete'
    | 'settings'
    | 'achievement';
  payload: Record<string, unknown>;
  clientUpdatedAt: number;
  attempts: number;
  nextRetryAt: number;
  lastError?: string;
}

let activeSyncUid: string | null = null;
let inFlightWrites = 0;
let hasPendingCacheWrites = false;
let hasServerHandshake = false;
let lastSyncErrorMessage: string | null = null;
let activeForcePullFn: (() => Promise<void>) | null = null;
let retryTimerId: number | null = null;
let flushInFlightPromise: Promise<void> | null = null;
let dedupeStartedForUid: string | null = null;

const pendingOutbox = new Map<string, OutboxEntry>();
const habitTombstones = new Set<string>();
const completionTombstones = new Set<string>();

function readOutboxStorageKey(uid: string): string {
  return `${OUTBOX_PREFIX}${uid}`;
}

function loadOutboxForUid(uid: string): void {
  pendingOutbox.clear();
  if (typeof localStorage === 'undefined' || !uid) return;
  try {
    const raw = localStorage.getItem(readOutboxStorageKey(uid));
    if (!raw) return;
    const arr = JSON.parse(raw) as OutboxEntry[];
    if (!Array.isArray(arr)) return;
    for (const entry of arr) {
      if (entry && entry.key && entry.kind) {
        pendingOutbox.set(entry.key, entry);
      }
    }
  } catch (err) {
    useHabitatStore
      .getState()
      .pushSyncEvent(
        'warn',
        `Outbox load warning: ${err instanceof Error ? err.message : 'parse error'}`
      );
  }
}

function persistOutboxForUid(uid: string | null): void {
  if (typeof localStorage === 'undefined' || !uid) return;
  try {
    const entries = Array.from(pendingOutbox.values());
    if (entries.length === 0) {
      localStorage.removeItem(readOutboxStorageKey(uid));
    } else {
      localStorage.setItem(readOutboxStorageKey(uid), JSON.stringify(entries));
    }
  } catch (err) {
    useHabitatStore
      .getState()
      .pushSyncEvent(
        'warn',
        `Outbox save warning: ${err instanceof Error ? err.message : 'quota error'}`
      );
  }
}

function resetPendingSyncState(): void {
  inFlightWrites = 0;
  hasPendingCacheWrites = false;
  hasServerHandshake = false;
  lastSyncErrorMessage = null;
  dedupeStartedForUid = null;
  if (retryTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(retryTimerId);
    retryTimerId = null;
  }
  pendingOutbox.clear();
  habitTombstones.clear();
  completionTombstones.clear();
}

function logEvent(level: 'info' | 'warn' | 'error', message: string): void {
  useHabitatStore.getState().pushSyncEvent(level, message);
}

function syncStoreDiagnostics(): void {
  const store = useHabitatStore.getState();
  const cols = store.syncReport.collections;
  const runtime = getFirebaseRuntimeInfo();
  store.updateSyncReport({
    projectId: runtime.projectId,
    emulatorActive: runtime.emulatorActive,
    pendingQueueSize: pendingOutbox.size,
    inFlightWrites,
    firstServerHandshakeDone: hasServerHandshake,
  });
  store.setSyncDiagnostics(
    `habits:${cols.habits.status}(${cols.habits.fromCache ? 'cache' : 'srv'}) | comp:${cols.completions.status}(${cols.completions.fromCache ? 'cache' : 'srv'}) | queue:${pendingOutbox.size} | inflight:${inFlightWrites}`
  );
}

function refreshSyncState(): void {
  const store = useHabitatStore.getState();
  syncStoreDiagnostics();
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    store.setSyncState('offline', lastSyncErrorMessage);
    return;
  }
  if (lastSyncErrorMessage) {
    store.setSyncState('error', lastSyncErrorMessage);
    return;
  }
  if (
    !hasServerHandshake ||
    inFlightWrites > 0 ||
    hasPendingCacheWrites ||
    pendingOutbox.size > 0
  ) {
    store.setSyncState('syncing');
    return;
  }
  store.setSyncState('synced');
}

export async function forceServerSync(): Promise<void> {
  if (activeForcePullFn) {
    await activeForcePullFn();
  }
}

export async function forcePushDirtyQueue(): Promise<{
  flushed: number;
  remaining: number;
}> {
  const before = pendingOutbox.size;
  if (before === 0) {
    logEvent('info', 'Force push: no dirty items in outbox.');
    return { flushed: 0, remaining: 0 };
  }
  for (const entry of pendingOutbox.values()) {
    entry.nextRetryAt = 0;
  }
  await flushOutboxNow(true);
  const after = pendingOutbox.size;
  const flushed = Math.max(0, before - after);
  logEvent(
    after === 0 ? 'info' : 'warn',
    `Force push finished: flushed ${flushed}, remaining ${after}.`
  );
  return { flushed, remaining: after };
}

export async function resetLocalSyncCache(uid: string): Promise<void> {
  if (typeof localStorage !== 'undefined' && uid) {
    try {
      localStorage.removeItem(`${UID_CACHE_PREFIX}${uid}`);
    } catch (err) {
      logEvent(
        'warn',
        `Cache remove warning: ${err instanceof Error ? err.message : 'failed'}`
      );
    }
  }
  const services = getFirebaseServices();
  if (services) {
    try {
      await terminate(services.db);
      await clearIndexedDbPersistence(services.db);
      logEvent('info', 'Cleared local IndexedDB sync cache (server data preserved).');
    } catch (err) {
      logEvent(
        'warn',
        `IndexedDB cache reset note: ${err instanceof Error ? err.message : 'will clear on reload'}`
      );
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
  } catch (err) {
    logEvent(
      'warn',
      `UID cache write skipped: ${err instanceof Error ? err.message : 'quota'}`
    );
  }
}

/**
 * Safe timestamp parser. Defaults to `0` (NOT Date.now()) so missing/pending
 * serverTimestamp fields never look spuriously newer than real edits.
 */
export function readTimestampMs(value: unknown, fallback = 0): number {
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
    // Ignore storage quota errors in preview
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
  } catch (err) {
    logEvent(
      'warn',
      `Preview load warning: ${err instanceof Error ? err.message : 'malformed'}`
    );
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

function hasDirtyKey(key: string): OutboxEntry | undefined {
  return pendingOutbox.get(key);
}

function isFatalAuthOrPermissionError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    code === 'invalid-argument'
  );
}

async function executeOutboxEntry(
  uid: string,
  entry: OutboxEntry
): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase services unavailable');
  const { db } = services;

  switch (entry.kind) {
    case 'habit_upsert': {
      const habit = entry.payload as unknown as Habit;
      const { deletedAt: _dropDeleted, ...cleanHabit } = habit;
      await setDoc(
        doc(db, 'users', uid, 'habits', habit.id),
        {
          ...stripUndefined(cleanHabit),
          deletedAt: deleteField(),
          clientUpdatedAt: entry.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return;
    }
    case 'habit_delete': {
      const { id, deletedAt } = entry.payload as { id: string; deletedAt: number };
      await setDoc(
        doc(db, 'users', uid, 'habits', id),
        {
          id,
          archived: true,
          deletedAt,
          clientUpdatedAt: entry.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return;
    }
    case 'habit_order': {
      const items = (entry.payload.items ?? []) as { id: string; sortOrder: number }[];
      const batch = writeBatch(db);
      for (const item of items) {
        batch.set(
          doc(db, 'users', uid, 'habits', item.id),
          {
            sortOrder: item.sortOrder,
            clientUpdatedAt: entry.clientUpdatedAt,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      await batch.commit();
      return;
    }
    case 'completion_upsert': {
      const comp = entry.payload as unknown as Completion;
      const { deletedAt: _dropDeleted, ...cleanComp } = comp;
      await setDoc(
        doc(db, 'users', uid, 'completions', comp.id),
        {
          ...stripUndefined(cleanComp),
          deletedAt: deleteField(),
          clientUpdatedAt: entry.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return;
    }
    case 'completion_delete': {
      const { id, habitId, date, deletedAt } = entry.payload as {
        id: string;
        habitId: string;
        date: string;
        deletedAt: number;
      };
      await setDoc(
        doc(db, 'users', uid, 'completions', id),
        stripUndefined({
          id,
          habitId,
          date,
          deletedAt,
          status: 'missed',
          value: 0,
          clientUpdatedAt: entry.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
      return;
    }
    case 'settings': {
      const partial = entry.payload as Partial<UserSettings>;
      await setDoc(
        doc(db, 'users', uid, 'settings', 'preferences'),
        stripUndefined({
          ...partial,
          clientUpdatedAt: entry.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
      return;
    }
    case 'achievement': {
      const item = entry.payload as unknown as UnlockedAchievement;
      await setDoc(
        doc(db, 'users', uid, 'achievements', item.id),
        stripUndefined({
          ...item,
          unlockedAt: serverTimestamp(),
        }),
        { merge: true }
      );
      return;
    }
  }
}

function scheduleNextRetry(): void {
  if (typeof window === 'undefined') return;
  if (retryTimerId !== null) {
    window.clearTimeout(retryTimerId);
    retryTimerId = null;
  }
  if (pendingOutbox.size === 0) return;
  if (!navigator.onLine) return;

  let earliest = Infinity;
  for (const entry of pendingOutbox.values()) {
    if (entry.nextRetryAt < earliest) earliest = entry.nextRetryAt;
  }
  if (!Number.isFinite(earliest)) return;
  const delay = Math.max(150, earliest - Date.now());
  retryTimerId = window.setTimeout(() => {
    retryTimerId = null;
    void flushOutboxNow();
  }, delay);
}

async function flushOutboxNow(forceImmediate = false): Promise<void> {
  const uid = activeSyncUid;
  if (!uid || pendingOutbox.size === 0) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine && !forceImmediate) {
    refreshSyncState();
    return;
  }
  if (flushInFlightPromise) {
    await flushInFlightPromise;
    if (pendingOutbox.size === 0) return;
  }

  const run = async () => {
    const entries = Array.from(pendingOutbox.values()).sort(
      (a, b) => a.clientUpdatedAt - b.clientUpdatedAt
    );
    const now = Date.now();
    for (const entry of entries) {
      if (activeSyncUid !== uid) return;
      const latest = pendingOutbox.get(entry.key);
      if (!latest) continue;
      if (!forceImmediate && latest.nextRetryAt > now) continue;

      inFlightWrites += 1;
      refreshSyncState();
      try {
        await executeOutboxEntry(uid, latest);
        // Remove ONLY if no newer edit overwrote this same key while in flight
        const currentAfter = pendingOutbox.get(latest.key);
        if (currentAfter && currentAfter.clientUpdatedAt === latest.clientUpdatedAt) {
          pendingOutbox.delete(latest.key);
          persistOutboxForUid(uid);
        }
        lastSyncErrorMessage = null;
        logEvent('info', `Synced ${latest.kind} (${latest.key})`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : `${latest.kind} write failed`;
        const fatal = isFatalAuthOrPermissionError(err);
        const attempts = latest.attempts + 1;
        const backoffMs = fatal
          ? 24 * 60 * 60 * 1000
          : Math.min(30_000, 1000 * Math.pow(2, Math.min(5, attempts - 1)));
        latest.attempts = attempts;
        latest.lastError = msg;
        latest.nextRetryAt = Date.now() + backoffMs;
        persistOutboxForUid(uid);

        lastSyncErrorMessage = msg;
        logEvent(
          'error',
          `Write error [${latest.kind} #${attempts}]: ${msg}${
            fatal ? ' (paused)' : ` (retry in ${Math.round(backoffMs / 1000)}s)`
          }`
        );
        useHabitatStore.getState().pushToast({
          title: 'Cloud Sync Error',
          message: fatal ? msg : `${msg} — retrying automatically.`,
          kind: 'error',
        });
      } finally {
        inFlightWrites = Math.max(0, inFlightWrites - 1);
        persistUidCacheFor(uid);
        refreshSyncState();
      }
    }
    scheduleNextRetry();
  };

  flushInFlightPromise = run().finally(() => {
    flushInFlightPromise = null;
  });
  await flushInFlightPromise;
}

function enqueueOutboxAndDispatch(entry: OutboxEntry): void {
  const uid = activeSyncUid ?? useHabitatStore.getState().user?.uid;
  if (!uid) return;
  pendingOutbox.set(entry.key, entry);
  persistOutboxForUid(uid);
  refreshSyncState();
  void flushOutboxNow();
}

async function runOneTimeDedupeMigration(
  uid: string,
  serverHabits: Habit[],
  serverCompletions: Completion[]
): Promise<void> {
  if (dedupeStartedForUid === uid) return;
  const currentSettings = useHabitatStore.getState().settings;
  if ((currentSettings.dedupeMigrationVersion ?? 0) >= 1) {
    dedupeStartedForUid = uid;
    return;
  }
  dedupeStartedForUid = uid;

  const plan = buildDedupeMigrationPlan(serverHabits, serverCompletions);
  if (plan.mergedHabitPairs === 0 && plan.mergedCompletionCount === 0) {
    await saveSettings({ dedupeMigrationVersion: 1 });
    return;
  }

  logEvent(
    'info',
    `Running dedupe migration: ${plan.mergedHabitPairs} duplicate habits, ${plan.mergedCompletionCount} completions merged`
  );

  for (const comp of plan.upsertedCompletions) {
    enqueueOutboxAndDispatch({
      key: `completion:${comp.id}`,
      kind: 'completion_upsert',
      payload: comp as unknown as Record<string, unknown>,
      clientUpdatedAt: nextTimestampMs(),
      attempts: 0,
      nextRetryAt: 0,
    });
    useHabitatStore.getState().upsertCompletionLocal(comp);
  }

  for (const tombstone of plan.tombstoneHabits) {
    habitTombstones.add(tombstone.id);
    enqueueOutboxAndDispatch({
      key: `habit:${tombstone.id}`,
      kind: 'habit_delete',
      payload: { id: tombstone.id, deletedAt: tombstone.deletedAt ?? Date.now() },
      clientUpdatedAt: nextTimestampMs(),
      attempts: 0,
      nextRetryAt: 0,
    });
    useHabitatStore.getState().removeHabitLocal(tombstone.id);
  }

  for (const oldCompId of plan.tombstoneCompletionIds) {
    completionTombstones.add(oldCompId);
    const old = serverCompletions.find((c) => c.id === oldCompId);
    enqueueOutboxAndDispatch({
      key: `completion:${oldCompId}`,
      kind: 'completion_delete',
      payload: {
        id: oldCompId,
        habitId: old?.habitId ?? '',
        date: old?.date ?? '',
        deletedAt: Date.now(),
      },
      clientUpdatedAt: nextTimestampMs(),
      attempts: 0,
      nextRetryAt: 0,
    });
    useHabitatStore.getState().removeCompletionLocal(oldCompId);
  }

  await saveSettings({ dedupeMigrationVersion: 1 });
}

/**
 * Starts realtime Firestore listeners for `users/{uid}/habits`, `completions`,
 * `settings`, and `achievements`, plus persistent dirty-queue & server-first handshake.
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
    if (typeof navigator === 'undefined' || navigator.onLine) {
      void flushOutboxNow(true);
      if (activeForcePullFn) {
        void activeForcePullFn();
      }
    }
  };

  window.addEventListener('online', updateNetworkState);
  window.addEventListener('offline', updateNetworkState);

  if (isPreview) {
    loadPreviewStoreFromLocal();
    store.updateSyncReport({
      projectId: 'local-preview',
      authProvider: 'preview',
      authState: 'preview',
      firstServerHandshakeDone: true,
      serverHandshakeStatus: 'synced',
      collections: {
        habits: {
          status: 'attached',
          fromCache: true,
          hasPendingWrites: false,
          lastSnapshotAt: Date.now(),
          lastServerSnapshotAt: Date.now(),
          localCount: useHabitatStore.getState().habits.length,
          serverCount: useHabitatStore.getState().habits.length,
          errorMessage: null,
        },
        completions: {
          status: 'attached',
          fromCache: true,
          hasPendingWrites: false,
          lastSnapshotAt: Date.now(),
          lastServerSnapshotAt: Date.now(),
          localCount: Object.keys(useHabitatStore.getState().completions).length,
          serverCount: Object.keys(useHabitatStore.getState().completions).length,
          errorMessage: null,
        },
        settings: {
          status: 'attached',
          fromCache: true,
          hasPendingWrites: false,
          lastSnapshotAt: Date.now(),
          lastServerSnapshotAt: Date.now(),
          localCount: 1,
          serverCount: 1,
          errorMessage: null,
        },
        achievements: {
          status: 'attached',
          fromCache: true,
          hasPendingWrites: false,
          lastSnapshotAt: Date.now(),
          lastServerSnapshotAt: Date.now(),
          localCount: useHabitatStore.getState().unlockedAchievements.length,
          serverCount: useHabitatStore.getState().unlockedAchievements.length,
          errorMessage: null,
        },
      },
    });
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
    store.updateSyncReport({
      serverHandshakeStatus: 'error',
    });
    logEvent('error', 'Firebase services are not configured.');
    store.setSyncState('offline', 'Firebase not configured');
    return () => {
      window.removeEventListener('online', updateNetworkState);
      window.removeEventListener('offline', updateNetworkState);
    };
  }

  if (activeSyncUid !== uid) {
    resetPendingSyncState();
    activeSyncUid = uid;
    loadOutboxForUid(uid);
  }

  const runtime = getFirebaseRuntimeInfo();
  for (const note of runtime.initNotes) {
    logEvent('info', note);
  }
  logEvent('info', `Sync started for uid ${uid} (project ${runtime.projectId})`);

  const { db } = services;
  store.setInitialSyncReady(false);
  store.updateSyncReport({
    projectId: runtime.projectId,
    emulatorActive: runtime.emulatorActive,
    firstServerHandshakeDone: false,
    serverHandshakeStatus: navigator.onLine ? 'pending' : 'offline',
  });
  refreshSyncState();

  // Display-only local cache hydration for instant paint (never sets firstServerHandshakeDone!)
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
      // Show cached habits right away if user already completed onboarding on this device
      if (
        (Array.isArray(parsed.habits) && parsed.habits.length > 0) ||
        parsed.settings?.onboardingCompleted
      ) {
        store.setInitialSyncReady(true);
      }
      logEvent('info', 'Hydrated display cache from localStorage.');
    }
  } catch (err) {
    logEvent(
      'warn',
      `Local cache hydration skipped: ${err instanceof Error ? err.message : 'malformed'}`
    );
  }

  // Re-apply un-acked local outbox mutations on top of hydrated cache
  for (const entry of pendingOutbox.values()) {
    if (entry.kind === 'habit_upsert') {
      store.upsertHabitLocal(entry.payload as unknown as Habit);
    } else if (entry.kind === 'habit_delete') {
      const id = String(entry.payload.id || '');
      habitTombstones.add(id);
      store.removeHabitLocal(id);
    } else if (entry.kind === 'completion_upsert') {
      store.upsertCompletionLocal(entry.payload as unknown as Completion);
    } else if (entry.kind === 'completion_delete') {
      const id = String(entry.payload.id || '');
      completionTombstones.add(id);
      store.removeCompletionLocal(id);
    }
  }

  let habitsLoadedFromServer = false;
  let completionsLoadedFromServer = false;
  let settingsLoadedFromServer = false;
  let habitsPending = false;
  let completionsPending = false;
  let settingsPending = false;
  let lastRawServerHabits: Habit[] = [];
  let lastRawServerCompletions: Completion[] = [];

  const updatePendingFlags = () => {
    hasPendingCacheWrites = habitsPending || completionsPending || settingsPending;
    refreshSyncState();
  };

  const maybeMarkServerHandshake = () => {
    if (
      habitsLoadedFromServer &&
      completionsLoadedFromServer &&
      settingsLoadedFromServer
    ) {
      hasServerHandshake = true;
      useHabitatStore.getState().setInitialSyncReady(true);
      useHabitatStore.getState().updateSyncReport({
        firstServerHandshakeDone: true,
        serverHandshakeStatus: 'synced',
      });
      refreshSyncState();
      void runOneTimeDedupeMigration(
        uid,
        lastRawServerHabits,
        lastRawServerCompletions
      );
    }
  };

  // Never hang infinitely if network drops mid-startup
  const syncTimeout = window.setTimeout(() => {
    const s = useHabitatStore.getState();
    if (!hasServerHandshake) {
      s.updateSyncReport({
        serverHandshakeStatus: navigator.onLine ? 'timeout' : 'offline',
      });
      logEvent(
        'warn',
        navigator.onLine
          ? 'Initial server handshake timed out; keeping cloud sync active.'
          : 'Starting offline from local cache.'
      );
    }
    s.setInitialSyncReady(true);
  }, 4500);

  const isOnline = () =>
    typeof navigator === 'undefined' ? true : navigator.onLine;

  let disposed = false;

  const setColDiag = (
    col: SyncCollectionName,
    patch: Parameters<typeof store.updateCollectionDiag>[1]
  ) => {
    useHabitatStore.getState().updateCollectionDiag(col, patch);
  };

  const applyHabitsSnap = (snap: QuerySnapshot) => {
    if (disposed) return;
    const now = Date.now();
    const rawServerList: Habit[] = [];
    const nextMap = new Map<string, Habit>();

    snap.forEach((d) => {
      const data = d.data({ serverTimestamps: 'estimate' });
      const remoteUpdated = readTimestampMs(data.updatedAt, 0);
      const remoteClientTs = readTimestampMs(data.clientUpdatedAt, 0);
      const remoteTombstoneTs = readTimestampMs(data.deletedAt, 0);
      const docHabit: Habit = {
        ...(data as Omit<Habit, 'id' | 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: readTimestampMs(data.createdAt, remoteUpdated),
        updatedAt: Math.max(remoteUpdated, remoteClientTs),
        ...(remoteTombstoneTs > 0 ? { deletedAt: remoteTombstoneTs } : {}),
      };
      if (!snap.metadata.fromCache) {
        rawServerList.push(docHabit);
      }

      const dirty = hasDirtyKey(`habit:${d.id}`);
      if (dirty) {
        if (dirty.kind === 'habit_delete') {
          habitTombstones.add(d.id);
          return;
        }
        const pendingHabit = dirty.payload as unknown as Habit;
        nextMap.set(d.id, pendingHabit);
        return;
      }

      if (docHabit.deletedAt) {
        // Recent tombstone blocks resurrection from older cache or race
        if (now - docHabit.deletedAt < TOMBSTONE_GRACE_MS) {
          habitTombstones.add(d.id);
        }
        return;
      }

      if (habitTombstones.has(d.id) && snap.metadata.fromCache) {
        return;
      }
      habitTombstones.delete(d.id);
      nextMap.set(d.id, docHabit);
    });

    // Include brand-new local queued habits/order edits not yet present in snapshot
    for (const entry of pendingOutbox.values()) {
      if (entry.kind === 'habit_upsert') {
        const h = entry.payload as unknown as Habit;
        if (!h.deletedAt && !habitTombstones.has(h.id)) {
          nextMap.set(h.id, h);
        }
      } else if (entry.kind === 'habit_delete') {
        nextMap.delete(String(entry.payload.id || ''));
      }
    }

    const orderDirty = hasDirtyKey('habit_order:batch');
    if (orderDirty) {
      const items = (orderDirty.payload.items ?? []) as { id: string; sortOrder: number }[];
      const orderMap = new Map(items.map((x) => [x.id, x.sortOrder]));
      for (const [id, h] of nextMap) {
        const so = orderMap.get(id);
        if (typeof so === 'number') {
          nextMap.set(id, { ...h, sortOrder: so });
        }
      }
    }

    const visibleList = Array.from(nextMap.values());
    useHabitatStore.getState().setHabits(visibleList);
    habitsPending = snap.metadata.hasPendingWrites;

    if (!snap.metadata.fromCache) {
      lastRawServerHabits = rawServerList;
      habitsLoadedFromServer = true;
      lastSyncErrorMessage = null;
      maybeMarkServerHandshake();
    } else if (!isOnline()) {
      habitsLoadedFromServer = true;
      maybeMarkServerHandshake();
    }

    setColDiag('habits', {
      status: 'attached',
      fromCache: snap.metadata.fromCache,
      hasPendingWrites: snap.metadata.hasPendingWrites,
      lastSnapshotAt: now,
      ...(snap.metadata.fromCache
        ? {}
        : {
            lastServerSnapshotAt: now,
            serverCount: rawServerList.filter((h) => !h.deletedAt).length,
          }),
      localCount: visibleList.length,
      errorMessage: null,
    });
    updatePendingFlags();
  };

  const applyCompletionsSnap = (snap: QuerySnapshot) => {
    if (disposed) return;
    const now = Date.now();
    const rawServerList: Completion[] = [];
    const next: Record<string, Completion> = {};

    snap.forEach((d) => {
      const data = d.data({ serverTimestamps: 'estimate' });
      const remoteUpdated = readTimestampMs(data.updatedAt, 0);
      const remoteClientTs = readTimestampMs(data.clientUpdatedAt, 0);
      const remoteTombstoneTs = readTimestampMs(data.deletedAt, 0);
      const docComp: Completion = {
        ...(data as Omit<Completion, 'id' | 'updatedAt'>),
        id: d.id,
        updatedAt: Math.max(remoteUpdated, remoteClientTs),
        ...(remoteTombstoneTs > 0 ? { deletedAt: remoteTombstoneTs } : {}),
      };
      if (!snap.metadata.fromCache) {
        rawServerList.push(docComp);
      }

      const dirty = hasDirtyKey(`completion:${d.id}`);
      if (dirty) {
        if (dirty.kind === 'completion_delete') {
          completionTombstones.add(d.id);
          return;
        }
        next[d.id] = dirty.payload as unknown as Completion;
        return;
      }

      if (docComp.deletedAt) {
        if (now - docComp.deletedAt < TOMBSTONE_GRACE_MS) {
          completionTombstones.add(d.id);
        }
        return;
      }

      if (completionTombstones.has(d.id) && snap.metadata.fromCache) {
        return;
      }
      completionTombstones.delete(d.id);
      next[d.id] = docComp;
    });

    for (const entry of pendingOutbox.values()) {
      if (entry.kind === 'completion_upsert') {
        const c = entry.payload as unknown as Completion;
        if (!c.deletedAt && !completionTombstones.has(c.id)) {
          next[c.id] = c;
        }
      } else if (entry.kind === 'completion_delete') {
        delete next[String(entry.payload.id || '')];
      }
    }

    useHabitatStore.getState().setCompletions(next);
    completionsPending = snap.metadata.hasPendingWrites;

    if (!snap.metadata.fromCache) {
      lastRawServerCompletions = rawServerList;
      completionsLoadedFromServer = true;
      lastSyncErrorMessage = null;
      maybeMarkServerHandshake();
    } else if (!isOnline()) {
      completionsLoadedFromServer = true;
      maybeMarkServerHandshake();
    }

    setColDiag('completions', {
      status: 'attached',
      fromCache: snap.metadata.fromCache,
      hasPendingWrites: snap.metadata.hasPendingWrites,
      lastSnapshotAt: now,
      ...(snap.metadata.fromCache
        ? {}
        : {
            lastServerSnapshotAt: now,
            serverCount: rawServerList.filter((c) => !c.deletedAt).length,
          }),
      localCount: Object.keys(next).length,
      errorMessage: null,
    });
    updatePendingFlags();
  };

  const applySettingsSnap = (snap: DocumentSnapshot) => {
    if (disposed) return;
    const now = Date.now();
    settingsPending = snap.metadata.hasPendingWrites;

    if (!snap.metadata.fromCache) {
      settingsLoadedFromServer = true;
      lastSyncErrorMessage = null;
      maybeMarkServerHandshake();
    } else if (!isOnline()) {
      settingsLoadedFromServer = true;
      maybeMarkServerHandshake();
    }

    setColDiag('settings', {
      status: 'attached',
      fromCache: snap.metadata.fromCache,
      hasPendingWrites: snap.metadata.hasPendingWrites,
      lastSnapshotAt: now,
      ...(snap.metadata.fromCache
        ? {}
        : {
            lastServerSnapshotAt: now,
            serverCount: snap.exists() ? 1 : 0,
          }),
      localCount: 1,
      errorMessage: null,
    });
    updatePendingFlags();

    if (!snap.exists()) return;
    const data = snap.data({ serverTimestamps: 'estimate' }) as Partial<UserSettings>;
    const remoteUpdated = readTimestampMs(data.updatedAt, 0);
    const remoteClientTs = readTimestampMs(data.clientUpdatedAt, 0);
    const effectiveRemoteTs = Math.max(remoteUpdated, remoteClientTs);
    const hadDeviceSettings = hasDeviceSettingsForUser(uid);
    const currentSettings = useHabitatStore.getState().settings;
    const dirtySettings = hasDirtyKey('settings:partial');

    if (dirtySettings && dirtySettings.clientUpdatedAt > effectiveRemoteTs) {
      return;
    }

    const shouldAdoptRemote =
      effectiveRemoteTs >= (currentSettings.updatedAt ?? 0) ||
      !hadDeviceSettings ||
      !snap.metadata.fromCache ||
      (Boolean(data.onboardingCompleted) && !currentSettings.onboardingCompleted);

    if (shouldAdoptRemote) {
      const filtered = mergeRemoteSettingsWithDeviceLock(data, uid);
      useHabitatStore.getState().setSettings({
        ...filtered,
        ...(dirtySettings ? (dirtySettings.payload as Partial<UserSettings>) : {}),
        updatedAt: Math.max(currentSettings.updatedAt ?? 0, effectiveRemoteTs),
      });
      if (!hadDeviceSettings) {
        saveDeviceSettingsForUser(uid, useHabitatStore.getState().settings);
      }
    }
  };

  const applyAchievementsSnap = (snap: QuerySnapshot) => {
    if (disposed) return;
    const now = Date.now();
    const list: UnlockedAchievement[] = [];
    snap.forEach((d) => {
      const data = d.data({ serverTimestamps: 'estimate' });
      list.push({
        id: d.id,
        unlockedAt: readTimestampMs(data.unlockedAt, 0),
        habitId: typeof data.habitId === 'string' ? data.habitId : undefined,
      });
    });
    useHabitatStore.getState().setUnlockedAchievements(list);
    setColDiag('achievements', {
      status: 'attached',
      fromCache: snap.metadata.fromCache,
      hasPendingWrites: snap.metadata.hasPendingWrites,
      lastSnapshotAt: now,
      ...(snap.metadata.fromCache
        ? {}
        : { lastServerSnapshotAt: now, serverCount: list.length }),
      localCount: list.length,
      errorMessage: null,
    });
  };

  const syncFromServerNow = async () => {
    if (disposed || !isOnline()) return;
    logEvent('info', 'Force pulling snapshots directly from Firestore server...');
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
      logEvent(
        'info',
        `Server pull OK (${habitsSnap.size} habits, ${completionsSnap.size} completions)`
      );
    } catch (err: unknown) {
      if (disposed) return;
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : 'Server sync failed.';
      const full = code ? `${code}: ${msg}` : msg;
      lastSyncErrorMessage = full;
      logEvent('error', `Force pull failed: ${full}`);
      useHabitatStore.getState().updateSyncReport({ serverHandshakeStatus: 'error' });
      refreshSyncState();
    }
  };

  let lastAutoPullAt = 0;
  const runAutoReconcile = (forcePull = false) => {
    if (disposed || !isOnline()) return;
    if (pendingOutbox.size > 0) {
      void flushOutboxNow(forcePull);
    }
    const now = Date.now();
    const needsRecovery = !hasServerHandshake || Boolean(lastSyncErrorMessage);
    if (forcePull || (needsRecovery && now - lastAutoPullAt > 10_000)) {
      lastAutoPullAt = now;
      void syncFromServerNow();
    }
  };

  activeForcePullFn = syncFromServerNow;
  lastAutoPullAt = Date.now();
  void syncFromServerNow();
  if (pendingOutbox.size > 0 && isOnline()) {
    void flushOutboxNow();
  }

  const unsubHabits = onSnapshot(
    collection(db, 'users', uid, 'habits'),
    { includeMetadataChanges: true },
    applyHabitsSnap,
    (err) => {
      setColDiag('habits', { status: 'error', errorMessage: err.message });
      lastSyncErrorMessage = err.message;
      logEvent('error', `habits listener error: ${err.message}`);
      useHabitatStore.getState().pushToast({
        title: 'Habits Listener Error',
        message: err.message,
        kind: 'error',
      });
      refreshSyncState();
    }
  );

  const unsubCompletions = onSnapshot(
    collection(db, 'users', uid, 'completions'),
    { includeMetadataChanges: true },
    applyCompletionsSnap,
    (err) => {
      setColDiag('completions', { status: 'error', errorMessage: err.message });
      lastSyncErrorMessage = err.message;
      logEvent('error', `completions listener error: ${err.message}`);
      useHabitatStore.getState().pushToast({
        title: 'Completions Listener Error',
        message: err.message,
        kind: 'error',
      });
      refreshSyncState();
    }
  );

  const unsubSettings = onSnapshot(
    doc(db, 'users', uid, 'settings', 'preferences'),
    { includeMetadataChanges: true },
    applySettingsSnap,
    (err) => {
      setColDiag('settings', { status: 'error', errorMessage: err.message });
      lastSyncErrorMessage = err.message;
      logEvent('error', `settings listener error: ${err.message}`);
      refreshSyncState();
    }
  );

  const unsubAchievements = onSnapshot(
    collection(db, 'users', uid, 'achievements'),
    { includeMetadataChanges: true },
    applyAchievementsSnap,
    (err) => {
      setColDiag('achievements', { status: 'error', errorMessage: err.message });
      lastSyncErrorMessage = err.message;
      logEvent('error', `achievements listener error: ${err.message}`);
      refreshSyncState();
    }
  );

  const unsubInSync = onSnapshotsInSync(db, () => {
    persistUidCacheFor(uid);
    refreshSyncState();
  });

  const onWindowFocus = () => {
    runAutoReconcile(false);
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      runAutoReconcile(false);
    }
  };
  const autoHealInterval = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      runAutoReconcile(false);
    }
  }, 15_000);
  window.addEventListener('focus', onWindowFocus);
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    disposed = true;
    if (activeForcePullFn === syncFromServerNow) {
      activeForcePullFn = null;
    }
    window.clearTimeout(syncTimeout);
    window.clearInterval(autoHealInterval);
    window.removeEventListener('online', updateNetworkState);
    window.removeEventListener('offline', updateNetworkState);
    window.removeEventListener('focus', onWindowFocus);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    unsubHabits();
    unsubCompletions();
    unsubSettings();
    unsubAchievements();
    unsubInSync();
    for (const c of ['habits', 'completions', 'settings', 'achievements'] as SyncCollectionName[]) {
      setColDiag(c, { status: 'detached' });
    }
    if (activeSyncUid === uid) {
      activeSyncUid = null;
      resetPendingSyncState();
    }
  };
}

export async function saveHabit(habit: Habit): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  const optimistic: Habit = { ...habit, updatedAt: now, clientUpdatedAt: now };
  habitTombstones.delete(habit.id);
  store.upsertHabitLocal(optimistic);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);
  if (!getFirebaseServices()) return;

  enqueueOutboxAndDispatch({
    key: `habit:${habit.id}`,
    kind: 'habit_upsert',
    payload: optimistic as unknown as Record<string, unknown>,
    clientUpdatedAt: now,
    attempts: 0,
    nextRetryAt: 0,
  });
}

export async function saveHabitOrders(orderedHabits: Habit[]): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  const updated = orderedHabits.map((h, index) => ({
    ...h,
    sortOrder: index,
    updatedAt: now,
    clientUpdatedAt: now,
  }));
  store.setHabits(updated);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);
  if (!getFirebaseServices()) return;

  enqueueOutboxAndDispatch({
    key: 'habit_order:batch',
    kind: 'habit_order',
    payload: {
      items: updated.map((h) => ({ id: h.id, sortOrder: h.sortOrder })),
    },
    clientUpdatedAt: now,
    attempts: 0,
    nextRetryAt: 0,
  });
}

export async function deleteHabit(habitId: string): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  habitTombstones.add(habitId);
  store.removeHabitLocal(habitId);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);
  if (!getFirebaseServices()) return;

  enqueueOutboxAndDispatch({
    key: `habit:${habitId}`,
    kind: 'habit_delete',
    payload: { id: habitId, deletedAt: now },
    clientUpdatedAt: now,
    attempts: 0,
    nextRetryAt: 0,
  });
}

export async function saveCompletion(completion: Completion): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  const docId = `${completion.habitId}_${completion.date}`;
  const optimistic: Completion = {
    ...completion,
    id: docId,
    updatedAt: now,
    clientUpdatedAt: now,
  };
  completionTombstones.delete(docId);
  store.upsertCompletionLocal(optimistic);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);
  if (!getFirebaseServices()) return;

  enqueueOutboxAndDispatch({
    key: `completion:${docId}`,
    kind: 'completion_upsert',
    payload: optimistic as unknown as Record<string, unknown>,
    clientUpdatedAt: now,
    attempts: 0,
    nextRetryAt: 0,
  });
}

export async function deleteCompletion(completionId: string): Promise<void> {
  const store = useHabitatStore.getState();
  const now = nextTimestampMs();
  const existing = store.completions[completionId];
  completionTombstones.add(completionId);
  store.removeCompletionLocal(completionId);

  const user = store.user;
  if (!user) return;
  if (user.isPreview) {
    savePreviewStoreToLocal();
    return;
  }
  persistUidCacheFor(user.uid);
  if (!getFirebaseServices()) return;

  const sep = completionId.lastIndexOf('_');
  const habitId = existing?.habitId ?? (sep > 0 ? completionId.slice(0, sep) : completionId);
  const date = existing?.date ?? (sep > 0 ? completionId.slice(sep + 1) : '');

  enqueueOutboxAndDispatch({
    key: `completion:${completionId}`,
    kind: 'completion_delete',
    payload: { id: completionId, habitId, date, deletedAt: now },
    clientUpdatedAt: now,
    attempts: 0,
    nextRetryAt: 0,
  });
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
    clientUpdatedAt: now,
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
  if (!getFirebaseServices()) return;

  const existing = pendingOutbox.get('settings:partial');
  const mergedPartial = existing
    ? { ...(existing.payload as Partial<UserSettings>), ...partial }
    : { ...partial };

  enqueueOutboxAndDispatch({
    key: 'settings:partial',
    kind: 'settings',
    payload: mergedPartial as Record<string, unknown>,
    clientUpdatedAt: now,
    attempts: 0,
    nextRetryAt: 0,
  });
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
  if (!getFirebaseServices()) return;

  enqueueOutboxAndDispatch({
    key: `achievement:${item.id}`,
    kind: 'achievement',
    payload: item as unknown as Record<string, unknown>,
    clientUpdatedAt: nextTimestampMs(),
    attempts: 0,
    nextRetryAt: 0,
  });
}
