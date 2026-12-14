import React, { useMemo, useState } from 'react';
import type { Habit } from '../../types/habitat';
import { Badge, Button, SearchField } from '../../ui';

interface StartMenuV2Props {
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onOpenRun: () => void;
  onQuickComplete: (habit: Habit) => void;
  onSignOut: () => void;
  pinnedHabits: Habit[];
  binCount: number;
  userEmail?: string | null;
}

const PROGRAMS = [
  { path: '/', label: 'Today' },
  { path: '/profile', label: 'Profile (USER.PRO)' },
  { path: '/habits', label: 'Habits Library' },
  { path: '/habits/new', label: 'New Habit Wizard' },
  { path: '/calendar', label: 'Calendar' },
  { path: '/insights', label: 'Insights & Task Manager' },
  { path: '/weekly-review', label: 'Weekly Review' },
  { path: '/achievements', label: 'Achievements' },
  { path: '/notepad', label: 'Notepad (Daily Notes)' },
  { path: '/recycle-bin', label: 'Recycle Bin' },
  { path: '/settings', label: 'Control Panel (Settings)' },
  { path: '/sound-lab', label: 'Sound Lab' },
  { path: '/ui-kit', label: 'UI Kit' },
];

export const StartMenuV2: React.FC<StartMenuV2Props> = ({
  open,
  onClose,
  onNavigate,
  onOpenRun,
  onQuickComplete,
  onSignOut,
  pinnedHabits,
  binCount,
  userEmail,
}) => {
  const [query, setQuery] = useState('');

  const filteredPrograms = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PROGRAMS;
    return PROGRAMS.filter((p) => p.label.toLowerCase().includes(q));
  }, [query]);

  if (!open) return null;

  const go = (path: string) => {
    onNavigate(path);
    onClose();
  };

  return (
    <aside className="shell-start-v2" role="menu" aria-label="Start Menu Hub">
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder="Search programs & habits..."
        ariaLabel="Search start menu"
      />

      {pinnedHabits.length > 0 && !query.trim() && (
        <div>
          <div className="shell-start-v2__section">Pinned Habits</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }}>
            {pinnedHabits.slice(0, 4).map((h) => (
              <div
                key={h.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--sp-2)',
                  padding: '2px var(--sp-1)',
                }}
              >
                <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)' }}>
                  {h.name}
                </span>
                <Button
                  compact
                  variant="primary"
                  onClick={() => {
                    onQuickComplete(h);
                    onClose();
                  }}
                >
                  Done
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="shell-start-v2__section">All Programs</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }}>
          {filteredPrograms.map((p) => (
            <button
              key={p.path}
              type="button"
              role="menuitem"
              className="shell-palette__item"
              onClick={() => go(p.path)}
            >
              <span>{p.label}</span>
              {p.path === '/recycle-bin' && binCount > 0 && (
                <Badge tone="accent">{binCount}</Badge>
              )}
            </button>
          ))}
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--border-shadow)', paddingTop: 'var(--sp-2)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
        <Button
          onClick={() => {
            onClose();
            onOpenRun();
          }}
        >
          Run... (Ctrl+K)
        </Button>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--sp-2)' }}>
          <button
            type="button"
            onClick={() => go('/profile')}
            title="Open Resident Profile"
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--fs-xs)',
              color: 'var(--text-primary)',
              textDecoration: 'underline',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              textAlign: 'left',
            }}
          >
            {userEmail ?? 'Local Profile'}
          </button>
          <Button
            compact
            variant="danger"
            onClick={() => {
              onClose();
              onSignOut();
            }}
          >
            Sign out
          </Button>
        </div>
      </div>
    </aside>
  );
};
