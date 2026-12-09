import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/**
 * Haptics bridge: uses @capacitor/haptics when running inside a Capacitor
 * native shell, falling back to navigator.vibrate on mobile web browsers.
 */

export type HapticPattern = 'press' | 'complete' | 'error' | 'milestone';

export function triggerHaptic(pattern: HapticPattern, enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined') return;

  if (Capacitor.isNativePlatform()) {
    try {
      switch (pattern) {
        case 'press':
          void Haptics.impact({ style: ImpactStyle.Light });
          return;
        case 'complete':
          void Haptics.notification({ type: NotificationType.Success });
          return;
        case 'error':
          void Haptics.notification({ type: NotificationType.Warning });
          return;
        case 'milestone':
          void Haptics.impact({ style: ImpactStyle.Heavy });
          return;
      }
    } catch {
      // Fall through to web vibration
    }
  }

  const hasUserActivation =
    !('userActivation' in navigator) ||
    Boolean(
      (
        navigator as Navigator & {
          userActivation?: { hasBeenActive: boolean };
        }
      ).userActivation?.hasBeenActive
    );

  if (typeof navigator.vibrate === 'function' && hasUserActivation) {
    try {
      switch (pattern) {
        case 'press':
          navigator.vibrate(18);
          break;
        case 'complete':
          navigator.vibrate([18, 36, 26]);
          break;
        case 'error':
          navigator.vibrate([32, 28, 32]);
          break;
        case 'milestone':
          navigator.vibrate([35, 45, 55, 45, 75]);
          break;
      }
    } catch {
      // Ignore restricted vibration calls
    }
  }
}

export function isWebHapticsSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean(
    Capacitor.isNativePlatform() || typeof navigator.vibrate === 'function'
  );
}
