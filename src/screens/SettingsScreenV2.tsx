import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { saveSettings } from '../lib/sync';
import type { GlitchIntensity, LensPreset, ThemeVariant } from '../types/habitat';
import {
  Badge,
  Button,
  SearchField,
  SegmentedControl,
  Select,
  Slider,
  Toggle,
  Window,
} from '../ui';

type PanelId = 'appearance' | 'optics' | 'sound' | 'schedule' | 'accessibility' | 'about';

const PANELS: { id: PanelId; title: string; desc: string }[] = [
  { id: 'appearance', title: 'Appearance', desc: 'Theme, density, scanlines, defrag heatmap' },
  { id: 'optics', title: 'Optics & CRT', desc: 'Scanlines, lens, glitch, grain, bloom, clean mode' },
  { id: 'sound', title: 'Sound & Haptics', desc: 'Volume mixer, ambience, vibration' },
  { id: 'schedule', title: 'Schedule', desc: 'Rollover hour, week start, time format' },
  { id: 'accessibility', title: 'Accessibility', desc: 'Reduce motion, left-handed taskbar, tips' },
  { id: 'about', title: 'About', desc: 'Version, UI Kit, Recycle Bin' },
];

export const SettingsScreenV2: React.FC = () => {
  const navigate = useNavigate();
  const { settings, opticsTier, opticsNotice } = useHabitatStore();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<PanelId>('appearance');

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
    </div>
  );
};
