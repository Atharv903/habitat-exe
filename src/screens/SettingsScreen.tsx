import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { deleteAccountAndAllData, signOutFirebase } from '../lib/firebase';
import {
  clearPreviewStoreFromLocal,
  forcePushDirtyQueue,
  forceServerSync,
  resetLocalSyncCache,
  saveSettings,
} from '../lib/sync';
import { getEffectiveDate, getTimezoneInfo } from '../lib/dates';
import {
  getNotificationPermission,
  requestReminderPermission,
  scheduleSnoozeReminder,
  triggerLocalNotification,
} from '../lib/notifications';
import {
  exportAsCSV,
  exportAsJSON,
  importFromCSV,
  importFromJSON,
} from '../lib/exportImport';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { RetroInput, RetroSelect } from '../components/retro/RetroInput';
import { Dialog } from '../components/retro/Dialog';
import { isWebHapticsSupported } from '../lib/audio/haptics';
import type {
  GlitchIntensity,
  LensPreset,
  ThemeVariant,
} from '../types/habitat';

export const SettingsScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    habits,
    completions,
    settings,
    syncState,
    lastSyncError,
    syncReport,
    swUpdateAction,
    opticsTier,
    opticsNotice,
    unlockedAchievements,
    setUser,
    resetData,
    pushToast,
  } = useHabitatStore();
  const [syncLabBusy, setSyncLabBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [permStatus, setPermStatus] = useState(getNotificationPermission());
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleEnableNotifications = async () => {
    const res = await requestReminderPermission();
    setPermStatus(res.permission);
    pushToast({
      title: 'Notifications',
      message:
        res.permission === 'granted'
          ? res.fcmToken
            ? 'Push & local reminders enabled.'
            : 'Local browser reminders enabled.'
          : `Permission state: ${res.permission}`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = file.name.toLowerCase().endsWith('.csv')
        ? await importFromCSV(text, habits)
        : await importFromJSON(text);
      pushToast({
        title: 'Import Complete',
        message: `Imported ${summary.habitsCount} habits and ${summary.completionsCount} check-ins.`,
      });
    } catch (err: unknown) {
      pushToast({
        title: 'Import Error',
        message: err instanceof Error ? err.message : 'Unable to parse file.',
        kind: 'error',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSignOut = async () => {
    if (user?.isPreview) {
      try {
        localStorage.removeItem('habitat_exe_preview_session');
      } catch {
        // Ignore
      }
      setUser(null);
      resetData();
      return;
    }
    await signOutFirebase();
    resetData();
  };

  const handleDeleteAccount = async () => {
    if (!user || deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeleting(true);
    try {
      if (user.isPreview) {
        clearPreviewStoreFromLocal();
        try {
          localStorage.removeItem('habitat_exe_preview_session');
        } catch {
          // Ignore
        }
        resetData();
        setUser(null);
      } else {
        await deleteAccountAndAllData(user.uid);
        try {
          localStorage.removeItem(`habitat_uid_cache_${user.uid}`);
        } catch {
          // Ignore
        }
        resetData();
        setUser(null);
      }
      setDeleteDialogOpen(false);
      setDeleteConfirmText('');
      pushToast({
        title: 'Account Deleted',
        message: 'All terminal data has been permanently erased.',
      });
    } catch (err: unknown) {
      pushToast({
        title: 'Delete Failed',
        message: err instanceof Error ? err.message : 'Unable to delete account.',
        kind: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window title="Control Panel — Appearance & Audio" icon="settings">
        <div className="retro-groupbox">
          <span className="retro-groupbox__legend">Theme Variant</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            {(
              [
                ['teal', 'Teal Desktop'],
                ['terminal', 'Phosphor Terminal'],
                ['fluorescent', 'Office Fluorescent'],
                ['amber', 'Amber LCD'],
              ] as [ThemeVariant, string][]
            ).map(([key, label]) => (
              <RetroButton
                key={key}
                variant={settings.theme === key ? 'primary' : 'default'}
                onClick={() =>
                  void saveSettings({
                    theme: key,
                    ...(key === 'amber' && settings.lensPreset === 'off'
                      ? { lensPreset: 'pov120' }
                      : {}),
                  })
                }
              >
                {label}
              </RetroButton>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.crtEnabled}
              onChange={(e) => void saveSettings({ crtEnabled: e.target.checked })}
              style={{ width: 20, height: 20 }}
            />
            <span>CRT scanlines & atmosphere</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.reduceMotion}
              onChange={(e) => void saveSettings({ reduceMotion: e.target.checked })}
              style={{ width: 20, height: 20 }}
            />
            <span>Reduce motion</span>
          </label>
        </div>
      </Window>

      <Window title="Optics & Atmosphere" icon="terminal">
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <span className="retro-badge">
              TIER:{' '}
              {settings.cleanMode
                ? 'BYPASSED (CLEAN)'
                : settings.lensPreset === 'off'
                  ? 'LENS OFF'
                  : settings.reduceMotion
                    ? 'OFF (REDUCE MOTION)'
                    : opticsTier.toUpperCase()}
            </span>
            {opticsNotice && <span className="retro-badge">{opticsNotice}</span>}
            <RetroButton
              compact
              variant={settings.cleanMode ? 'primary' : 'default'}
              onClick={() =>
                void saveSettings({ cleanMode: !settings.cleanMode })
              }
            >
              {settings.cleanMode ? 'Clean Mode: ON (Tap to Restore)' : 'Clean Mode (1-Tap Off)'}
            </RetroButton>
          </div>

          {settings.cleanMode && (
            <div className="retro-well" style={{ padding: 8, fontSize: 12 }}>
              Clean Mode is ON — Lens, Glitch, Grain, Bloom, Hot Spot, and Idle Dimming are bypassed. Tap "Clean Mode: ON" or adjust any control below to re-enable.
            </div>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 8,
            }}
          >
            <RetroSelect
              label="Lens"
              value={settings.lensPreset}
              onChange={(e) =>
                void saveSettings({
                  lensPreset: e.target.value as LensPreset,
                  cleanMode: false,
                })
              }
            >
              <option value="off">Off</option>
              <option value="subtle">Subtle</option>
              <option value="pov120">POV-120</option>
              <option value="extreme">Extreme</option>
            </RetroSelect>

            <RetroSelect
              label="Glitch"
              value={settings.glitchIntensity}
              onChange={(e) =>
                void saveSettings({
                  glitchIntensity: e.target.value as GlitchIntensity,
                  cleanMode: false,
                })
              }
            >
              <option value="off">Off</option>
              <option value="whisper">Whisper</option>
              <option value="light">Light</option>
            </RetroSelect>
          </div>

          <label style={{ fontSize: 13 }}>
            <div>Lens strength ({settings.lensStrength}%)</div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={settings.lensStrength}
              onChange={(e) =>
                void saveSettings({
                  lensStrength: Number(e.target.value),
                  cleanMode: false,
                })
              }
              style={{ width: '100%', minHeight: 36 }}
            />
          </label>

          <label style={{ fontSize: 13 }}>
            <div>Atmosphere ({settings.atmosphereIntensity}%)</div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={settings.atmosphereIntensity}
              onChange={(e) =>
                void saveSettings({
                  atmosphereIntensity: Number(e.target.value),
                  cleanMode: false,
                })
              }
              style={{ width: '100%', minHeight: 36 }}
            />
          </label>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 6,
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.grainEnabled}
                onChange={(e) =>
                  void saveSettings({
                    grainEnabled: e.target.checked,
                    cleanMode: false,
                  })
                }
                style={{ width: 20, height: 20 }}
              />
              <span>Grain</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.bloomEnabled}
                onChange={(e) =>
                  void saveSettings({
                    bloomEnabled: e.target.checked,
                    cleanMode: false,
                  })
                }
                style={{ width: 20, height: 20 }}
              />
              <span>Bloom / Halation</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.hotspotEnabled}
                onChange={(e) =>
                  void saveSettings({
                    hotspotEnabled: e.target.checked,
                    cleanMode: false,
                  })
                }
                style={{ width: 20, height: 20 }}
              />
              <span>Backlight hot spot</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.idleDimmingEnabled}
                onChange={(e) =>
                  void saveSettings({
                    idleDimmingEnabled: e.target.checked,
                    cleanMode: false,
                  })
                }
                style={{ width: 20, height: 20 }}
              />
              <span>Idle dimming</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.performanceModeAuto}
                onChange={(e) =>
                  void saveSettings({ performanceModeAuto: e.target.checked })
                }
                style={{ width: 20, height: 20 }}
              />
              <span>Performance mode (auto)</span>
            </label>
          </div>
        </div>
      </Window>

      <Window title="Audio & Haptics" icon="star">
        <div style={{ display: 'grid', gap: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => void saveSettings({ soundEnabled: e.target.checked })}
              style={{ width: 20, height: 20 }}
            />
            <span>Sounds: On / Off</span>
          </label>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10,
            }}
          >
            <label style={{ fontSize: 13 }}>
              <div>Master Volume ({Math.round(settings.masterVolume * 100)}%)</div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(e) =>
                  void saveSettings({ masterVolume: Number(e.target.value) })
                }
                style={{ width: '100%', minHeight: 36 }}
              />
            </label>
            <label style={{ fontSize: 13 }}>
              <div>UI Sounds ({Math.round(settings.uiVolume * 100)}%)</div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.uiVolume}
                onChange={(e) =>
                  void saveSettings({ uiVolume: Number(e.target.value) })
                }
                style={{ width: '100%', minHeight: 36 }}
              />
            </label>
            <label style={{ fontSize: 13 }}>
              <div>Feedback / Rewards ({Math.round(settings.feedbackVolume * 100)}%)</div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.feedbackVolume}
                onChange={(e) =>
                  void saveSettings({ feedbackVolume: Number(e.target.value) })
                }
                style={{ width: '100%', minHeight: 36 }}
              />
            </label>
            <label style={{ fontSize: 13 }}>
              <div>Ambience ({Math.round(settings.ambienceVolume * 100)}%)</div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.ambienceVolume}
                onChange={(e) =>
                  void saveSettings({ ambienceVolume: Number(e.target.value) })
                }
                style={{ width: '100%', minHeight: 36 }}
              />
            </label>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.ambienceEnabled}
              onChange={(e) =>
                void saveSettings({ ambienceEnabled: e.target.checked })
              }
              style={{ width: 20, height: 20 }}
            />
            <span>Liminal office ambience bed (50Hz hum &amp; HVAC)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.hapticsEnabled}
              onChange={(e) =>
                void saveSettings({ hapticsEnabled: e.target.checked })
              }
              style={{ width: 20, height: 20 }}
            />
            <span>
              Haptic feedback
              {!isWebHapticsSupported() && (
                <span className="retro-muted" style={{ fontSize: 12, marginLeft: 6 }}>
                  (not supported by this mobile browser)
                </span>
              )}
            </span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.reduceAudioIntensity}
              onChange={(e) =>
                void saveSettings({ reduceAudioIntensity: e.target.checked })
              }
              style={{ width: 20, height: 20 }}
            />
            <span>Reduce audio intensity (tame swells &amp; reverb)</span>
          </label>

          <div style={{ marginTop: 4 }}>
            <RetroButton onClick={() => navigate('/sound-lab')}>
              Open Sound Lab
            </RetroButton>
          </div>
        </div>
      </Window>

      <Window title="Clock & Day Rollover" icon="clock">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 8,
          }}
        >
          <RetroSelect
            label="Day rolls over at"
            value={settings.rolloverHour}
            onChange={(e) =>
              void saveSettings({ rolloverHour: Number(e.target.value) })
            }
          >
            {[0, 1, 2, 3, 4, 5, 6].map((h) => (
              <option key={h} value={h}>
                {h === 0 ? '12:00 AM (Midnight)' : `${h}:00 AM`}
              </option>
            ))}
          </RetroSelect>

          <RetroSelect
            label="Week starts on"
            value={settings.weekStartsOn}
            onChange={(e) =>
              void saveSettings({ weekStartsOn: Number(e.target.value) as 0 | 1 })
            }
          >
            <option value={1}>Monday</option>
            <option value={0}>Sunday</option>
          </RetroSelect>

          <RetroSelect
            label="Time format"
            value={settings.timeFormat}
            onChange={(e) =>
              void saveSettings({ timeFormat: e.target.value as '12h' | '24h' })
            }
          >
            <option value="12h">12-hour</option>
            <option value="24h">24-hour</option>
          </RetroSelect>
        </div>
      </Window>

      <Window title="Reminders & Notifications" icon="info">
        <p style={{ marginTop: 0, fontSize: 13 }}>
          Browser notification permission:{' '}
          <strong className="mono-stat">{permStatus.toUpperCase()}</strong>
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <RetroButton
            variant="primary"
            onClick={() => void handleEnableNotifications()}
          >
            Enable Reminders
          </RetroButton>
          <RetroButton
            onClick={() =>
              triggerLocalNotification(
                'HABITAT.EXE Test Signal',
                'The fluorescent lights hum softly.'
              )
            }
          >
            Send Test Notification
          </RetroButton>
          <RetroButton
            onClick={() => scheduleSnoozeReminder('Test Habit', 10)}
          >
            Snooze Test (10m)
          </RetroButton>
        </div>
      </Window>

      <Window title="Data Backup & Setup Wizard" icon="floppy">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.csv"
          onChange={(e) => void handleImportFile(e)}
          className="sr-only"
          aria-label="Import backup file"
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <RetroButton
            onClick={() =>
              exportAsJSON(habits, completions, settings, unlockedAchievements)
            }
          >
            Export JSON
          </RetroButton>
          <RetroButton onClick={() => exportAsCSV(habits, completions)}>
            Export CSV
          </RetroButton>
          <RetroButton
            variant="primary"
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON / CSV
          </RetroButton>
          <RetroButton
            onClick={() => {
              void saveSettings({ onboardingCompleted: false });
              navigate('/setup');
            }}
          >
            Re-run Setup Wizard
          </RetroButton>
        </div>
      </Window>

      <Window title="Sync Lab — Cloud Diagnostics" icon="terminal">
        {(() => {
          const tz = getTimezoneInfo();
          const todayKey = getEffectiveDate(new Date(), settings.rolloverHour);
          const colNames = ['habits', 'completions', 'settings', 'achievements'] as const;
          const diagPayload = {
            projectId: syncReport.projectId,
            emulatorActive: syncReport.emulatorActive,
            authProvider: syncReport.authProvider,
            authState: syncReport.authState,
            uid: syncReport.uid,
            email: syncReport.email,
            syncState,
            lastSyncError,
            firstServerHandshakeDone: syncReport.firstServerHandshakeDone,
            serverHandshakeStatus: syncReport.serverHandshakeStatus,
            pendingQueueSize: syncReport.pendingQueueSize,
            inFlightWrites: syncReport.inFlightWrites,
            appBuildVersion: syncReport.appBuildVersion,
            swVersion: syncReport.swVersion,
            swUpdateAvailable: syncReport.swUpdateAvailable,
            timezone: tz.timeZone,
            utcOffset: tz.offsetLabel,
            rolloverHour: settings.rolloverHour,
            todayDateKey: todayKey,
            collections: syncReport.collections,
            events: syncReport.events,
          };

          const handleCopyDiag = async () => {
            const text = JSON.stringify(diagPayload, null, 2);
            try {
              await navigator.clipboard.writeText(text);
              pushToast({
                title: 'Diagnostics Copied',
                message: 'Sync Lab report copied to clipboard.',
                kind: 'success',
              });
            } catch {
              pushToast({
                title: 'Clipboard Blocked',
                message: 'Copy manually from Sync Lab event log.',
                kind: 'warning',
              });
            }
          };

          return (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <span className="retro-badge">SYNC: {syncState.toUpperCase()}</span>
                <span className="retro-badge">
                  HANDSHAKE: {syncReport.serverHandshakeStatus.toUpperCase()}
                </span>
                <span className="retro-badge">QUEUE: {syncReport.pendingQueueSize}</span>
                {syncReport.emulatorActive && (
                  <span className="retro-badge">EMULATOR</span>
                )}
                {syncReport.swUpdateAvailable && swUpdateAction && (
                  <RetroButton
                    compact
                    variant="primary"
                    onClick={() => swUpdateAction()}
                  >
                    New Version Available (Reload)
                  </RetroButton>
                )}
              </div>

              <div
                className="retro-well"
                style={{
                  display: 'grid',
                  gap: 4,
                  fontSize: 12,
                  fontFamily: 'var(--font-mono)',
                  wordBreak: 'break-word',
                }}
              >
                <div>projectId: {syncReport.projectId}</div>
                <div>
                  auth: {syncReport.authState} ({syncReport.authProvider})
                </div>
                <div>uid: {syncReport.uid ?? 'none'}</div>
                <div>email: {syncReport.email ?? 'none'}</div>
                <div>
                  build: {syncReport.appBuildVersion} | sw: {syncReport.swVersion}
                </div>
                <div>
                  tz: {tz.timeZone} ({tz.offsetLabel}) | today: {todayKey} (rollover {settings.rolloverHour}h)
                </div>
                <div>
                  pendingWrites(inflight/queue): {syncReport.inFlightWrites} /{' '}
                  {syncReport.pendingQueueSize}
                </div>
                {lastSyncError && (
                  <div style={{ color: 'var(--danger-red)' }}>
                    lastError: {lastSyncError}
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                {colNames.map((colName) => {
                  const col = syncReport.collections[colName];
                  return (
                    <div
                      key={colName}
                      className="retro-sunken"
                      style={{
                        fontSize: 11,
                        fontFamily: 'var(--font-mono)',
                        padding: 6,
                        display: 'grid',
                        gap: 2,
                      }}
                    >
                      <div>
                        <strong>{colName}</strong>: status={col.status} | fromCache=
                        {String(col.fromCache)} | hasPendingWrites=
                        {String(col.hasPendingWrites)}
                      </div>
                      <div>
                        local={col.localCount} / server=
                        {col.serverCount === null ? '?' : col.serverCount} | lastSnap=
                        {col.lastSnapshotAt
                          ? new Date(col.lastSnapshotAt).toLocaleTimeString()
                          : 'never'}{' '}
                        | lastSrv=
                        {col.lastServerSnapshotAt
                          ? new Date(col.lastServerSnapshotAt).toLocaleTimeString()
                          : 'never'}
                      </div>
                      {col.errorMessage && (
                        <div style={{ color: 'var(--danger-red)' }}>
                          err: {col.errorMessage}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <RetroButton
                  compact
                  variant="primary"
                  disabled={syncLabBusy || Boolean(user?.isPreview)}
                  onClick={async () => {
                    setSyncLabBusy(true);
                    try {
                      await forceServerSync();
                      pushToast({ title: 'Sync Lab', message: 'Force pull completed.' });
                    } finally {
                      setSyncLabBusy(false);
                    }
                  }}
                >
                  Force pull
                </RetroButton>
                <RetroButton
                  compact
                  disabled={syncLabBusy || Boolean(user?.isPreview)}
                  onClick={async () => {
                    setSyncLabBusy(true);
                    try {
                      const res = await forcePushDirtyQueue();
                      pushToast({
                        title: 'Force Push',
                        message: `Flushed ${res.flushed}, remaining ${res.remaining}.`,
                      });
                    } finally {
                      setSyncLabBusy(false);
                    }
                  }}
                >
                  Force push (dirty only)
                </RetroButton>
                <RetroButton
                  compact
                  disabled={syncLabBusy || !user || Boolean(user.isPreview)}
                  onClick={() => {
                    if (user) void resetLocalSyncCache(user.uid);
                  }}
                >
                  Clear local cache (keeps server data)
                </RetroButton>
                <RetroButton compact onClick={() => void handleCopyDiag()}>
                  Copy diagnostics to clipboard
                </RetroButton>
              </div>

              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  Last {syncReport.events.length} Sync Events / Errors (max 20)
                </div>
                <div
                  className="retro-sunken"
                  style={{
                    maxHeight: 150,
                    overflowY: 'auto',
                    fontSize: 11,
                    fontFamily: 'var(--font-mono)',
                    padding: 6,
                    display: 'grid',
                    gap: 3,
                  }}
                >
                  {syncReport.events.length === 0 ? (
                    <span className="retro-muted">No sync events recorded yet.</span>
                  ) : (
                    syncReport.events.map((ev) => (
                      <div
                        key={ev.id}
                        style={{
                          color:
                            ev.level === 'error'
                              ? 'var(--danger-red)'
                              : 'inherit',
                        }}
                      >
                        [{new Date(ev.ts).toLocaleTimeString()}] {ev.level.toUpperCase()}:{' '}
                        {ev.message}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </Window>

      <Window title="Account & Security" icon="key">
        <p style={{ marginTop: 0, fontSize: 13 }}>
          Signed in as <strong>{user?.email ?? 'Unknown'}</strong>
          {user?.isPreview ? ' (Local Offline Preview)' : ''}.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <RetroButton onClick={() => void handleSignOut()}>Sign Out</RetroButton>
          <RetroButton
            variant="danger"
            onClick={() => setDeleteDialogOpen(true)}
          >
            Delete Account & All Data
          </RetroButton>
        </div>
      </Window>

      <Dialog
        open={deleteDialogOpen}
        title="Delete Account & All Data"
        icon="warning"
        onClose={() => {
          if (!deleting) {
            setDeleteDialogOpen(false);
            setDeleteConfirmText('');
          }
        }}
        confirmLabel={deleting ? 'Deleting...' : 'Erase Permanently'}
        dangerConfirm
        confirmDisabled={
          deleting || deleteConfirmText.trim().toUpperCase() !== 'DELETE'
        }
        onConfirm={() => void handleDeleteAccount()}
      >
        <p style={{ margin: '0 0 8px 0' }}>
          This permanently deletes all habits, check-in history, settings, and
          your account record. Type <strong>DELETE</strong> to confirm.
        </p>
        <RetroInput
          aria-label="Type DELETE to confirm"
          placeholder="DELETE"
          value={deleteConfirmText}
          onChange={(e) => setDeleteConfirmText(e.target.value)}
        />
      </Dialog>
    </div>
  );
};
