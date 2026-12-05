import React, { useEffect, useRef } from 'react';
import { PixelIcon } from '../icons/PixelIcon';

interface StartMenuProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onOpenAbout: () => void;
  onSignOut?: () => void;
  userEmail?: string | null;
}

export const StartMenu: React.FC<StartMenuProps> = ({
  open,
  onClose,
  onNavigate,
  onOpenAbout,
  onSignOut,
  userEmail,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]') ?? []
    );
    items[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        prevFocus?.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const activeIdx = items.findIndex((el) => el === document.activeElement);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          activeIdx < 0
            ? 0
            : (activeIdx + delta + items.length) % items.length;
        items[nextIdx]?.focus();
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        const activeIdx = items.findIndex((el) => el === document.activeElement);
        const delta = e.shiftKey ? -1 : 1;
        const nextIdx =
          activeIdx < 0
            ? 0
            : (activeIdx + delta + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !target.closest('.start-btn')
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [open, onClose]);

  if (!open) return null;

  const go = (path: string) => {
    onNavigate(path);
    onClose();
  };

  return (
    <div
      ref={menuRef}
      className="start-menu"
      role="menu"
      aria-label="HABITAT.EXE Start Menu"
    >
      <div className="start-menu__spine">HABITAT 2000</div>
      <div className="start-menu__items">
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/')}
        >
          <PixelIcon name="sun" size={16} />
          <span>Today</span>
        </button>
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/habits')}
        >
          <PixelIcon name="book" size={16} />
          <span>All Habits</span>
        </button>
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/habits/new')}
        >
          <PixelIcon name="plus" size={16} />
          <span>New Habit...</span>
        </button>
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/calendar')}
        >
          <PixelIcon name="calendar" size={16} />
          <span>Calendar</span>
        </button>
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/insights')}
        >
          <PixelIcon name="chart" size={16} />
          <span>Insights Terminal</span>
        </button>
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/weekly-review')}
        >
          <PixelIcon name="floppy" size={16} />
          <span>Weekly Review</span>
        </button>
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/achievements')}
        >
          <PixelIcon name="trophy" size={16} />
          <span>Achievements</span>
        </button>

        <div className="start-menu__divider" />

        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/settings')}
        >
          <PixelIcon name="settings" size={16} />
          <span>Settings</span>
        </button>
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => go('/sound-lab')}
        >
          <PixelIcon name="terminal" size={16} />
          <span>Sound Lab</span>
        </button>
        <button
          type="button"
          className="start-menu__item"
          role="menuitem"
          onClick={() => {
            onClose();
            onOpenAbout();
          }}
        >
          <PixelIcon name="info" size={16} />
          <span>About HABITAT.EXE</span>
        </button>

        {userEmail && onSignOut && (
          <>
            <div className="start-menu__divider" />
            <div
              style={{
                padding: '2px 10px',
                fontSize: 11,
                color: 'var(--text-muted)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {userEmail}
            </div>
            <button
              type="button"
              className="start-menu__item"
              role="menuitem"
              onClick={() => {
                onClose();
                onSignOut();
              }}
            >
              <PixelIcon name="door" size={16} />
              <span>Log Off...</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
