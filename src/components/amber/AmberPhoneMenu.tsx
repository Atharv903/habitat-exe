import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../../store/useHabitatStore';
import { PixelIcon } from '../icons/PixelIcon';
import { Window } from '../retro/Window';
import { RetroButton } from '../retro/RetroButton';
import type { PixelIconName } from '../../types/habitat';

const GRID_ITEMS: {
  label: string;
  path: string;
  icon: PixelIconName | 'calendar' | 'chart' | 'settings';
}[] = [
  { label: 'Today', path: '/', icon: 'sun' },
  { label: 'Habits', path: '/habits', icon: 'book' },
  { label: 'New', path: '/habits/new', icon: 'star' },
  { label: 'Calendar', path: '/calendar', icon: 'calendar' },
  { label: 'Insights', path: '/insights', icon: 'chart' },
  { label: 'Messages', path: '/messages', icon: 'door' },
  { label: 'Weekly', path: '/weekly-review', icon: 'floppy' },
  { label: 'Badges', path: '/achievements', icon: 'trophy' },
  { label: 'Profile', path: '/profile', icon: 'key' },
  { label: 'Settings', path: '/settings', icon: 'settings' },
];

export const AmberPhoneMenu: React.FC = () => {
  const navigate = useNavigate();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [listView, setListView] = useState(false);

  const selected = GRID_ITEMS[selectedIdx];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window
        title="Menu"
        icon="computer"
        headerRight={
          <RetroButton compact onClick={() => setListView((v) => !v)}>
            {listView ? '3×3' : 'List'}
          </RetroButton>
        }
      >
        {!listView ? (
          <>
            <div className="amber-grid-menu" role="grid" aria-label="Main menu grid">
              {GRID_ITEMS.map((item, idx) => {
                const isSel = idx === selectedIdx;
                return (
                  <button
                    key={item.path}
                    type="button"
                    className={`amber-grid-item ${
                      isSel ? 'amber-grid-item--selected amber-inverted' : ''
                    }`}
                    aria-selected={isSel}
                    onClick={() => {
                      setSelectedIdx(idx);
                      navigate(item.path);
                    }}
                  >
                    <PixelIcon name={item.icon} size={24} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div
              style={{
                textAlign: 'center',
                marginTop: 10,
                fontWeight: 700,
                fontSize: 15,
              }}
            >
              {selected.label}
            </div>
          </>
        ) : (
          <div className="amber-submenu-wrap">
            {GRID_ITEMS.map((item, idx) => {
              const isSel = idx === selectedIdx;
              return (
                <button
                  key={item.path}
                  type="button"
                  className={`amber-submenu-item ${
                    isSel ? 'amber-submenu-item--active' : ''
                  }`}
                  onClick={() => {
                    setSelectedIdx(idx);
                    navigate(item.path);
                  }}
                >
                  <span>
                    {idx + 1}. {item.label}
                  </span>
                  <span>&gt;</span>
                </button>
              );
            })}
            <button
              type="button"
              className="amber-submenu-item"
              onClick={() => navigate('/sound-lab')}
            >
              <span>0. Sound Lab</span>
              <span>&gt;</span>
            </button>
            <div className="amber-submenu-rail" aria-hidden="true">
              <div
                className="amber-submenu-thumb"
                style={{
                  transform: `translateY(${Math.round((selectedIdx / GRID_ITEMS.length) * 240)}%)`,
                }}
              />
            </div>
          </div>
        )}
      </Window>
    </div>
  );
};

/**
 * SMS-style deadpan inbox for reminders, achievements, and weekly review notices.
 */
export const AmberMessagesScreen: React.FC = () => {
  const { inboxMessages, markInboxMessageRead, markAllInboxRead } =
    useHabitatStore();

  return (
    <Window
      title="Messages"
      icon="door"
      headerRight={
        <RetroButton compact onClick={markAllInboxRead}>
          Read All
        </RetroButton>
      }
    >
      {inboxMessages.length === 0 ? (
        <p style={{ margin: 0 }}>no new messages.</p>
      ) : (
        <div className="amber-submenu-wrap">
          {inboxMessages.map((msg) => (
            <button
              key={msg.id}
              type="button"
              onClick={() => markInboxMessageRead(msg.id)}
              className={`amber-submenu-item ${
                !msg.read ? 'amber-submenu-item--active' : ''
              }`}
              style={{
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 4,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  width: '100%',
                  fontSize: 12,
                }}
              >
                <span>
                  {msg.sender}: {msg.subject}
                </span>
                <span>{msg.read ? 'READ' : 'NEW'}</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 400 }}>{msg.body}</div>
            </button>
          ))}
        </div>
      )}
    </Window>
  );
};
