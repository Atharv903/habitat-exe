import { create } from 'zustand';
import { playErrorDing } from '../lib/sound';
import { soundEngine } from '../lib/audio/SoundEngine';
import type {
  BalloonToastItem,
  Completion,
  Habit,
  InboxMessage,
  OpticsTier,
  SyncCollectionDiag,
  SyncCollectionName,
  SyncEventEntry,
  SyncReportState,
  SyncState,
  UnlockedAchievement,
  UserSettings,
} from '../types/habitat';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  providerId?: string;
  isPreview?: boolean;
}

function emptyCollectionDiag(): SyncCollectionDiag {
  return {
    status: 'idle',
    fromCache: false,
    hasPendingWrites: false,
    lastSnapshotAt: null,
    lastServerSnapshotAt: null,
    localCount: 0,
    serverCount: null,
    errorMessage: null,
  };
}

export function createInitialSyncReport(): SyncReportState {
  const buildVer =
    typeof __APP_BUILD_VERSION__ !== 'undefined'
      ? __APP_BUILD_VERSION__
      : '1.0.0-dev';
  return {
    projectId: String(import.meta.env.VITE_FIREBASE_PROJECT_ID || 'unconfigured'),
    authProvider: 'none',
    authState: 'initializing',
    uid: null,
    email: null,
    appBuildVersion: buildVer,
    swVersion: 'not-registered',
    swUpdateAvailable: false,
    emulatorActive: false,
    firstServerHandshakeDone: false,
    serverHandshakeStatus: 'pending',
    pendingQueueSize: 0,
    inFlightWrites: 0,
    collections: {
      habits: emptyCollectionDiag(),
      completions: emptyCollectionDiag(),
      settings: emptyCollectionDiag(),
      achievements: emptyCollectionDiag(),
    },
    events: [],
  };
}

const LOCAL_OPTICS_KEY = 'habitat_optics_v1';
const DEVICE_THEME_PREFIX = 'habitat_device_theme_v1:';
const CRT_OFF_MIGRATION_KEY = 'habitat_crt_default_off_v1';

function ensureCrtDefaultOffMigration(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    if (localStorage.getItem(CRT_OFF_MIGRATION_KEY) === '1') return false;
    localStorage.setItem(CRT_OFF_MIGRATION_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

export const DEVICE_SCOPED_SETTING_KEYS = [
  'theme',
  'crtEnabled',
  'reduceMotion',
  'lensPreset',
  'lensStrength',
  'glitchIntensity',
  'grainEnabled',
  'bloomEnabled',
  'hotspotEnabled',
  'idleDimmingEnabled',
  'atmosphereIntensity',
  'performanceModeAuto',
  'cleanMode',
] as const;

export type DeviceScopedSettings = Pick<
  UserSettings,
  (typeof DEVICE_SCOPED_SETTING_KEYS)[number]
>;

export function extractDeviceSettings(s: UserSettings): DeviceScopedSettings {
  return {
    theme: s.theme,
    crtEnabled: s.crtEnabled,
    reduceMotion: s.reduceMotion,
    lensPreset: s.lensPreset,
    lensStrength: s.lensStrength,
    glitchIntensity: s.glitchIntensity,
    grainEnabled: s.grainEnabled,
    bloomEnabled: s.bloomEnabled,
    hotspotEnabled: s.hotspotEnabled,
    idleDimmingEnabled: s.idleDimmingEnabled,
    atmosphereIntensity: s.atmosphereIntensity,
    performanceModeAuto: s.performanceModeAuto,
    cleanMode: s.cleanMode,
  };
}

export function loadDeviceSettingsForUser(
  uid: string
): Partial<DeviceScopedSettings> | null {
  if (typeof localStorage === 'undefined' || !uid) return null;
  try {
    const raw = localStorage.getItem(`${DEVICE_THEME_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DeviceScopedSettings>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDeviceSettingsForUser(
  uid: string,
  settings: UserSettings
): void {
  if (typeof localStorage === 'undefined' || !uid) return;
  try {
    localStorage.setItem(
      `${DEVICE_THEME_PREFIX}${uid}`,
      JSON.stringify(extractDeviceSettings(settings))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function hasDeviceSettingsForUser(uid: string): boolean {
  return loadDeviceSettingsForUser(uid) !== null;
}

export function mergeRemoteSettingsWithDeviceLock(
  remote: Partial<UserSettings>,
  uid: string
): Partial<UserSettings> {
  if (!hasDeviceSettingsForUser(uid)) {
    return remote;
  }
  const accountOnly: Partial<UserSettings> = { ...remote };
  for (const key of DEVICE_SCOPED_SETTING_KEYS) {
    delete accountOnly[key];
  }
  return accountOnly;
}

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'teal',
  soundEnabled: true,
  masterVolume: 0.6,
  uiVolume: 0.85,
  feedbackVolume: 0.95,
  ambienceVolume: 0.5,
  ambienceEnabled: false,
  hapticsEnabled: true,
  reduceAudioIntensity: false,
  crtEnabled: false,
  reduceMotion: false,
  lensPreset: 'off',
  lensStrength: 70,
  glitchIntensity: 'whisper',
  grainEnabled: false,
  bloomEnabled: true,
  hotspotEnabled: true,
  idleDimmingEnabled: true,
  atmosphereIntensity: 100,
  performanceModeAuto: true,
  cleanMode: false,
  featureFlags: {
    amberLcd: true,
    opticsEngine: true,
    glitchEngine: true,
    liminalV2: true,
    uiV2: true,
  },
  density: 'comfortable',
  hideCompletedToday: false,
  lowEnergyMode: false,
  originIslandEnabled: true,
  originIslandOverlayEnabled: true,
  weekStartsOn: 1,
  rolloverHour: 4,
  timeFormat: '12h',
  onboardingCompleted: false,
  updatedAt: 0,
};

function loadInitialSettings(): UserSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(LOCAL_OPTICS_KEY);
    const shouldResetCrt = ensureCrtDefaultOffMigration();
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    const next: UserSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      ...(shouldResetCrt ? { crtEnabled: false } : {}),
      onboardingCompleted: false,
      updatedAt: 0,
      featureFlags: {
        ...DEFAULT_SETTINGS.featureFlags,
        ...(parsed.featureFlags ?? {}),
      },
    };
    if (shouldResetCrt && parsed.crtEnabled) {
      localStorage.setItem(LOCAL_OPTICS_KEY, JSON.stringify(next));
    }
    return next;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function persistLocalSettingsCache(settings: UserSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_OPTICS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

interface HabitatStore {
  user: AuthUserSummary | null;
  authReady: boolean;
  initialSyncReady: boolean;
  syncState: SyncState;
  lastSyncError: string | null;
  syncDiagnostics: string | null;
  syncReport: SyncReportState;
  swUpdateAction: (() => void) | null;
  habits: Habit[];
  completions: Record<string, Completion>; // keyed by `${habitId}_${date}`
  settings: UserSettings;
  unlockedAchievements: UnlockedAchievement[];
  inboxMessages: InboxMessage[];
  toasts: BalloonToastItem[];
  activeTimerCount: number;
  openDialogCount: number;
  opticsTier: OpticsTier;
  opticsNotice: string | null;

  setUser: (user: AuthUserSummary | null) => void;
  setAuthReady: (ready: boolean) => void;
  setInitialSyncReady: (ready: boolean) => void;
  setSyncState: (state: SyncState, error?: string | null) => void;
  setSyncDiagnostics: (diag: string | null) => void;
  updateSyncReport: (
    updater:
      | Partial<SyncReportState>
      | ((prev: SyncReportState) => SyncReportState)
  ) => void;
  updateCollectionDiag: (
    col: SyncCollectionName,
    patch: Partial<SyncCollectionDiag>
  ) => void;
  pushSyncEvent: (level: SyncEventEntry['level'], message: string) => void;
  setSwUpdateAvailable: (available: boolean, applyFn?: (() => void) | null) => void;
  setHabits: (habits: Habit[]) => void;
  upsertHabitLocal: (habit: Habit) => void;
  removeHabitLocal: (habitId: string) => void;
  setCompletions: (completions: Record<string, Completion>) => void;
  upsertCompletionLocal: (completion: Completion) => void;
  removeCompletionLocal: (completionId: string) => void;
  setSettings: (settings: Partial<UserSettings>) => void;
  setUnlockedAchievements: (items: UnlockedAchievement[]) => void;
  addInboxMessage: (msg: Omit<InboxMessage, 'id' | 'createdAt' | 'read'>) => void;
  markInboxMessageRead: (id: string) => void;
  markAllInboxRead: () => void;
  pushToast: (toast: Omit<BalloonToastItem, 'id' | 'createdAt'>) => void;
  dismissToast: (id: string) => void;
  adjustActiveTimers: (delta: number) => void;
  adjustOpenDialogs: (delta: number) => void;
  setOpticsTier: (tier: OpticsTier, notice?: string | null) => void;
  resetData: () => void;
}

export const useHabitatStore = create<HabitatStore>((set) => ({
  user: null,
  authReady: false,
  initialSyncReady: false,
  syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
  lastSyncError: null,
  syncDiagnostics: null,
  syncReport: createInitialSyncReport(),
  swUpdateAction: null,
  habits: [],
  completions: {},
  settings: loadInitialSettings(),
  unlockedAchievements: [],
  inboxMessages: [
    {
      id: 'msg_welcome',
      sender: 'HABITAT',
      subject: 'terminal ready',
      body: '0 others online. check-ins are saved locally and synced when connected.',
      kind: 'system',
      createdAt: Date.now(),
      read: false,
    },
  ],
  toasts: [],
  activeTimerCount: 0,
  openDialogCount: 0,
  opticsTier: 'tier1',
  opticsNotice: null,

  setUser: (user) =>
    set((state) => {
      if (!user) {
        return {
          user: null,
          syncReport: {
            ...state.syncReport,
            uid: null,
            email: null,
            authProvider: 'none',
            authState: state.authReady ? 'signed-out' : 'initializing',
            firstServerHandshakeDone: false,
            serverHandshakeStatus: 'pending',
          },
        };
      }
      const savedDevice = loadDeviceSettingsForUser(user.uid);
      const nextReport: SyncReportState = {
        ...state.syncReport,
        uid: user.uid,
        email: user.email,
        authProvider: user.isPreview ? 'preview' : user.providerId || 'google.com',
        authState: user.isPreview ? 'preview' : 'authenticated',
      };
      if (!savedDevice) return { user, syncReport: nextReport };
      const shouldForceCrtOff = !hasDeviceSettingsForUser(user.uid) || savedDevice.crtEnabled === true && state.settings.crtEnabled === false;
      const merged: UserSettings = {
        ...state.settings,
        ...savedDevice,
        ...(shouldForceCrtOff ? { crtEnabled: false } : {}),
      };
      if (shouldForceCrtOff) {
        saveDeviceSettingsForUser(user.uid, merged);
      }
      persistLocalSettingsCache(merged);
      return { user, settings: merged, syncReport: nextReport };
    }),
  setAuthReady: (authReady) =>
    set((state) => ({
      authReady,
      syncReport: {
        ...state.syncReport,
        authState: state.user
          ? state.user.isPreview
            ? 'preview'
            : 'authenticated'
          : authReady
            ? 'signed-out'
            : 'initializing',
      },
    })),
  setInitialSyncReady: (initialSyncReady) => set({ initialSyncReady }),
  setSyncState: (syncState, lastSyncError = null) =>
    set((state) => {
      if (state.syncState !== syncState) {
        if (syncState === 'offline') soundEngine.play('offline');
        else if (state.syncState === 'offline' && syncState === 'synced') soundEngine.play('online');
        else if (state.syncState === 'syncing' && syncState === 'synced') soundEngine.play('sync_tick');
      }
      return { syncState, lastSyncError };
    }),
  setSyncDiagnostics: (syncDiagnostics) => set({ syncDiagnostics }),
  updateSyncReport: (updater) =>
    set((state) => ({
      syncReport:
        typeof updater === 'function'
          ? updater(state.syncReport)
          : { ...state.syncReport, ...updater },
    })),
  updateCollectionDiag: (col, patch) =>
    set((state) => ({
      syncReport: {
        ...state.syncReport,
        collections: {
          ...state.syncReport.collections,
          [col]: {
            ...state.syncReport.collections[col],
            ...patch,
          },
        },
      },
    })),
  pushSyncEvent: (level, message) =>
    set((state) => {
      const entry: SyncEventEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ts: Date.now(),
        level,
        message,
      };
      return {
        syncReport: {
          ...state.syncReport,
          events: [entry, ...state.syncReport.events].slice(0, 20),
        },
      };
    }),
  setSwUpdateAvailable: (available, applyFn = null) =>
    set((state) => ({
      swUpdateAction: applyFn ?? state.swUpdateAction,
      syncReport: {
        ...state.syncReport,
        swUpdateAvailable: available,
      },
    })),
  setHabits: (habits) =>
    set({
      habits: habits
        .filter((h) => !h.deletedAt)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    }),
  upsertHabitLocal: (habit) =>
    set((state) => {
      if (habit.deletedAt) {
        return { habits: state.habits.filter((h) => h.id !== habit.id) };
      }
      const exists = state.habits.some((h) => h.id === habit.id);
      const next = exists
        ? state.habits.map((h) => (h.id === habit.id ? habit : h))
        : [...state.habits, habit];
      return { habits: next.sort((a, b) => a.sortOrder - b.sortOrder) };
    }),
  removeHabitLocal: (habitId) =>
    set((state) => ({
      habits: state.habits.filter((h) => h.id !== habitId),
    })),
  setCompletions: (completions) => {
    const clean: Record<string, Completion> = {};
    for (const [k, v] of Object.entries(completions)) {
      if (!v.deletedAt) clean[k] = v;
    }
    set({ completions: clean });
  },
  upsertCompletionLocal: (completion) =>
    set((state) => {
      if (completion.deletedAt) {
        const next = { ...state.completions };
        delete next[completion.id];
        return { completions: next };
      }
      return {
        completions: {
          ...state.completions,
          [completion.id]: completion,
        },
      };
    }),
  removeCompletionLocal: (completionId) =>
    set((state) => {
      const next = { ...state.completions };
      delete next[completionId];
      return { completions: next };
    }),
  setSettings: (partial) =>
    set((state) => {
      const merged: UserSettings = {
        ...DEFAULT_SETTINGS,
        ...state.settings,
        ...partial,
        featureFlags: {
          ...DEFAULT_SETTINGS.featureFlags,
          ...state.settings.featureFlags,
          ...(partial.featureFlags ?? {}),
        },
      };
      persistLocalSettingsCache(merged);
      return { settings: merged };
    }),
  setUnlockedAchievements: (unlockedAchievements) =>
    set({ unlockedAchievements }),
  addInboxMessage: (msg) =>
    set((state) => {
      const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const entry: InboxMessage = {
        ...msg,
        id,
        createdAt: Date.now(),
        read: false,
      };
      return { inboxMessages: [entry, ...state.inboxMessages].slice(0, 40) };
    }),
  markInboxMessageRead: (id) =>
    set((state) => ({
      inboxMessages: state.inboxMessages.map((m) =>
        m.id === id ? { ...m, read: true } : m
      ),
    })),
  markAllInboxRead: () =>
    set((state) => ({
      inboxMessages: state.inboxMessages.map((m) => ({ ...m, read: true })),
    })),
  pushToast: (toast) =>
    set((state) => {
      if (toast.kind === 'error') {
        playErrorDing(state.settings.soundEnabled);
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: BalloonToastItem = {
        ...toast,
        id,
        createdAt: Date.now(),
      };
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          useHabitatStore.getState().dismissToast(id);
        }, 5000);
      }
      return { toasts: [...state.toasts.slice(-3), item] };
    }),
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  adjustActiveTimers: (delta) =>
    set((state) => ({
      activeTimerCount: Math.max(0, state.activeTimerCount + delta),
    })),
  adjustOpenDialogs: (delta) =>
    set((state) => ({
      openDialogCount: Math.max(0, state.openDialogCount + delta),
    })),
  setOpticsTier: (opticsTier, opticsNotice = null) =>
    set({ opticsTier, opticsNotice }),
  resetData: () =>
    set({
      habits: [],
      completions: {},
      unlockedAchievements: [],
      settings: loadInitialSettings(),
      initialSyncReady: false,
      activeTimerCount: 0,
      openDialogCount: 0,
    }),
}));
