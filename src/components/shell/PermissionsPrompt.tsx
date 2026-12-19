import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Badge, Button, Dialog } from '../../ui';
import {
  getEffectiveNotificationPermission,
  getNativeExactAlarmState,
  openNativeExactAlarmSettings,
  requestReminderPermission,
} from '../../lib/notifications';
import {
  getOriginIslandStatus,
  openOriginIslandNotificationSettings,
  openOriginIslandOverlaySettings,
  type OriginIslandStatus,
} from '../../lib/originIsland';
import { useHabitatStore } from '../../store/useHabitatStore';

const DISMISS_KEY = 'habitat_permissions_dismissed_at_v1';
const DISMISS_COOLDOWN_MS = 24 * 60 * 60 * 1000;

type PermissionKey = 'notifications' | 'overlay' | 'island' | 'exact_alarm';

interface PermissionSnapshot {
  notifPerm: NotificationPermission | 'unsupported';
  exactAlarmState: 'granted' | 'denied' | 'unsupported';
  islandStatus: OriginIslandStatus | null;
}

interface PermissionRow {
  key: PermissionKey;
  title: string;
  description: string;
  actionLabel: string;
  missing: boolean;
  onAction: () => Promise<void>;
}

function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function isDismissCooldownActive(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || ts <= 0) return false;
    return Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function persistDismissTimestamp(): void {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
}

export const PermissionsPrompt: React.FC = () => {
  const originIslandEnabled = useHabitatStore(
    (s) => s.settings.originIslandEnabled !== false
  );
  const originIslandOverlayEnabled = useHabitatStore(
    (s) => s.settings.originIslandOverlayEnabled !== false
  );
  const pushToast = useHabitatStore((s) => s.pushToast);

  const [snapshot, setSnapshot] = useState<PermissionSnapshot | null>(null);
  const [open, setOpen] = useState(false);
  const [busyKey, setBusyKey] = useState<PermissionKey | null>(null);
  const [trackedKeys, setTrackedKeys] = useState<PermissionKey[]>([]);
  const hadMissingWhileOpenRef = useRef(false);

  const refreshStatus = useCallback(async (): Promise<PermissionSnapshot | null> => {
    if (!isNativeAndroid()) return null;
    try {
      const [notifPerm, exactAlarmState, islandStatus] = await Promise.all([
        getEffectiveNotificationPermission(),
        getNativeExactAlarmState(),
        getOriginIslandStatus(),
      ]);
      const next: PermissionSnapshot = {
        notifPerm,
        exactAlarmState,
        islandStatus,
      };
      setSnapshot(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    let active = true;

    void refreshStatus();

    const listenerPromise = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (active && isActive) {
        void refreshStatus();
      }
    }).catch(() => null);

    return () => {
      active = false;
      void listenerPromise.then((handle) => handle?.remove?.());
    };
  }, [refreshStatus]);

  const rows = useMemo<PermissionRow[]>(() => {
    if (!snapshot) return [];
    const island = snapshot.islandStatus;
    return [
      {
        key: 'notifications',
        title: 'Notifications',
        description: 'Deliver daily habit reminders and streak alerts.',
        actionLabel: 'Allow Notifications',
        missing:
          snapshot.notifPerm !== 'granted' && snapshot.notifPerm !== 'unsupported',
        onAction: async () => {
          setBusyKey('notifications');
          try {
            await requestReminderPermission();
          } finally {
            setBusyKey(null);
            await refreshStatus();
          }
        },
      },
      {
        key: 'overlay',
        title: 'Pop-Down Overlay',
        description: 'Show the theme-matched reminder capsule over other apps.',
        actionLabel: 'Enable Overlay',
        missing:
          originIslandOverlayEnabled &&
          island !== null &&
          !island.canDrawOverlays,
        onAction: async () => {
          await openOriginIslandOverlaySettings();
        },
      },
      {
        key: 'island',
        title: 'Origin Island Live Updates',
        description: 'Pin live daily progress in the status pill (Android 16+).',
        actionLabel: 'Enable Origin Island',
        missing:
          originIslandEnabled &&
          island !== null &&
          island.supportsLiveUpdates &&
          !island.canPostPromoted,
        onAction: async () => {
          await openOriginIslandNotificationSettings();
        },
      },
      {
        key: 'exact_alarm',
        title: 'Exact Alarms',
        description: 'Fire reminders on time even when the device is idling.',
        actionLabel: 'Allow Exact Alarms',
        missing: snapshot.exactAlarmState === 'denied',
        onAction: async () => {
          await openNativeExactAlarmSettings();
        },
      },
    ];
  }, [originIslandEnabled, originIslandOverlayEnabled, refreshStatus, snapshot]);

  const missingKeys = useMemo(
    () => rows.filter((r) => r.missing).map((r) => r.key),
    [rows]
  );

  useEffect(() => {
    if (!isNativeAndroid() || !snapshot) return;

    if (missingKeys.length > 0) {
      if (open) {
        hadMissingWhileOpenRef.current = true;
        setTrackedKeys((prev) => {
          const next = [...prev];
          let changed = false;
          for (const key of missingKeys) {
            if (!next.includes(key)) {
              next.push(key);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      } else if (!isDismissCooldownActive()) {
        hadMissingWhileOpenRef.current = true;
        setTrackedKeys(missingKeys);
        setOpen(true);
      }
      return;
    }

    if (open && hadMissingWhileOpenRef.current) {
      hadMissingWhileOpenRef.current = false;
      setOpen(false);
      setTrackedKeys([]);
      pushToast({
        title: 'Permissions Ready',
        message: 'Reminders and Origin Island are set up.',
      });
    }
  }, [missingKeys, open, pushToast, snapshot]);

  if (!isNativeAndroid() || !open) return null;

  const visibleRows = rows.filter((r) => trackedKeys.includes(r.key));
  if (visibleRows.length === 0) return null;

  const handleDismiss = () => {
    persistDismissTimestamp();
    hadMissingWhileOpenRef.current = false;
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      title="Setup Required Permissions"
      onClose={handleDismiss}
      footer={
        <Button onClick={handleDismiss}>
          Skip for now
        </Button>
      }
    >
      <p
        style={{
          margin: '0 0 var(--sp-3) 0',
          fontFamily: 'var(--font-ui)',
          fontSize: 'var(--fs-sm)',
          color: 'var(--text-primary)',
        }}
      >
        Enable the missing Android permissions below so reminders and Origin Island work reliably.
      </p>
      <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
        {visibleRows.map((row) => (
          <div
            key={row.key}
            style={{
              display: 'grid',
              gap: 'var(--sp-1)',
              padding: 'var(--sp-2)',
              background: 'var(--bg-well)',
              border: '1px solid var(--border-shadow)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--sp-2)',
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 'var(--fs-xs)',
                  fontWeight: 700,
                }}
              >
                {row.title}
              </span>
              <Badge tone={row.missing ? 'danger' : 'success'}>
                {row.missing ? 'MISSING' : 'READY'}
              </Badge>
            </div>
            <div
              style={{
                fontFamily: 'var(--font-ui)',
                fontSize: 'var(--fs-xs)',
                color: 'var(--text-muted)',
              }}
            >
              {row.description}
            </div>
            {row.missing && (
              <div style={{ marginTop: 'var(--sp-1)' }}>
                <Button
                  compact
                  variant="primary"
                  loading={busyKey === row.key}
                  onClick={() => void row.onAction()}
                >
                  {row.actionLabel}
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </Dialog>
  );
};
