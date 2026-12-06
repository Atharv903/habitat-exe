/**
 * Haptics bridge: uses @capacitor/haptics when running inside a Capacitor
 * native shell, falling back to navigator.vibrate on mobile web browsers.
 */

export type HapticPattern = 'press' | 'complete' | 'error' | 'milestone';

interface CapacitorHapticsPlugin {
  impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  notification?: (opts: {
    type: 'SUCCESS' | 'WARNING' | 'ERROR';
  }) => Promise<void>;
  vibrate?: (opts: { duration: number }) => Promise<void>;
}

function getCapacitorHaptics(): CapacitorHapticsPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { Haptics?: CapacitorHapticsPlugin } };
    }
  ).Capacitor;
  return cap?.Plugins?.Haptics ?? null;
}

export function triggerHaptic(pattern: HapticPattern, enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined') return;

  const nativeHaptics = getCapacitorHaptics();
  if (nativeHaptics) {
    try {
      switch (pattern) {
        case 'press':
          void nativeHaptics.impact?.({ style: 'LIGHT' });
          return;
        case 'complete':
          void nativeHaptics.notification?.({ type: 'SUCCESS' });
          return;
        case 'error':
          void nativeHaptics.notification?.({ type: 'WARNING' });
          return;
        case 'milestone':
          void nativeHaptics.impact?.({ style: 'HEAVY' });
          return;
      }
    } catch {
      // Fall through to web vibration
    }
  }

  const hasUserActivation =
    !('userActivation' in navigator) ||
    Boolean((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive);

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
  return Boolean(getCapacitorHaptics() || typeof navigator.vibrate === 'function');
}
