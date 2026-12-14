import React from 'react';
import { PixelIcon } from '../icons/PixelIcon';
import { SystemTrayV2 } from './SystemTrayV2';
import type { InboxMessage, SyncState, UserSettings } from '../../types/habitat';

interface TaskbarV2Props {
  currentPath: string;
  onNavigate: (path: string) => void;
  startOpen: boolean;
  onToggleStart: () => void;
  onOpenRun: () => void;
  syncState: SyncState;
  doneCount: number;
  totalCount: number;
  settings: UserSettings;
  messages: InboxMessage[];
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onForceSync: () => void;
  onOpenProfile?: () => void;
  onMarkAllRead: () => void;
}

const LEFT_NAV = [
  { path: '/', label: 'Today', icon: 'sun' as const },
  { path: '/habits', label: 'Habits', icon: 'book' as const },
];

const RIGHT_NAV = [
  { path: '/calendar', label: 'Calendar', icon: 'calendar' as const },
  { path: '/insights', label: 'Insights', icon: 'chart' as const },
];

export const TaskbarV2: React.FC<TaskbarV2Props> = ({
  currentPath,
  onNavigate,
  startOpen,
  onToggleStart,
  onOpenRun,
  syncState,
  doneCount,
  totalCount,
  settings,
  messages,
  onUpdateSettings,
  onForceSync,
  onOpenProfile,
  onMarkAllRead,
}) => {
  const renderTab = (item: { path: string; label: string; icon: 'sun' | 'book' | 'calendar' | 'chart' }) => {
    const isActive = item.path === '/' ? currentPath === '/' : currentPath.startsWith(item.path);
    return (
      <button
        key={item.path}
        type="button"
        className={`taskbar-tab ${isActive ? 'taskbar-tab--active' : ''}`}
        aria-current={isActive ? 'page' : undefined}
        aria-label={item.label}
        onClick={() => onNavigate(item.path)}
      >
        <PixelIcon name={item.icon} size={16} />
        <span className="taskbar-tab__label">{item.label}</span>
      </button>
    );
  };

  return (
    <nav className="taskbar" aria-label="Taskbar navigation">
      <button
        type="button"
        className={`start-btn ${startOpen ? 'start-btn--open' : ''}`}
        aria-expanded={startOpen}
        aria-label="Start menu"
        onClick={onToggleStart}
      >
        <PixelIcon name="computer" size={16} />
        <span className="start-btn__label">Start</span>
      </button>

      <div className="taskbar__tabs">
        {LEFT_NAV.map(renderTab)}
        <button
          type="button"
          className="ui-btn ui-btn--primary shell-quickadd-btn"
          aria-label="Run command or quick add habit"
          onClick={onOpenRun}
        >
          +
        </button>
        {RIGHT_NAV.map(renderTab)}
      </div>

      <SystemTrayV2
        syncState={syncState}
        timeFormat={settings.timeFormat}
        doneCount={doneCount}
        totalCount={totalCount}
        settings={settings}
        messages={messages}
        onUpdateSettings={onUpdateSettings}
        onForceSync={onForceSync}
        onOpenProfile={onOpenProfile ?? (() => onNavigate('/profile'))}
        onMarkAllRead={onMarkAllRead}
      />
    </nav>
  );
};
