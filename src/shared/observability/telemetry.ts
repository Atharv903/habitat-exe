import { getFeatureFlag } from '../config/featureFlags';

export type TelemetryEventName =
  | 'app_open'
  | 'habit_created'
  | 'check_in'
  | 'streak_milestone'
  | 'onboarding_step'
  | 'crash';

export interface TelemetryRecord {
  id: string;
  name: TelemetryEventName;
  ts: number;
  props?: Record<string, string | number | boolean>;
}

const MAX_BUFFER = 100;
const buffer: TelemetryRecord[] = [];
const crashListeners = new Set<(err: Error, context?: string) => void>();

export function trackEvent(
  name: TelemetryEventName,
  props?: Record<string, string | number | boolean>
): void {
  if (name !== 'crash' && !getFeatureFlag('optInAnalytics')) {
    return;
  }
  buffer.push({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    ts: Date.now(),
    props,
  });
  if (buffer.length > MAX_BUFFER) {
    buffer.shift();
  }
}

export function getTelemetryBuffer(): readonly TelemetryRecord[] {
  return [...buffer];
}

export function clearTelemetryBuffer(): void {
  buffer.length = 0;
}

export function registerCrashListener(fn: (err: Error, context?: string) => void): () => void {
  crashListeners.add(fn);
  return () => crashListeners.delete(fn);
}

export function reportCrash(err: unknown, context?: string): void {
  const normalized = err instanceof Error ? err : new Error(String(err));
  trackEvent('crash', {
    context: context ?? 'runtime',
    message: normalized.message.slice(0, 120),
  });
  for (const fn of crashListeners) {
    try {
      fn(normalized, context);
    } catch {
      // Never throw inside crash reporter
    }
  }
}
