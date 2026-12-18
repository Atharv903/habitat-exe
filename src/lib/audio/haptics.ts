import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/**
 * Haptics bridge: uses @capacitor/haptics when running inside a Capacitor
 * native shell (with direct Vibrator durations on Android for reliable OEM
 * feedback on Vivo/Samsung/Xiaomi), falling back to navigator.vibrate on web.
 */

export type HapticPattern = 'press' | 'complete' | 'error' | 'milestone';

function triggerWebVibration(pattern: HapticPattern): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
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
  if (!hasUserActivation) return;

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

export function triggerHaptic(pattern: HapticPattern, enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined') return;

  if (Capacitor.isNativePlatform()) {
    const isAndroid = Capacitor.getPlatform() === 'android';
    const fallback = () => triggerWebVibration(pattern);

    if (isAndroid) {
      // Android OEMs (e.g. Vivo OriginOS) frequently suppress CLOCK_TICK/impact
      // when system touch-feedback is low; Vibrator duration via VIBRATE permission
      // delivers consistent, crisp tactile ticks.
      const durationMs =
        pattern === 'press'
          ? 16
          : pattern === 'complete'
            ? 30
            : pattern === 'error'
              ? 48
              : 65;
      void Haptics.vibrate({ duration: durationMs }).catch(fallback);
      return;
    }

    switch (pattern) {
      case 'press':
        void Haptics.impact({ style: ImpactStyle.Light }).catch(fallback);
        return;
      case 'complete':
        void Haptics.notification({ type: NotificationType.Success }).catch(fallback);
        return;
      case 'error':
        void Haptics.notification({ type: NotificationType.Warning }).catch(fallback);
        return;
      case 'milestone':
        void Haptics.impact({ style: ImpactStyle.Heavy }).catch(fallback);
        return;
    }
  }

  triggerWebVibration(pattern);
}

export function isWebHapticsSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean(
    Capacitor.isNativePlatform() || typeof navigator.vibrate === 'function'
  );
}
