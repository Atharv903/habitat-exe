import React, { useEffect, useState } from 'react';
import { getMonthGridDays } from '../../lib/dates';
import type { InboxMessage, SyncState, UserSettings } from '../../types/habitat';
import { Badge, Button, PixelRing, Slider, Toggle, Window } from '../../ui';
import { PixelIcon } from '../icons/PixelIcon';

type TrayPanel = 'none' | 'sync' | 'progress' | 'volume' | 'clock' | 'inbox';

interface SystemTrayV2Props {
  syncState: SyncState;
  timeFormat: '12h' | '24h';
  doneCount: number;
  totalCount: number;
  settings: UserSettings;
  messages: InboxMessage[];
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onForceSync: () => void;
  onOpenProfile?: () => void;
  onMarkAllRead: () => void;
}

export const SystemTrayV2: React.FC<SystemTrayV2Props> = ({
  syncState,
  timeFormat,
  doneCount,
  totalCount,
  settings,
  messages,
  onUpdateSettings,
  onForceSync,
  onOpenProfile,
  onMarkAllRead,
}) => {
  const [panel, setPanel] = useState<TrayPanel>('none');
  const [clockText, setClockText] = useState('');

  useEffect(() => {
    const update = () => {
      setClockText(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          hour12: timeFormat === '12h',
        })
      );
    };
    update();
    const id = window.setInterval(update, 15000);
    return () => window.clearInterval(id);
  }, [timeFormat]);

  const unread = messages.filter((m) => !m.read).length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const togglePanel = (p: TrayPanel) => setPanel((cur) => (cur === p ? 'none' : p));

  const now = new Date();
  const miniDays = getMonthGridDays(now.getFullYear(), now.getMonth(), settings.weekStartsOn).slice(0, 35);

  return (
    <>
      <div className="shell-tray-bar" aria-label="System tray">
        {onOpenProfile && (
          <button
            type="button"
            className="shell-tray-btn shell-tray-btn--desktop-only"
            aria-label="Open Resident Profile"
            title="Open Resident Profile"
            style={{ justifyContent: 'center', padding: '0 4px' }}
            onClick={() => {
              setPanel('none');
              onOpenProfile();
            }}
          >
            {settings.profile?.avatarPhotoDataUrl ? (
              <img
                src={settings.profile.avatarPhotoDataUrl}
                alt={settings.profile.displayName || 'Profile'}
                style={{
                  width: 22,
                  height: 22,
                  objectFit: 'cover',
                  display: 'block',
                  imageRendering: 'auto',
                  boxShadow: 'var(--elev-sunken)',
                }}
              />
            ) : (
              <PixelIcon name={settings.profile?.avatarIcon ?? 'computer'} size={16} />
            )}
          </button>
        )}
        <button
          type="button"
          className={`shell-tray-btn shell-tray-btn--desktop-only ${panel === 'sync' ? 'shell-tray-btn--active' : ''}`}
          aria-label={`Sync: ${syncState}`}
          onClick={() => togglePanel('sync')}
        >
          {syncState === 'synced' ? 'OK' : syncState === 'offline' ? 'OFF' : '...'}
        </button>
        <button
          type="button"
          className={`shell-tray-btn shell-tray-btn--desktop-only ${panel === 'progress' ? 'shell-tray-btn--active' : ''}`}
          aria-label={`Today progress ${pct}%`}
          onClick={() => togglePanel('progress')}
        >
          {pct}%
        </button>
        <button
          type="button"
          className={`shell-tray-btn shell-tray-btn--desktop-only ${panel === 'volume' ? 'shell-tray-btn--active' : ''}`}
          aria-label="Volume mixer"
          onClick={() => togglePanel('volume')}
        >
          {settings.soundEnabled ? 'VOL' : 'MUTE'}
        </button>
        <button
          type="button"
          className={`shell-tray-btn shell-tray-btn--desktop-only ${panel === 'inbox' ? 'shell-tray-btn--active' : ''}`}
          aria-label={`Notifications: ${unread} unread`}
          onClick={() => togglePanel('inbox')}
        >
          IN{unread > 0 ? `(${unread})` : ''}
        </button>
        <button
          type="button"
          className={`shell-tray-btn ${panel === 'clock' ? 'shell-tray-btn--active' : ''}`}
          aria-label={`Clock: ${clockText}`}
          onClick={() => togglePanel('clock')}
        >
          {clockText}
        </button>
      </div>

      {panel !== 'none' && (
        <div className="shell-tray-popover">
          <Window
            title={
              panel === 'sync'
                ? 'Sync Status'
                : panel === 'progress'
                  ? 'Today Progress'
                  : panel === 'volume'
                    ? 'Volume Mixer'
                    : panel === 'inbox'
                      ? 'Notifications'
                      : now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
            }
            onClose={() => setPanel('none')}
          >
            {panel === 'sync' && (
              <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>State</span>
                  <Badge tone={syncState === 'synced' ? 'success' : syncState === 'error' ? 'danger' : 'accent'}>
                    {syncState}
                  </Badge>
                </div>
                <Button compact onClick={onForceSync}>Sync now</Button>
              </div>
            )}

            {panel === 'progress' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
                <PixelRing percent={pct} size={60} />
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-sm)' }}>
                  <div>{doneCount} / {totalCount} done</div>
                  <div style={{ color: 'var(--text-muted)' }}>Today</div>
                </div>
              </div>
            )}

            {panel === 'volume' && (
              <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                <Toggle
                  checked={settings.soundEnabled}
                  onChange={(v) => onUpdateSettings({ soundEnabled: v })}
                  label="Sound enabled"
                />
                <Slider
                  label="UI"
                  value={Math.round(settings.uiVolume * 100)}
                  unit="%"
                  onChange={(v) => onUpdateSettings({ uiVolume: v / 100 })}
                />
                <Slider
                  label="Feedback"
                  value={Math.round(settings.feedbackVolume * 100)}
                  unit="%"
                  onChange={(v) => onUpdateSettings({ feedbackVolume: v / 100 })}
                />
                <Slider
                  label="Ambience"
                  value={Math.round(settings.ambienceVolume * 100)}
                  unit="%"
                  onChange={(v) => onUpdateSettings({ ambienceVolume: v / 100 })}
                />
              </div>
            )}

            {panel === 'inbox' && (
              <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                {messages.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                    No notifications.
                  </p>
                ) : (
                  messages.slice(0, 5).map((m) => (
                    <div key={m.id} style={{ fontSize: 'var(--fs-xs)', borderBottom: '1px solid var(--border-shadow)', paddingBottom: 4 }}>
                      <strong>{m.subject}</strong>
                      <div style={{ color: 'var(--text-muted)' }}>{m.body}</div>
                    </div>
                  ))
                )}
                {unread > 0 && (
                  <Button compact onClick={onMarkAllRead}>Mark all read</Button>
                )}
              </div>
            )}

            {panel === 'clock' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)' }}>
                {miniDays.map((d) => (
                  <span
                    key={d}
                    style={{
                      padding: 3,
                      background: Number(d.split('-')[2]) === now.getDate() ? 'var(--bg-selection)' : undefined,
                      color: Number(d.split('-')[2]) === now.getDate() ? 'var(--text-selection)' : undefined,
                    }}
                  >
                    {Number(d.split('-')[2])}
                  </span>
                ))}
              </div>
            )}
          </Window>
        </div>
      )}
    </>
  );
};
