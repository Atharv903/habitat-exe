import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { addDays, getEffectiveDate, getWeekday } from './dates';
import { computeHabitStats, isHabitScheduledOnDate } from './streaks';
import { deleteCompletion, saveCompletion } from './sync';
import { useHabitatStore } from '../store/useHabitatStore';
import type {
  Completion,
  Habit,
  HabitType,
  SyncState,
  ThemeVariant,
  UserSettings,
} from '../types/habitat';

export interface WidgetHabitItem {
  id: string;
  name: string;
  type: HabitType;
  completed: boolean;
  value: number;
  target: number;
  streak: number;
  skipped: boolean;
}

export interface WidgetHeatmapDay {
  dateKey: string;
  label: string; // 'M','T','W','T','F','S','S'
  completed: number;
  total: number;
  ratio: number; // 0..1
}

export interface WidgetSnapshot {
  updatedAt: number;
  dateKey: string;
  theme: ThemeVariant;
  signedIn: boolean;
  loading: boolean;
  error: string | null;
  hapticsEnabled: boolean;
  widgetSoundEnabled: boolean;
  completedCount: number;
  totalCount: number;
  bestStreak: number;
  currentStreak: number;
  habits: WidgetHabitItem[];
  heatmap: WidgetHeatmapDay[];
}

export interface PendingWidgetAction {
  id: string;
  type: 'toggle' | 'increment';
  habitId: string;
  dateKey: string;
  ts: number;
}

interface HabitatWidgetsNativePlugin {
  syncSnapshot(opts: { snapshotJson: string }): Promise<void>;
  drainPendingActions(): Promise<{ actionsJson: string }>;
  refreshWidgets(): Promise<void>;
  getPinnedCount(): Promise<{ count: number }>;
}

const HabitatWidgets = registerPlugin<HabitatWidgetsNativePlugin>('HabitatWidgets');

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const SYNC_DEBOUNCE_MS = 150;

let syncTimerId: number | null = null;
let resumeListenerRegistered = false;
let deepLinkListenerRegistered = false;

function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function isHabitPausedOnDate(habit: Habit, dateKey: string): boolean {
  return Boolean(habit.pausedUntil && dateKey < habit.pausedUntil);
}

function isActiveHabit(habit: Habit): boolean {
  return !habit.archived && !habit.trashedAt && !habit.deletedAt;
}

function getValidCompletion(
  completions: Record<string, Completion>,
  habitId: string,
  dateKey: string
): Completion | undefined {
  const comp = completions[`${habitId}_${dateKey}`];
  if (!comp || comp.deletedAt) return undefined;
  return comp;
}

function computeOverallDailyStreak(
  activeHabits: Habit[],
  completions: Record<string, Completion>,
  todayKey: string
): number {
  if (activeHabits.length === 0) return 0;

  let earliest = todayKey;
  for (const h of activeHabits) {
    if (h.startDate && h.startDate < earliest) earliest = h.startDate;
  }

  let streak = 0;
  let cursor = todayKey;
  let checkedToday = false;

  for (let i = 0; i < 3650 && cursor >= earliest; i++) {
    let completedAny = false;
    let scheduledAny = false;

    for (const h of activeHabits) {
      if (isHabitPausedOnDate(h, cursor)) continue;
      if (!isHabitScheduledOnDate(h, cursor)) continue;
      scheduledAny = true;
      if (getValidCompletion(completions, h.id, cursor)?.status === 'completed') {
        completedAny = true;
        break;
      }
    }

    if (completedAny) {
      streak += 1;
    } else if (!checkedToday && cursor === todayKey) {
      // Today is still open; keep counting from yesterday.
    } else if (!scheduledAny) {
      // Rest day with no scheduled habits does not break the streak.
    } else {
      break;
    }

    checkedToday = true;
    cursor = addDays(cursor, -1);
  }

  return streak;
}

export interface WidgetSnapshotInput {
  habits: Habit[];
  completions: Record<string, Completion>;
  settings: UserSettings;
  signedIn: boolean;
  authReady: boolean;
  initialSyncReady: boolean;
  syncState: SyncState;
  lastSyncError: string | null;
  now?: Date;
}

export function buildWidgetSnapshot(input: WidgetSnapshotInput): WidgetSnapshot {
  const now = input.now ?? new Date();
  const dateKey = getEffectiveDate(now, input.settings.rolloverHour);
  const weekStartsOn = input.settings.weekStartsOn ?? 1;

  const activeHabits = input.habits
    .filter(isActiveHabit)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  let bestStreak = 0;
  const streakByHabitId = new Map<string, number>();
  for (const h of activeHabits) {
    const stats = computeHabitStats(h, input.completions, dateKey, weekStartsOn);
    streakByHabitId.set(h.id, stats.currentStreak);
    if (stats.currentStreak > bestStreak) {
      bestStreak = stats.currentStreak;
    }
  }

  const dueToday = activeHabits.filter(
    (h) => !isHabitPausedOnDate(h, dateKey) && isHabitScheduledOnDate(h, dateKey)
  );

  let completedCount = 0;
  const habits: WidgetHabitItem[] = dueToday.map((h) => {
    const comp = getValidCompletion(input.completions, h.id, dateKey);
    const completed = comp?.status === 'completed';
    const skipped = comp?.status === 'skipped';
    if (completed) completedCount += 1;
    return {
      id: h.id,
      name: h.name,
      type: h.type,
      completed,
      value: comp?.value ?? 0,
      target: Math.max(1, h.target || 1),
      streak: streakByHabitId.get(h.id) ?? 0,
      skipped,
    };
  });

  const heatmap: WidgetHeatmapDay[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const d = addDays(dateKey, offset);
    let total = 0;
    let completed = 0;
    for (const h of activeHabits) {
      if (isHabitPausedOnDate(h, d) || !isHabitScheduledOnDate(h, d)) continue;
      total += 1;
      if (getValidCompletion(input.completions, h.id, d)?.status === 'completed') {
        completed += 1;
      }
    }
    heatmap.push({
      dateKey: d,
      label: WEEKDAY_INITIALS[getWeekday(d)] ?? 'M',
      completed,
      total,
      ratio: total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0,
    });
  }

  const currentStreak = computeOverallDailyStreak(
    activeHabits,
    input.completions,
    dateKey
  );

  return {
    updatedAt: now.getTime(),
    dateKey,
    theme: input.settings.theme,
    signedIn: input.signedIn,
    loading: !input.authReady || (input.signedIn && !input.initialSyncReady),
    error: input.syncState === 'error' ? input.lastSyncError || 'Sync error' : null,
    hapticsEnabled: input.settings.hapticsEnabled !== false,
    widgetSoundEnabled: false,
    completedCount,
    totalCount: dueToday.length,
    bestStreak,
    currentStreak,
    habits,
    heatmap,
  };
}

export async function syncWidgetSnapshotNow(): Promise<void> {
  if (!isNativeAndroid()) return;
  const st = useHabitatStore.getState();
  const snapshot = buildWidgetSnapshot({
    habits: st.habits,
    completions: st.completions,
    settings: st.settings,
    signedIn: Boolean(st.user),
    authReady: st.authReady,
    initialSyncReady: st.initialSyncReady,
    syncState: st.syncState,
    lastSyncError: st.lastSyncError,
  });

  try {
    await HabitatWidgets.syncSnapshot({
      snapshotJson: JSON.stringify(snapshot),
    });
  } catch {
    // Non-fatal if widget plugin is unavailable
  }
}

export function scheduleWidgetSnapshotSync(delayMs = SYNC_DEBOUNCE_MS): void {
  if (!isNativeAndroid()) return;
  if (syncTimerId !== null) {
    window.clearTimeout(syncTimerId);
  }
  syncTimerId = window.setTimeout(() => {
    syncTimerId = null;
    void syncWidgetSnapshotNow();
  }, delayMs);
}

export function cancelScheduledWidgetSync(): void {
  if (syncTimerId !== null) {
    window.clearTimeout(syncTimerId);
    syncTimerId = null;
  }
}

export async function refreshHomeWidgets(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await HabitatWidgets.refreshWidgets();
  } catch {
    // Non-fatal
  }
}

export async function getPinnedWidgetCount(): Promise<number> {
  if (!isNativeAndroid()) return 0;
  try {
    const res = await HabitatWidgets.getPinnedCount();
    return typeof res?.count === 'number' ? res.count : 0;
  } catch {
    return 0;
  }
}

function parsePendingActions(actionsJson: string | undefined): PendingWidgetAction[] {
  if (!actionsJson) return [];
  try {
    const parsed = JSON.parse(actionsJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingWidgetAction =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as PendingWidgetAction).habitId === 'string' &&
            ((item as PendingWidgetAction).type === 'toggle' ||
              (item as PendingWidgetAction).type === 'increment')
        )
    );
  } catch {
    return [];
  }
}

export async function drainPendingWidgetActions(): Promise<number> {
  if (!isNativeAndroid()) return 0;
  const initialStore = useHabitatStore.getState();
  if (!initialStore.user || !initialStore.initialSyncReady) return 0;

  let actions: PendingWidgetAction[];
  try {
    const res = await HabitatWidgets.drainPendingActions();
    actions = parsePendingActions(res?.actionsJson);
  } catch {
    return 0;
  }

  if (actions.length === 0) return 0;

  let applied = 0;
  for (const act of actions) {
    const store = useHabitatStore.getState();
    const habit = store.habits.find(
      (h) => h.id === act.habitId && isActiveHabit(h)
    );
    if (!habit) continue;

    const dateKey =
      act.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(act.dateKey)
        ? act.dateKey
        : getEffectiveDate(new Date(), store.settings.rolloverHour);
    const compId = `${habit.id}_${dateKey}`;
    const existing = getValidCompletion(store.completions, habit.id, dateKey);

    if (act.type === 'toggle') {
      if (existing?.status === 'completed') {
        await deleteCompletion(compId);
      } else {
        await saveCompletion({
          id: compId,
          habitId: habit.id,
          date: dateKey,
          status: 'completed',
          value: habit.type === 'boolean' ? 1 : Math.max(1, habit.target || 1),
          updatedAt: Date.now(),
        });
      }
      applied += 1;
      continue;
    }

    if (act.type === 'increment') {
      const target = Math.max(1, habit.target || 1);
      const nextValue = Math.min(target, Math.max(0, (existing?.value ?? 0) + 1));
      const status =
        nextValue >= target ? 'completed' : nextValue > 0 ? 'partial' : 'missed';
      await saveCompletion({
        id: compId,
        habitId: habit.id,
        date: dateKey,
        status,
        value: nextValue,
        updatedAt: Date.now(),
      });
      applied += 1;
    }
  }

  if (applied > 0) {
    await syncWidgetSnapshotNow();
  }

  return applied;
}

/**
 * Maps `habitat://` widget deep links to in-app router paths:
 * - `habitat://today` -> `/`
 * - `habitat://calendar` -> `/calendar`
 * - `habitat://habit/<id>` -> `/habits/<id>`
 */
export function resolveWidgetDeepLink(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'habitat:') return null;
    const host = parsed.host.toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, '');
    if (host === 'today' || (host === '' && (path === '' || path === '/today'))) {
      return '/';
    }
    if (host === 'calendar') {
      return '/calendar';
    }
    if (host === 'habit' && path.length > 1) {
      return `/habits${path}`;
    }
    if (host === 'habits' && path.length > 1) {
      return `/habits${path}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function registerWidgetResumeListener(): void {
  if (!isNativeAndroid() || resumeListenerRegistered) return;
  resumeListenerRegistered = true;

  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) return;
    const st = useHabitatStore.getState();
    if (st.user && st.initialSyncReady) {
      void drainPendingWidgetActions();
      scheduleWidgetSnapshotSync(50);
    }
  }).catch(() => {});
}

export function registerWidgetDeepLinkListener(
  onNavigate: (path: string) => void
): void {
  if (!isNativeAndroid() || deepLinkListenerRegistered) return;
  deepLinkListenerRegistered = true;

  const handle = (url: string) => {
    const target = resolveWidgetDeepLink(url);
    if (target) onNavigate(target);
  };

  void CapApp.getLaunchUrl()
    .then((res) => {
      if (res?.url) handle(res.url);
    })
    .catch(() => {});

  void CapApp.addListener('appUrlOpen', ({ url }) => {
    handle(url);
  }).catch(() => {});
}
