import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { getFirebaseServices } from './firebase';
import { saveSettings } from './sync';
import { useHabitatStore } from '../store/useHabitatStore';
import type { Habit } from '../types/habitat';

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestReminderPermission(): Promise<{
  permission: NotificationPermission | 'unsupported';
  fcmToken: string | null;
}> {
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

export function triggerLocalNotification(
  title: string,
  body: string
): void {
  useHabitatStore.getState().pushToast({ title, message: body });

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
      // Some mobile browsers require ServiceWorkerRegistration.showNotification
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
  minutes = 10
): number {
  useHabitatStore.getState().pushToast({
    title: 'Reminder Snoozed',
    message: `"${habitName}" will chime again in ${minutes} min.`,
  });
  return window.setTimeout(() => {
    triggerLocalNotification(
      `HABITAT.EXE Reminder (Snoozed)`,
      `Time for: ${habitName}`
    );
  }, minutes * 60_000);
}

/**
 * Starts foreground FCM listener and a 30-second clock check for per-habit
 * reminder times (`HH:mm`). Returns a cleanup function.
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

    for (const habit of getHabits()) {
      if (habit.archived || !habit.reminderTimes?.length) continue;
      if (habit.reminderTimes.includes(hhmm)) {
        const key = `${habit.id}_${dayKey}_${hhmm}`;
        if (!firedKeys.has(key)) {
          firedKeys.add(key);
          triggerLocalNotification('HABITAT.EXE Reminder', `Scheduled: ${habit.name}`);
          onReminderDue(habit);
        }
      }
    }
  };

  const intervalId = window.setInterval(checkDueReminders, 30_000);
  checkDueReminders();

  let unsubFcm: (() => void) | null = null;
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

  return () => {
    window.clearInterval(intervalId);
    unsubFcm?.();
  };
}
