import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { getEffectiveDate } from './dates';
import { isHabitScheduledOnDate } from './streaks';
import { saveCompletion } from './sync';
import { useHabitatStore } from '../store/useHabitatStore';
import type { Completion, Habit, ThemeVariant, UserSettings } from '../types/habitat';

export interface OriginIslandStatus {
  androidApi: number;
  supportsLiveUpdates: boolean;
  notificationsEnabled: boolean;
  canPostPromoted: boolean;
  canDrawOverlays: boolean;
}

interface IslandActionEvent {
  action: 'done' | 'step';
  habitId: string;
  nextValue?: number;
}

interface OriginIslandNativePlugin {
  isSupported(): Promise<OriginIslandStatus>;
  openOverlayPermissionSettings(): Promise<void>;
  openPromotedNotificationSettings(): Promise<void>;
  drainPendingActions(): Promise<{ actions: IslandActionEvent[] }>;
  updateLiveIsland(options: {
    enabled: boolean;
    doneCount: number;
    totalCount: number;
    nextHabitId?: string;
    nextHabitName?: string;
    nextHabitType?: string;
    nextHabitValue?: number;
    nextHabitTarget?: number;
    timerEndEpochMs?: number;
    theme: ThemeVariant;
  }): Promise<void>;
  showReminderCapsule(options: {
    habitId: string;
    habitName: string;
    habitType: string;
    value: number;
    target: number;
    subtitle: string;
    theme: ThemeVariant;
    autoCollapseMs?: number;
  }): Promise<void>;
  addListener(
    eventName: 'islandAction',
    listenerFunc: (event: IslandActionEvent) => void
  ): Promise<PluginListenerHandle>;
}

const OriginIsland = registerPlugin<OriginIslandNativePlugin>('OriginIsland');

let listenerRegistered = false;

function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

async function applyIslandAction(event: IslandActionEvent): Promise<void> {
  if (!event.habitId || event.habitId.startsWith('__preview_')) return;
  const store = useHabitatStore.getState();
  const habit = store.habits.find((h) => h.id === event.habitId);
  if (!habit) return;

  const today = getEffectiveDate(new Date(), store.settings.rolloverHour);
  const id = `${habit.id}_${today}`;
  const existing = store.completions[id];

  if (event.action === 'step' && habit.type === 'count') {
    const nextVal = Math.max(
      0,
      Math.min(habit.target, event.nextValue ?? (existing?.value ?? 0) + 1)
    );
    const status =
      nextVal >= habit.target ? 'completed' : nextVal > 0 ? 'partial' : 'missed';
    await saveCompletion({
      id,
      habitId: habit.id,
      date: today,
      status,
      value: nextVal,
      updatedAt: Date.now(),
    });
    if (status === 'completed') {
      store.pushToast({
        title: 'Cleared from Origin Island',
        message: `${habit.name} (${nextVal}/${habit.target})`,
      });
    }
    return;
  }

  if (event.action === 'done') {
    await saveCompletion({
      id,
      habitId: habit.id,
      date: today,
      status: 'completed',
      value: habit.type === 'boolean' ? 1 : habit.target,
      updatedAt: Date.now(),
    });
    store.pushToast({
      title: 'Checked in from Origin Island',
      message: `${habit.name} marked done.`,
    });
  }
}

export function registerOriginIslandActionListener(): void {
  if (!isNativeAndroid() || listenerRegistered) return;
  listenerRegistered = true;

  void OriginIsland.addListener('islandAction', (event) => {
    void applyIslandAction(event);
  }).catch(() => {});
}

export async function drainOriginIslandPendingActions(): Promise<void> {
  if (!isNativeAndroid()) return;
  const store = useHabitatStore.getState();
  if (!store.initialSyncReady || !store.user) return;
  try {
    const res = await OriginIsland.drainPendingActions();
    for (const act of res.actions ?? []) {
      await applyIslandAction(act);
    }
  } catch {
    // Non-fatal
  }
}

export async function getOriginIslandStatus(): Promise<OriginIslandStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await OriginIsland.isSupported();
  } catch {
    return null;
  }
}

export async function openOriginIslandOverlaySettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await OriginIsland.openOverlayPermissionSettings();
  } catch {
    // Non-fatal
  }
}

export async function openOriginIslandNotificationSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await OriginIsland.openPromotedNotificationSettings();
  } catch {
    // Non-fatal
  }
}

export async function syncOriginIslandState(
  habits: Habit[],
  completions: Record<string, Completion>,
  settings: UserSettings
): Promise<void> {
  if (!isNativeAndroid()) return;
  const enabled = settings.originIslandEnabled !== false;
  const today = getEffectiveDate(new Date(), settings.rolloverHour);
  const scheduled = habits.filter(
    (h) =>
      !h.archived &&
      !h.trashedAt &&
      !h.deletedAt &&
      !(h.pausedUntil && h.pausedUntil >= today) &&
      isHabitScheduledOnDate(h, today)
  );
  const doneCount = scheduled.filter(
    (h) => completions[`${h.id}_${today}`]?.status === 'completed'
  ).length;
  const nextPending = scheduled.find((h) => {
    const st = completions[`${h.id}_${today}`]?.status;
    return st !== 'completed' && st !== 'skipped';
  });
  const nextComp = nextPending ? completions[`${nextPending.id}_${today}`] : undefined;

  try {
    await OriginIsland.updateLiveIsland({
      enabled,
      doneCount,
      totalCount: scheduled.length,
      nextHabitId: nextPending?.id ?? '',
      nextHabitName: nextPending?.name ?? '',
      nextHabitType: nextPending?.type ?? 'boolean',
      nextHabitValue: nextComp?.value ?? 0,
      nextHabitTarget: nextPending?.target ?? 1,
      theme: settings.theme,
    });
  } catch {
    // Ignore if notification permission is not yet granted
  }
}

export async function triggerOriginIslandReminder(
  habit: Habit,
  completion: Completion | undefined,
  settings: UserSettings
): Promise<void> {
  if (!isNativeAndroid()) return;
  if (settings.originIslandOverlayEnabled === false) return;

  const hhmm = habit.reminderTimes?.[0] ?? 'Now';
  const subtitle =
    habit.type === 'count'
      ? `${completion?.value ?? 0}/${habit.target} · ${hhmm}`
      : `${hhmm} · Tap switch`;

  try {
    await OriginIsland.showReminderCapsule({
      habitId: habit.id,
      habitName: habit.name,
      habitType: habit.type,
      value: completion?.value ?? 0,
      target: habit.target,
      subtitle,
      theme: settings.theme,
      autoCollapseMs: 4500,
    });
  } catch {
    // Ignore if overlay permission is not granted
  }
}

export async function previewOriginIslandCapsule(
  mode: 'boolean' | 'count',
  theme: ThemeVariant
): Promise<void> {
  if (!isNativeAndroid()) {
    useHabitatStore.getState().pushToast({
      title: 'Android Device Required',
      message: 'Install the Android APK to preview the native Origin Island overlay.',
    });
    return;
  }
  try {
    await OriginIsland.showReminderCapsule({
      habitId: `__preview_${mode}`,
      habitName: mode === 'count' ? 'Water' : 'Protein Intake',
      habitType: mode,
      value: mode === 'count' ? 3 : 0,
      target: mode === 'count' ? 5 : 1,
      subtitle: mode === 'count' ? '3/5 · Tap +' : '08:30 · Tap switch',
      theme,
      autoCollapseMs: 4500,
    });
  } catch {
    // Non-fatal
  }
}
