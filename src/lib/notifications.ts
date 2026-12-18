import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { getFirebaseServices } from './firebase';
import { getEffectiveDate } from './dates';
import { saveCompletion, saveSettings } from './sync';
import { useHabitatStore } from '../store/useHabitatStore';
import type { Habit } from '../types/habitat';

const HABITAT_CHANNEL_ID = 'habitat_reminders';
export const HABITAT_MILESTONE_CHANNEL_ID = 'habitat_milestones';
export const HABITAT_REMINDER_ACTION_TYPE = 'HABITAT_REMINDER_ACTIONS';
let channelCreated = false;
let actionHandlersRegistered = false;
const pendingNotifActions: Array<{
  actionId: string;
  habitId?: string;
  habitName?: string;
}> = [];

function isHabitPausedToday(habit: Habit, todayStr: string): boolean {
  return Boolean(habit.pausedUntil && habit.pausedUntil >= todayStr);
}

function hashReminderId(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2_000_000_000 || 1;
}

async function ensureNativeChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform() || channelCreated) return;
  try {
    await LocalNotifications.createChannel({
      id: HABITAT_CHANNEL_ID,
      name: 'Habit Reminders',
      description: 'Offline & scheduled daily reminders from HABITAT.EXE',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: HABITAT_MILESTONE_CHANNEL_ID,
      name: 'Streaks & Milestones',
      description: 'Quiet streak milestone alerts from HABITAT.EXE',
      importance: 3,
      visibility: 1,
      vibration: true,
    });
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: HABITAT_REMINDER_ACTION_TYPE,
          actions: [
            { id: 'done', title: 'Done' },
            { id: 'snooze_15', title: 'Snooze 15m' },
          ],
        },
      ],
    });
    channelCreated = true;
  } catch {
    // Ignore on unsupported platforms
  }
}

async function executeNotificationAction(item: {
  actionId: string;
  habitId?: string;
  habitName?: string;
}): Promise<void> {
  const store = useHabitatStore.getState();

  if (item.actionId === 'snooze_15') {
    scheduleSnoozeReminder(item.habitName ?? 'Habit', 15, item.habitId);
    return;
  }

  if (item.actionId === 'done' && item.habitId) {
    const habit = store.habits.find((h) => h.id === item.habitId);
    const today = getEffectiveDate(new Date(), store.settings.rolloverHour);
    const target = habit ? (habit.type === 'boolean' ? 1 : habit.target) : 1;
    await saveCompletion({
      id: `${item.habitId}_${today}`,
      habitId: item.habitId,
      date: today,
      status: 'completed',
      value: target,
      updatedAt: Date.now(),
    });
    store.pushToast({
      title: 'Checked in from reminder',
      message: `${habit?.name ?? item.habitName ?? 'Habit'} marked done for today.`,
    });
  }
}

export async function flushPendingNotificationActions(): Promise<void> {
  if (pendingNotifActions.length === 0) return;
  const store = useHabitatStore.getState();
  if (!store.initialSyncReady || !store.user) return;
  const queued = pendingNotifActions.splice(0, pendingNotifActions.length);
  for (const item of queued) {
    await executeNotificationAction(item);
  }
}

export function registerNativeNotificationActionHandlers(): void {
  if (!Capacitor.isNativePlatform() || actionHandlersRegistered) return;
  actionHandlersRegistered = true;

  void LocalNotifications.addListener(
    'localNotificationActionPerformed',
    (event) => {
      const actionId = event.actionId;
      const extra = (event.notification?.extra ?? {}) as {
        habitId?: string;
        habitName?: string;
      };
      const store = useHabitatStore.getState();
      const item = { actionId, habitId: extra.habitId, habitName: extra.habitName };

      if (actionId === 'done' && (!store.initialSyncReady || !store.user)) {
        pendingNotifActions.push(item);
        return;
      }
      void executeNotificationAction(item);
    }
  ).catch(() => {});
}

export async function getNativeExactAlarmState(): Promise<
  'granted' | 'denied' | 'unsupported'
> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return res.exact_alarm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function openNativeExactAlarmSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch {
    // Ignore if unavailable on older Android API levels
  }
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (Capacitor.isNativePlatform()) {
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function getEffectiveNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  return getNotificationPermission();
}

export async function requestReminderPermission(): Promise<{
  permission: NotificationPermission | 'unsupported';
  fcmToken: string | null;
}> {
  if (Capacitor.isNativePlatform()) {
    await ensureNativeChannel();
    const res = await LocalNotifications.requestPermissions();
    const perm: NotificationPermission =
      res.display === 'granted'
        ? 'granted'
        : res.display === 'denied'
          ? 'denied'
          : 'default';
    if (perm === 'granted') {
      await syncNativeHabitReminders(useHabitatStore.getState().habits);
    }
    return { permission: perm, fcmToken: null };
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { permission: 'unsupported', fcmToken: null };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { permission, fcmToken: null };
  }

  const services = getFirebaseServices();
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!services || !vapidKey || String(vapidKey).startsWith('your_')) {
    return { permission, fcmToken: null };
  }

  try {
    const supported = await isSupported();
    if (!supported) return { permission, fcmToken: null };

    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(services.app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: reg,
    });

    if (token) {
      const existing = useHabitatStore.getState().settings.fcmTokens ?? [];
      if (!existing.includes(token)) {
        await saveSettings({ fcmTokens: [...existing, token] });
      }
    }
    return { permission, fcmToken: token || null };
  } catch {
    return { permission, fcmToken: null };
  }
}

export function triggerLocalNotification(title: string, body: string): void {
  useHabitatStore.getState().pushToast({ title, message: body });

  if (Capacitor.isNativePlatform()) {
    void (async () => {
      try {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') return;
        await ensureNativeChannel();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: hashReminderId(`immediate_${title}_${Date.now()}`),
              title,
              body,
              channelId: HABITAT_CHANNEL_ID,
              schedule: { at: new Date(Date.now() + 250), allowWhileIdle: true },
            },
          ],
        });
      } catch {
        // Toast already shown
      }
    })();
    return;
  }

  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, {
        body,
        icon: '/icons/icon-192.png',
        tag: `habitat-${title}`,
      });
    } catch {
      navigator.serviceWorker?.ready
        .then((reg) =>
          reg.showNotification(title, {
            body,
            icon: '/icons/icon-192.png',
          })
        )
        .catch(() => {});
    }
  }
}

export function scheduleSnoozeReminder(
  habitName: string,
  minutes = 10,
  habitId?: string
): number {
  useHabitatStore.getState().pushToast({
    title: 'Reminder Snoozed',
    message: `"${habitName}" will chime again in ${minutes} min.`,
  });

  if (Capacitor.isNativePlatform()) {
    const id = hashReminderId(`snooze_${habitName}_${Date.now()}`);
    void (async () => {
      try {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') return;
        await ensureNativeChannel();
        await LocalNotifications.schedule({
          notifications: [
            {
              id,
              title: 'HABITAT.EXE Reminder (Snoozed)',
              body: `Time for: ${habitName}`,
              channelId: HABITAT_CHANNEL_ID,
              actionTypeId: HABITAT_REMINDER_ACTION_TYPE,
              extra: { kind: 'snooze', habitId, habitName },
              schedule: {
                at: new Date(Date.now() + minutes * 60_000),
                allowWhileIdle: true,
              },
            },
          ],
        });
      } catch {
        // Ignore if permission denied
      }
    })();
    return id;
  }

  return window.setTimeout(() => {
    triggerLocalNotification(
      'HABITAT.EXE Reminder (Snoozed)',
      `Time for: ${habitName}`
    );
  }, minutes * 60_000);
}

/**
 * Re-schedules all native Android habit reminder times offline so they fire
 * reliably even when the app is closed or after device reboot.
 */
export async function syncNativeHabitReminders(habits: Habit[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    await ensureNativeChannel();

    const pending = await LocalNotifications.getPending();
    const habitReminderNotifications = pending.notifications.filter((n) => {
      const extra = n.extra as { kind?: string } | undefined;
      return !extra?.kind || extra.kind === 'habit_reminder';
    });
    if (habitReminderNotifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: habitReminderNotifications.map((n) => ({ id: n.id })),
      });
    }

    const todayStr = getEffectiveDate(
      new Date(),
      useHabitatStore.getState().settings.rolloverHour
    );
    const toSchedule = [];
    for (const habit of habits) {
      if (
        habit.archived ||
        habit.trashedAt ||
        habit.deletedAt ||
        isHabitPausedToday(habit, todayStr) ||
        !habit.reminderTimes?.length
      ) {
        continue;
      }
      for (const hhmm of habit.reminderTimes) {
        const [hStr, mStr] = hhmm.split(':');
        const hour = Number(hStr);
        const minute = Number(mStr);
        if (!Number.isInteger(hour) || !Number.isInteger(minute)) continue;
        toSchedule.push({
          id: hashReminderId(`${habit.id}_${hhmm}`),
          title: 'HABITAT.EXE Reminder',
          body: `Scheduled: ${habit.name}`,
          channelId: HABITAT_CHANNEL_ID,
          actionTypeId: HABITAT_REMINDER_ACTION_TYPE,
          extra: { kind: 'habit_reminder', habitId: habit.id, habitName: habit.name },
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
        });
      }
    }

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule });
    }
  } catch {
    // Non-fatal if OS rejects scheduling
  }
}

/**
 * Starts foreground FCM listener (web only) and a 30-second clock check for
 * per-habit reminder times (`HH:mm`). Returns a cleanup function.
 */
export function startReminderEngine(
  getHabits: () => Habit[],
  onReminderDue: (habit: Habit) => void
): () => void {
  const firedKeys = new Set<string>();

  const checkDueReminders = () => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;

    const todayStr = getEffectiveDate(
      now,
      useHabitatStore.getState().settings.rolloverHour
    );
    for (const habit of getHabits()) {
      if (
        habit.archived ||
        habit.trashedAt ||
        habit.deletedAt ||
        isHabitPausedToday(habit, todayStr) ||
        !habit.reminderTimes?.length
      ) {
        continue;
      }
      if (habit.reminderTimes.includes(hhmm)) {
        const key = `${habit.id}_${dayKey}_${hhmm}`;
        if (!firedKeys.has(key)) {
          firedKeys.add(key);
          if (!Capacitor.isNativePlatform()) {
            triggerLocalNotification('HABITAT.EXE Reminder', `Scheduled: ${habit.name}`);
          }
          onReminderDue(habit);
        }
      }
    }
  };

  const intervalId = window.setInterval(checkDueReminders, 30_000);
  checkDueReminders();

  let unsubFcm: (() => void) | null = null;
  if (!Capacitor.isNativePlatform()) {
    const services = getFirebaseServices();
    if (services) {
      isSupported()
        .then((ok) => {
          if (!ok) return;
          const messaging = getMessaging(services.app);
          unsubFcm = onMessage(messaging, (payload) => {
            const title = payload.notification?.title ?? 'HABITAT.EXE Reminder';
            const body =
              payload.notification?.body ?? 'A scheduled habit is waiting.';
            triggerLocalNotification(title, body);
          });
        })
        .catch(() => {});
    }
  }

  return () => {
    window.clearInterval(intervalId);
    unsubFcm?.();
  };
}
