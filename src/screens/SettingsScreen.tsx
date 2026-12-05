import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { deleteAccountAndAllData, signOutFirebase } from '../lib/firebase';
import { clearPreviewStoreFromLocal, saveSettings } from '../lib/sync';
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
import type { ThemeVariant } from '../types/habitat';

export const SettingsScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    habits,
    completions,
    settings,
    unlockedAchievements,
    setUser,
    resetData,
    pushToast,
  } = useHabitatStore();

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
              ] as [ThemeVariant, string][]
            ).map(([key, label]) => (
              <RetroButton
                key={key}
                variant={settings.theme === key ? 'primary' : 'default'}
                onClick={() => void saveSettings({ theme: key })}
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
            <span>Haptic feedback</span>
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
