import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  hasDeviceSettingsForUser,
  mergeRemoteSettingsWithDeviceLock,
  saveDeviceSettingsForUser,
  useHabitatStore,
} from '../src/store/useHabitatStore';

function installMemoryLocalStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  return map;
}

describe('per-device & per-account theme persistence', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
    useHabitatStore.getState().setUser(null);
    useHabitatStore.getState().resetData();
  });

  it('restores saved theme/optics across sign-out and subsequent sign-in on the same device', () => {
    const uid = 'user-device-1';
    useHabitatStore.getState().setUser({
      uid,
      email: 'u1@example.com',
      displayName: 'User One',
    });

    const custom = {
      ...DEFAULT_SETTINGS,
      theme: 'amber' as const,
      lensPreset: 'pov120' as const,
      lensStrength: 85,
      grainEnabled: false,
    };
    useHabitatStore.getState().setSettings(custom);
    saveDeviceSettingsForUser(uid, useHabitatStore.getState().settings);

    // Sign out clears session state and resets in-memory store
    useHabitatStore.getState().setUser(null);
    useHabitatStore.getState().resetData();

    // Sign back in later on the same device
    useHabitatStore.getState().setUser({
      uid,
      email: 'u1@example.com',
      displayName: 'User One',
    });

    const restored = useHabitatStore.getState().settings;
    expect(restored.theme).toBe('amber');
    expect(restored.lensPreset).toBe('pov120');
    expect(restored.lensStrength).toBe(85);
    expect(restored.grainEnabled).toBe(false);
  });

  it('keeps distinct device theme preferences per account and prevents remote device overwrite', () => {
    const uidA = 'user-a';
    const uidB = 'user-b';

    saveDeviceSettingsForUser(uidA, {
      ...DEFAULT_SETTINGS,
      theme: 'amber',
      lensPreset: 'extreme',
    });
    saveDeviceSettingsForUser(uidB, {
      ...DEFAULT_SETTINGS,
      theme: 'terminal',
      lensPreset: 'off',
    });

    expect(hasDeviceSettingsForUser(uidA)).toBe(true);
    expect(hasDeviceSettingsForUser('brand-new-user')).toBe(false);

    // Remote snapshot from another device tries to overwrite theme -> stripped for uidA
    const remoteUpdate = mergeRemoteSettingsWithDeviceLock(
      {
        theme: 'teal',
        lensPreset: 'off',
        rolloverHour: 5,
        onboardingCompleted: true,
      },
      uidA
    );
    expect(remoteUpdate.theme).toBeUndefined();
    expect(remoteUpdate.lensPreset).toBeUndefined();
    expect(remoteUpdate.rolloverHour).toBe(5);
    expect(remoteUpdate.onboardingCompleted).toBe(true);

    // Brand-new device with no local override adopts remote theme once
    const firstDeviceUpdate = mergeRemoteSettingsWithDeviceLock(
      {
        theme: 'fluorescent',
        lensPreset: 'subtle',
        rolloverHour: 3,
      },
      'brand-new-user'
    );
    expect(firstDeviceUpdate.theme).toBe('fluorescent');
    expect(firstDeviceUpdate.lensPreset).toBe('subtle');

    // Switching users on the same device loads each user's attached theme
    useHabitatStore.getState().setUser({ uid: uidA, email: null, displayName: null });
    expect(useHabitatStore.getState().settings.theme).toBe('amber');
    useHabitatStore.getState().setUser({ uid: uidB, email: null, displayName: null });
    expect(useHabitatStore.getState().settings.theme).toBe('terminal');
  });
});
