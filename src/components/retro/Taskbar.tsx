import React, { useEffect, useState } from 'react';
import { PixelIcon } from '../icons/PixelIcon';
import type { SyncState } from '../../types/habitat';

export interface TaskbarNavItem {
  path: string;
  label: string;
  icon: 'sun' | 'book' | 'calendar' | 'chart';
}

interface TaskbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  startOpen: boolean;
  onToggleStart: () => void;
  syncState: SyncState;
  timeFormat: '12h' | '24h';
  onShowSyncStatus?: () => void;
}

const NAV_ITEMS: TaskbarNavItem[] = [
  { path: '/', label: 'Today', icon: 'sun' },
  { path: '/habits', label: 'Habits', icon: 'book' },
  { path: '/calendar', label: 'Calendar', icon: 'calendar' },
  { path: '/insights', label: 'Insights', icon: 'chart' },
];

export const Taskbar: React.FC<TaskbarProps> = ({
  currentPath,
  onNavigate,
  startOpen,
  onToggleStart,
  syncState,
  timeFormat,
  onShowSyncStatus,
}) => {
  const [clockText, setClockText] = useState('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          hour12: timeFormat === '12h',
        })
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(timer);
  }, [timeFormat]);

  const syncIcon =
    syncState === 'offline'
      ? 'offline'
      : syncState === 'error'
        ? 'warning'
        : 'sync';

  const syncLabel =
    syncState === 'synced'
      ? 'Synced'
      : syncState === 'syncing'
        ? 'Syncing...'
        : syncState === 'offline'
          ? 'Offline (cached)'
          : 'Sync error';

  const shortTimeParts = clockText.split(' ');

  return (
    <nav className="taskbar" aria-label="Taskbar navigation">
      <button
        type="button"
        className={`start-btn ${startOpen ? 'start-btn--open' : ''}`}
        aria-expanded={startOpen}
        aria-haspopup="menu"
        aria-label="Start menu"
        data-sound={startOpen ? 'menu_close' : 'menu_open'}
        onClick={onToggleStart}
      >
        <PixelIcon name="computer" size={16} />
        <span className="start-btn__label">Start</span>
      </button>

      <div className="taskbar__tabs">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.path === '/'
              ? currentPath === '/'
              : currentPath.startsWith(item.path);
          return (
            <button
              key={item.path}
              type="button"
              className={`taskbar-tab ${isActive ? 'taskbar-tab--active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              aria-label={item.label}
              data-sound="tab"
              onClick={() => onNavigate(item.path)}
            >
              <PixelIcon name={item.icon} size={16} />
              <span className="taskbar-tab__label">{item.label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="taskbar__tray"
        onClick={onShowSyncStatus}
        aria-label={`Sync status: ${syncLabel}. Time: ${clockText}`}
        title={syncLabel}
        style={{ border: 'none', cursor: 'pointer', color: 'inherit' }}
      >
        <PixelIcon name={syncIcon} size={16} />
        <span>
          {shortTimeParts[0]}
          {shortTimeParts[1] && (
            <span className="taskbar__tray-ampm"> {shortTimeParts[1]}</span>
          )}
        </span>
      </button>
    </nav>
  );
};
