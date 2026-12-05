import { create } from 'zustand';
import { playErrorDing } from '../lib/sound';
import { soundEngine } from '../lib/audio/SoundEngine';
import type {
  BalloonToastItem,
  Completion,
  Habit,
  SyncState,
  UnlockedAchievement,
  UserSettings,
} from '../types/habitat';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  isPreview?: boolean;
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
  crtEnabled: true,
  reduceMotion: false,
  weekStartsOn: 1,
  rolloverHour: 4,
  timeFormat: '12h',
  onboardingCompleted: false,
  updatedAt: 0,
};

interface HabitatStore {
  user: AuthUserSummary | null;
  authReady: boolean;
  initialSyncReady: boolean;
  syncState: SyncState;
  lastSyncError: string | null;
  habits: Habit[];
  completions: Record<string, Completion>; // keyed by `${habitId}_${date}`
  settings: UserSettings;
  unlockedAchievements: UnlockedAchievement[];
  toasts: BalloonToastItem[];

  setUser: (user: AuthUserSummary | null) => void;
  setAuthReady: (ready: boolean) => void;
  setInitialSyncReady: (ready: boolean) => void;
  setSyncState: (state: SyncState, error?: string | null) => void;
  setHabits: (habits: Habit[]) => void;
  upsertHabitLocal: (habit: Habit) => void;
  removeHabitLocal: (habitId: string) => void;
  setCompletions: (completions: Record<string, Completion>) => void;
  upsertCompletionLocal: (completion: Completion) => void;
  removeCompletionLocal: (completionId: string) => void;
  setSettings: (settings: Partial<UserSettings>) => void;
  setUnlockedAchievements: (items: UnlockedAchievement[]) => void;
  pushToast: (toast: Omit<BalloonToastItem, 'id' | 'createdAt'>) => void;
  dismissToast: (id: string) => void;
  resetData: () => void;
}

export const useHabitatStore = create<HabitatStore>((set) => ({
  user: null,
  authReady: false,
  initialSyncReady: false,
  syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
  lastSyncError: null,
  habits: [],
  completions: {},
  settings: DEFAULT_SETTINGS,
  unlockedAchievements: [],
  toasts: [],

  setUser: (user) => set({ user }),
  setAuthReady: (authReady) => set({ authReady }),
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
  setHabits: (habits) =>
    set({ habits: [...habits].sort((a, b) => a.sortOrder - b.sortOrder) }),
  upsertHabitLocal: (habit) =>
    set((state) => {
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
  setCompletions: (completions) => set({ completions }),
  upsertCompletionLocal: (completion) =>
    set((state) => ({
      completions: {
        ...state.completions,
        [completion.id]: completion,
      },
    })),
  removeCompletionLocal: (completionId) =>
    set((state) => {
      const next = { ...state.completions };
      delete next[completionId];
      return { completions: next };
    }),
  setSettings: (partial) =>
    set((state) => ({
      settings: { ...state.settings, ...partial },
    })),
  setUnlockedAchievements: (unlockedAchievements) =>
    set({ unlockedAchievements }),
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
      // Auto-dismiss after 5 seconds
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
  resetData: () =>
    set({
      habits: [],
      completions: {},
      unlockedAchievements: [],
      settings: DEFAULT_SETTINGS,
      initialSyncReady: false,
    }),
}));
