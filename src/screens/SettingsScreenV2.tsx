import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { deleteAccountAndAllData } from '../lib/firebase';
import { exportAsCSV, exportAsJSON, importFromJSON } from '../lib/exportImport';
import { clearPreviewStoreFromLocal, resetLocalSyncCache, saveSettings } from '../lib/sync';
import {
  getEffectiveNotificationPermission,
  getNativeExactAlarmState,
  openNativeExactAlarmSettings,
  requestReminderPermission,
} from '../lib/notifications';
import {
  getOriginIslandStatus,
  openOriginIslandNotificationSettings,
  openOriginIslandOverlaySettings,
  previewOriginIslandCapsule,
  type OriginIslandStatus,
} from '../lib/originIsland';
import { getFeatureFlag, setFeatureFlag } from '../shared/config/featureFlags';
import type { GlitchIntensity, LensPreset, ThemeVariant } from '../types/habitat';
import {
  Badge,
  Button,
  Dialog,
  SearchField,
  SegmentedControl,
  Select,
  Slider,
  TextField,
  Toggle,
  Window,
} from '../ui';

type PanelId = 'appearance' | 'optics' | 'sound' | 'schedule' | 'data' | 'accessibility' | 'about';

const PANELS: { id: PanelId; title: string; desc: string }[] = [
  { id: 'appearance', title: 'Appearance', desc: 'Theme, density, scanlines, defrag heatmap' },
  { id: 'optics', title: 'Optics & CRT', desc: 'Scanlines, lens, glitch, grain, bloom, clean mode' },
  { id: 'sound', title: 'Sound & Haptics', desc: 'Volume mixer, ambience, vibration' },
  { id: 'schedule', title: 'Schedule', desc: 'Rollover hour, week start, time format' },
  { id: 'data', title: 'Data & Privacy', desc: 'Export, JSON restore, telemetry, account deletion' },
  { id: 'accessibility', title: 'Accessibility', desc: 'Reduce motion, left-handed taskbar, tips' },
  { id: 'about', title: 'About', desc: 'Version, UI Kit, Motion Lab, Recycle Bin' },
];

export const SettingsScreenV2: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    habits,
    completions,
    settings,
    unlockedAchievements,
    opticsTier,
    opticsNotice,
    pushToast,
    resetData,
  } = useHabitatStore();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<PanelId>('appearance');
  const [analyticsOn, setAnalyticsOn] = useState(() => getFeatureFlag('optInAnalytics'));
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>('default');
  const [exactAlarmState, setExactAlarmState] = useState<string>('unsupported');
  const [islandStatus, setIslandStatus] = useState<OriginIslandStatus | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (active !== 'schedule') return;
    void getEffectiveNotificationPermission().then(setNotifPerm);
    void getNativeExactAlarmState().then(setExactAlarmState);
    void getOriginIslandStatus().then(setIslandStatus);
  }, [active]);

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importFromJSON(text);
      pushToast({
        title: 'Backup restored',
        message: `Imported ${res.habitsCount} habits and ${res.completionsCount} check-ins.`,
      });
    } catch (err) {
      pushToast({
        title: 'Invalid backup file',
        message: err instanceof Error ? err.message : 'Unable to parse JSON backup.',
        kind: 'error',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleClearLocalCache = async () => {
    if (user?.isPreview) {
      clearPreviewStoreFromLocal();
      pushToast({ title: 'Preview cache cleared', message: 'Local preview storage reset.' });
      return;
    }
    if (user?.uid) {
      await resetLocalSyncCache(user.uid);
      pushToast({ title: 'Cache cleared', message: 'Re-pulling latest records from Firestore.' });
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeleteBusy(true);
    try {
      if (user?.isPreview) {
        clearPreviewStoreFromLocal();
        localStorage.removeItem('habitat_exe_preview_session');
        resetData();
      } else if (user?.uid) {
        await deleteAccountAndAllData(user.uid);
        await resetLocalSyncCache(user.uid);
        resetData();
      }
      setDeleteDialogOpen(false);
      pushToast({ title: 'Account deleted', message: 'All habits, completions, and account data removed.' });
    } catch (err) {
      pushToast({
        title: 'Deletion blocked',
        message: err instanceof Error ? err.message : 'Could not delete account right now.',
        kind: 'error',
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const visiblePanels = PANELS.filter(
    (p) =>
      !search.trim() ||
      p.title.toLowerCase().includes(search.trim().toLowerCase()) ||
      p.desc.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window title="Control Panel">
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          <SearchField value={search} onChange={setSearch} placeholder="Search settings..." />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 'var(--sp-2)' }}>
            {visiblePanels.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`ui-btn ${active === p.id ? 'ui-btn--primary' : ''}`}
                style={{ flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', padding: 'var(--sp-2)' }}
                onClick={() => setActive(p.id)}
              >
                <span>{p.title}</span>
                <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 400, opacity: 0.85 }}>{p.desc}</span>
              </button>
            ))}
          </div>
        </div>
      </Window>

      <Window title={PANELS.find((p) => p.id === active)?.title ?? 'Settings'}>
        {active === 'appearance' && (
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            <SegmentedControl
              ariaLabel="Theme"
              options={[
                { value: 'teal' as ThemeVariant, label: 'Teal' },
                { value: 'terminal' as ThemeVariant, label: 'Terminal' },
                { value: 'fluorescent' as ThemeVariant, label: 'Fluorescent' },
                { value: 'amber' as ThemeVariant, label: 'Amber' },
                { value: 'olive' as ThemeVariant, label: 'Olive' },
              ]}
              value={settings.theme}
              onChange={(theme) => void saveSettings({ theme })}
            />
            <SegmentedControl
              ariaLabel="Density"
              options={[
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'compact', label: 'Compact' },
              ]}
              value={settings.density ?? 'comfortable'}
              onChange={(density) => void saveSettings({ density })}
            />
            <Toggle
              checked={
                (() => {
                  try {
                    return localStorage.getItem('habitat_ui_v2_pref_v1') !== '0';
                  } catch {
                    return true;
                  }
                })()
              }
              onChange={(uiV2) => {
                try {
                  sessionStorage.removeItem('habitat_ui_override_v1');
                  localStorage.setItem('habitat_ui_v2_pref_v1', uiV2 ? '1' : '0');
                } catch {
                  // ignore
                }
                void saveSettings({ featureFlags: { ...settings.featureFlags, uiV2 } });
              }}
              label="Enable UI v2 shell & redesigned screens"
            />
            <Toggle
              checked={settings.crtEnabled}
              onChange={(crtEnabled) => void saveSettings({ crtEnabled })}
              label="CRT scanlines & atmosphere"
            />
            <Toggle
              checked={Boolean(settings.defragHeatmap)}
              onChange={(defragHeatmap) => void saveSettings({ defragHeatmap })}
              label="Defrag block heatmap style"
            />
            <Toggle
              checked={Boolean(settings.screensaverEnabled)}
              onChange={(screensaverEnabled) => void saveSettings({ screensaverEnabled })}
              label="Idle hallway screensaver (desktop)"
            />
          </div>
        )}

        {active === 'optics' && (
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', alignItems: 'center' }}>
              <Badge tone="accent">
                TIER:{' '}
                {settings.cleanMode
                  ? 'CLEAN'
                  : settings.lensPreset === 'off'
                    ? 'LENS OFF'
                    : settings.reduceMotion
                      ? 'REDUCE MOTION'
                      : opticsTier.toUpperCase()}
              </Badge>
              {opticsNotice && <Badge>{opticsNotice}</Badge>}
              <Button
                compact
                variant={settings.cleanMode ? 'primary' : 'secondary'}
                onClick={() => void saveSettings({ cleanMode: !settings.cleanMode })}
              >
                {settings.cleanMode ? 'Clean Mode: ON (Restore)' : 'Clean Mode (1-Tap Off)'}
              </Button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--sp-2)' }}>
              <Select
                label="Lens"
                value={settings.lensPreset}
                onChange={(lensPreset) =>
                  void saveSettings({
                    lensPreset: lensPreset as LensPreset,
                    cleanMode: false,
                  })
                }
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'subtle', label: 'Subtle' },
                  { value: 'pov120', label: 'POV-120' },
                  { value: 'extreme', label: 'Extreme' },
                ]}
              />
              <Select
                label="Glitch"
                value={settings.glitchIntensity}
                onChange={(glitchIntensity) =>
                  void saveSettings({
                    glitchIntensity: glitchIntensity as GlitchIntensity,
                    cleanMode: false,
                  })
                }
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'whisper', label: 'Whisper' },
                  { value: 'light', label: 'Light' },
                ]}
              />
            </div>

            <Slider
              label="Lens strength"
              value={settings.lensStrength}
              step={5}
              unit="%"
              onChange={(lensStrength) =>
                void saveSettings({ lensStrength, cleanMode: false })
              }
            />
            <Slider
              label="Atmosphere"
              value={settings.atmosphereIntensity}
              step={5}
              unit="%"
              onChange={(atmosphereIntensity) =>
                void saveSettings({ atmosphereIntensity, cleanMode: false })
              }
            />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--sp-1)' }}>
              <Toggle
                checked={settings.crtEnabled}
                onChange={(crtEnabled) => void saveSettings({ crtEnabled })}
                label="CRT scanlines"
              />
              <Toggle
                checked={settings.grainEnabled}
                onChange={(grainEnabled) => void saveSettings({ grainEnabled, cleanMode: false })}
                label="Grain"
              />
              <Toggle
                checked={settings.bloomEnabled}
                onChange={(bloomEnabled) => void saveSettings({ bloomEnabled, cleanMode: false })}
                label="Bloom / halation"
              />
              <Toggle
                checked={settings.hotspotEnabled}
                onChange={(hotspotEnabled) => void saveSettings({ hotspotEnabled, cleanMode: false })}
                label="Backlight hot spot"
              />
              <Toggle
                checked={settings.idleDimmingEnabled}
                onChange={(idleDimmingEnabled) => void saveSettings({ idleDimmingEnabled, cleanMode: false })}
                label="Idle dimming"
              />
              <Toggle
                checked={settings.performanceModeAuto}
                onChange={(performanceModeAuto) => void saveSettings({ performanceModeAuto })}
                label="Auto perf downgrade"
              />
            </div>
          </div>
        )}

        {active === 'sound' && (
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <Toggle
              checked={settings.soundEnabled}
              onChange={(soundEnabled) => void saveSettings({ soundEnabled })}
              label="Sound effects"
            />
            <Toggle
              checked={settings.hapticsEnabled}
              onChange={(hapticsEnabled) => void saveSettings({ hapticsEnabled })}
              label="Haptics"
            />
            <Slider
              label="Master volume"
              value={Math.round(settings.masterVolume * 100)}
              unit="%"
              onChange={(v) => void saveSettings({ masterVolume: v / 100 })}
            />
            <Button compact onClick={() => navigate('/sound-lab')}>Open Sound Lab</Button>
          </div>
        )}

        {active === 'schedule' && (
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            <Slider
              label="Rollover hour"
              value={settings.rolloverHour}
              min={0}
              max={12}
              unit="h"
              onChange={(rolloverHour) => void saveSettings({ rolloverHour })}
            />
            <SegmentedControl
              ariaLabel="Time format"
              options={[
                { value: '12h', label: '12-hour' },
                { value: '24h', label: '24-hour' },
              ]}
              value={settings.timeFormat}
              onChange={(timeFormat) => void saveSettings({ timeFormat })}
            />

            <div
              style={{
                borderTop: '1px solid var(--border-shadow)',
                paddingTop: 'var(--sp-2)',
                display: 'grid',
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
                Origin Island &amp; Live Capsule (Android 16)
              </span>
              <Toggle
                checked={settings.originIslandEnabled !== false}
                onChange={(originIslandEnabled) =>
                  void saveSettings({ originIslandEnabled })
                }
                label="Live daily progress in Origin Island"
              />
              <Toggle
                checked={settings.originIslandOverlayEnabled !== false}
                onChange={(originIslandOverlayEnabled) =>
                  void saveSettings({ originIslandOverlayEnabled })
                }
                label="Theme-matched pop-down reminder switch (4.5s auto-tuck)"
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)' }}>
                <Badge tone={notifPerm === 'granted' ? 'accent' : undefined}>
                  Notifications: {notifPerm}
                </Badge>
                {islandStatus && (
                  <>
                    <Badge tone={islandStatus.canDrawOverlays ? 'accent' : undefined}>
                      Overlay: {islandStatus.canDrawOverlays ? 'ON' : 'OFF'}
                    </Badge>
                    <Badge tone={islandStatus.canPostPromoted ? 'accent' : undefined}>
                      Origin Island API {islandStatus.androidApi}: {islandStatus.canPostPromoted ? 'READY' : 'CHECK'}
                    </Badge>
                  </>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
                {notifPerm !== 'granted' && (
                  <Button
                    compact
                    variant="primary"
                    onClick={async () => {
                      const res = await requestReminderPermission();
                      setNotifPerm(res.permission);
                      void getOriginIslandStatus().then(setIslandStatus);
                    }}
                  >
                    Allow Notifications
                  </Button>
                )}
                {exactAlarmState === 'denied' && (
                  <Button
                    compact
                    onClick={() => void openNativeExactAlarmSettings()}
                  >
                    Allow Exact Alarms
                  </Button>
                )}
                <Button
                  compact
                  onClick={() => void openOriginIslandNotificationSettings()}
                >
                  Origin Island Settings
                </Button>
                <Button
                  compact
                  onClick={() => void openOriginIslandOverlaySettings()}
                >
                  Overlay Permission
                </Button>
                <Button
                  compact
                  variant="primary"
                  onClick={() =>
                    void previewOriginIslandCapsule('boolean', settings.theme)
                  }
                >
                  Test Rocker Pop-Down
                </Button>
                <Button
                  compact
                  onClick={() =>
                    void previewOriginIslandCapsule('count', settings.theme)
                  }
                >
                  Test +1 Counter
                </Button>
              </div>
            </div>
          </div>
        )}

        {active === 'data' && (
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
              <Button
                compact
                variant="primary"
                onClick={() => exportAsJSON(habits, completions, settings, unlockedAchievements)}
              >
                Export JSON Backup
              </Button>
              <Button compact onClick={() => exportAsCSV(habits, completions)}>
                Export CSV
              </Button>
              <Button compact onClick={() => importInputRef.current?.click()}>
                Restore JSON Backup
              </Button>
              <Button compact onClick={() => void handleClearLocalCache()}>
                Clear Local Cache
              </Button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportJson(e)}
                style={{ display: 'none' }}
              />
            </div>

            <Toggle
              checked={analyticsOn}
              onChange={(v) => {
                setAnalyticsOn(v);
                setFeatureFlag('optInAnalytics', v);
              }}
              label="Opt-in local diagnostic telemetry (no ad tracking)"
            />

            <div style={{ borderTop: '1px solid var(--border-shadow)', paddingTop: 'var(--sp-2)', display: 'grid', gap: 'var(--sp-2)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                Permanently erase your cloud Firestore records and sign-in account, or clear local preview data.
              </span>
              <div>
                <Button compact variant="danger" onClick={() => { setDeleteConfirmText(''); setDeleteDialogOpen(true); }}>
                  Delete Account & All Data
                </Button>
              </div>
            </div>
          </div>
        )}

        {active === 'accessibility' && (
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <Toggle
              checked={settings.reduceMotion}
              onChange={(reduceMotion) => void saveSettings({ reduceMotion })}
              label="Reduce motion"
            />
            <Toggle
              checked={Boolean(settings.leftHandedMode)}
              onChange={(leftHandedMode) => void saveSettings({ leftHandedMode })}
              label="Left-handed taskbar layout"
            />
            <Toggle
              checked={Boolean(settings.showTipOfDay)}
              onChange={(showTipOfDay) => void saveSettings({ showTipOfDay })}
              label="Show Tip of the Day at startup"
            />
          </div>
        )}

        {active === 'about' && (
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'center' }}>
              <Badge tone="accent">UI v2</Badge>
              <span>HABITAT.EXE v1.0</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
              <Button compact onClick={() => navigate('/ui-kit')}>Open /ui-kit</Button>
              <Button compact onClick={() => navigate('/motion-lab')}>Open /motion-lab</Button>
              <Button compact onClick={() => navigate('/recycle-bin')}>Open Recycle Bin</Button>
              <Button compact onClick={() => navigate('/notepad')}>Open Notepad</Button>
            </div>
          </div>
        )}
      </Window>

      <Dialog
        open={deleteDialogOpen}
        title="Delete Account & All Data"
        onClose={() => !deleteBusy && setDeleteDialogOpen(false)}
        footer={
          <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
            <Button disabled={deleteBusy} onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={deleteBusy || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
              onClick={() => void handleDeleteAccount()}
            >
              {deleteBusy ? 'Deleting...' : 'Delete Forever'}
            </Button>
          </div>
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
          <p style={{ margin: 0, fontSize: 'var(--fs-sm)' }}>
            This permanently deletes your habits, completion history, settings, achievements, and Firebase account. This cannot be undone.
          </p>
          <TextField
            label="Type DELETE to confirm"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="DELETE"
          />
        </div>
      </Dialog>
    </div>
  );
};
