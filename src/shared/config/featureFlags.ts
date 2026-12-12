export type FeatureFlagKey =
  | 'uiV2'
  | 'motionV2'
  | 'optInAnalytics'
  | 'adaptiveFrameGovernor'
  | 'biometricLock';

export type FeatureFlagMap = Record<FeatureFlagKey, boolean>;

const STORAGE_KEY = 'habitat_feature_flags_v1';

export const DEFAULT_FEATURE_FLAGS: FeatureFlagMap = {
  uiV2: true,
  motionV2: true,
  optInAnalytics: false,
  adaptiveFrameGovernor: true,
  biometricLock: false,
};

function readStoredFlags(): Partial<FeatureFlagMap> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const result: Partial<FeatureFlagMap> = {};
    for (const key of Object.keys(DEFAULT_FEATURE_FLAGS) as FeatureFlagKey[]) {
      const v = (parsed as Record<string, unknown>)[key];
      if (typeof v === 'boolean') result[key] = v;
    }
    return result;
  } catch {
    return {};
  }
}

function readUrlFlagOverride(key: FeatureFlagKey): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.getAll('flag').find((entry) => entry.startsWith(`${key}:`));
    if (!val) return null;
    const raw = val.slice(key.length + 1).toLowerCase();
    if (raw === 'on' || raw === '1' || raw === 'true') return true;
    if (raw === 'off' || raw === '0' || raw === 'false') return false;
  } catch {
    // Ignore malformed query strings
  }
  return null;
}

export function getFeatureFlag(key: FeatureFlagKey): boolean {
  const urlOverride = readUrlFlagOverride(key);
  if (urlOverride !== null) return urlOverride;
  const stored = readStoredFlags();
  if (typeof stored[key] === 'boolean') return stored[key]!;
  return DEFAULT_FEATURE_FLAGS[key];
}

export function setFeatureFlag(key: FeatureFlagKey, value: boolean): FeatureFlagMap {
  const next: FeatureFlagMap = {
    ...DEFAULT_FEATURE_FLAGS,
    ...readStoredFlags(),
    [key]: value,
  };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  }
  return next;
}

export function getAllFeatureFlags(): FeatureFlagMap {
  const stored = readStoredFlags();
  const out: FeatureFlagMap = { ...DEFAULT_FEATURE_FLAGS, ...stored };
  for (const key of Object.keys(DEFAULT_FEATURE_FLAGS) as FeatureFlagKey[]) {
    const urlOverride = readUrlFlagOverride(key);
    if (urlOverride !== null) out[key] = urlOverride;
  }
  return out;
}
