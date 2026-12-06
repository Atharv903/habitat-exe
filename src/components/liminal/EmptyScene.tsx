import React from 'react';
import { getTimeMood } from '../../lib/ambientCopy';
import type { ThemeVariant } from '../../types/habitat';

export type EmptySceneVariant =
  | 'corridor'
  | 'door'
  | 'exit'
  | 'lightpool'
  | 'waitingroom'
  | 'parking'
  | 'stairwell'
  | 'escalator'
  | 'classroom'
  | 'poolroom';

const ALL_SCENES: EmptySceneVariant[] = [
  'corridor',
  'door',
  'exit',
  'lightpool',
  'waitingroom',
  'parking',
  'stairwell',
  'escalator',
  'classroom',
  'poolroom',
];

export function pickLiminalScene(
  date: Date = new Date(),
  seed = 0
): EmptySceneVariant {
  const mood = getTimeMood(date);
  const byMood: Record<string, EmptySceneVariant[]> = {
    dawn: ['corridor', 'stairwell', 'classroom', 'lightpool'],
    noon: ['waitingroom', 'escalator', 'classroom', 'corridor'],
    dusk: ['parking', 'escalator', 'exit', 'door'],
    night: ['parking', 'poolroom', 'exit', 'stairwell'],
    empty: ['corridor', 'poolroom', 'lightpool', 'door'],
  };
  const pool = byMood[mood] ?? ALL_SCENES;
  return pool[Math.abs(date.getMinutes() + seed) % pool.length];
}

function getVisitCount(): number {
  if (typeof localStorage === 'undefined') return 0;
  try {
    const raw = Number(localStorage.getItem('habitat_scene_visits') ?? '0') + 1;
    localStorage.setItem('habitat_scene_visits', String(raw));
    return raw;
  } catch {
    return 0;
  }
}

interface EmptySceneProps {
  variant?: EmptySceneVariant;
  theme?: ThemeVariant;
  caption?: string;
}

/**
 * 10-scene inline SVG liminal illustration library. Re-skins dynamically to the
 * active theme palette (strictly monochrome ink + amber in Amber LCD).
 */
export const EmptyScene: React.FC<EmptySceneProps> = ({
  variant,
  theme = 'teal',
  caption,
}) => {
  const scene = variant ?? pickLiminalScene();
  const visits = React.useMemo(() => getVisitCount(), []);
  // Rare easter egg after repeated visits: a hidden door appears in scenes without one
  const showEasterEggDoor =
    visits >= 5 &&
    visits % 7 === 0 &&
    (scene === 'waitingroom' || scene === 'parking' || scene === 'poolroom');

  const p =
    theme === 'amber'
      ? {
          bg: '#FFA81A',
          wallA: '#E88A00',
          wallB: '#C77200',
          floor: '#8A4E00',
          ink: '#1A0F00',
          light: '#FFB92E',
          accent: '#1A0F00',
        }
      : theme === 'terminal'
        ? {
            bg: '#081008',
            wallA: '#0E1E0E',
            wallB: '#122914',
            floor: '#060D06',
            ink: '#33FF66',
            light: '#8BFFA8',
            accent: '#33FF66',
          }
        : {
            bg: '#1c2426',
            wallA: '#465359',
            wallB: '#5e6d73',
            floor: '#2e3b42',
            ink: '#111618',
            light: '#eef6cf',
            accent: '#c92a2a',
          };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <svg
        width="176"
        height="104"
        viewBox="0 0 80 48"
        className="pixelated"
        shapeRendering="crispEdges"
        aria-hidden="true"
        style={{
          border: `2px solid ${theme === 'amber' ? '#1A0F00' : 'var(--border-dark)'}`,
          boxShadow: theme === 'amber' ? 'none' : 'var(--bevel-inset)',
          background: p.bg,
        }}
      >
        {scene === 'corridor' && (
          <>
            <rect width="80" height="22" fill={p.wallA} />
            <rect y="22" width="80" height="26" fill={p.floor} />
            <polygon points="0,0 30,16 30,32 0,48" fill={p.wallB} />
            <polygon points="80,0 50,16 50,32 80,48" fill={p.wallB} />
            <rect x="30" y="16" width="20" height="16" fill={p.ink} />
            <rect x="36" y="4" width="8" height="2" fill={p.light} />
            <rect x="26" y="10" width="28" height="2" fill={p.light} opacity="0.55" />
          </>
        )}
        {scene === 'door' && (
          <>
            <rect width="80" height="34" fill={p.wallB} />
            <rect y="34" width="80" height="14" fill={p.floor} />
            <rect x="31" y="10" width="18" height="24" fill={p.ink} />
            <rect x="33" y="12" width="14" height="22" fill={p.wallA} />
            <rect x="44" y="23" width="2" height="2" fill={p.light} />
          </>
        )}
        {scene === 'exit' && (
          <>
            <rect width="80" height="48" fill={p.bg} />
            <rect x="28" y="8" width="24" height="10" fill={p.ink} />
            <rect x="29" y="9" width="22" height="8" fill={p.accent} />
            <rect x="32" y="11" width="16" height="4" fill={p.light} />
            <rect x="22" y="26" width="36" height="22" fill={p.wallA} opacity="0.45" />
          </>
        )}
        {scene === 'lightpool' && (
          <>
            <rect width="80" height="48" fill={p.bg} />
            <rect x="34" y="2" width="12" height="3" fill={p.light} />
            <polygon points="34,5 46,5 62,48 18,48" fill={p.light} opacity="0.24" />
            <rect x="22" y="38" width="36" height="10" fill={p.wallB} opacity="0.5" />
          </>
        )}
        {scene === 'waitingroom' && (
          <>
            <rect width="80" height="32" fill={p.wallB} />
            <rect y="32" width="80" height="16" fill={p.floor} />
            <rect x="10" y="24" width="14" height="10" fill={p.ink} />
            <rect x="28" y="24" width="14" height="10" fill={p.ink} />
            <rect x="46" y="24" width="14" height="10" fill={p.ink} />
            <rect x="12" y="20" width="10" height="4" fill={p.wallA} />
            <rect x="30" y="20" width="10" height="4" fill={p.wallA} />
            <rect x="48" y="20" width="10" height="4" fill={p.wallA} />
            <rect x="32" y="4" width="16" height="3" fill={p.light} />
          </>
        )}
        {scene === 'parking' && (
          <>
            <rect width="80" height="30" fill={p.wallA} />
            <rect y="30" width="80" height="18" fill={p.floor} />
            <rect x="14" y="10" width="6" height="22" fill={p.wallB} />
            <rect x="58" y="10" width="6" height="22" fill={p.wallB} />
            <rect x="15" y="15" width="4" height="4" fill={p.light} />
            <rect x="28" y="40" width="24" height="2" fill={p.light} opacity="0.6" />
          </>
        )}
        {scene === 'stairwell' && (
          <>
            <rect width="80" height="48" fill={p.wallA} />
            <rect x="8" y="38" width="16" height="10" fill={p.floor} />
            <rect x="24" y="31" width="16" height="17" fill={p.floor} />
            <rect x="40" y="24" width="16" height="24" fill={p.floor} />
            <rect x="56" y="17" width="24" height="31" fill={p.floor} />
            <line x1="8" y1="30" x2="66" y2="10" stroke={p.ink} strokeWidth="2" />
            <rect x="30" y="4" width="10" height="2" fill={p.light} />
          </>
        )}
        {scene === 'escalator' && (
          <>
            <rect width="80" height="48" fill={p.wallB} />
            <polygon points="8,44 68,14 76,14 76,48 8,48" fill={p.ink} />
            <line x1="8" y1="36" x2="68" y2="6" stroke={p.light} strokeWidth="2" />
            <rect x="14" y="6" width="14" height="3" fill={p.light} />
          </>
        )}
        {scene === 'classroom' && (
          <>
            <rect width="80" height="32" fill={p.wallB} />
            <rect y="32" width="80" height="16" fill={p.floor} />
            <rect x="22" y="8" width="36" height="16" fill={p.ink} />
            <rect x="14" y="30" width="12" height="8" fill={p.wallA} />
            <rect x="34" y="30" width="12" height="8" fill={p.wallA} />
            <rect x="54" y="30" width="12" height="8" fill={p.wallA} />
          </>
        )}
        {scene === 'poolroom' && (
          <>
            <rect width="80" height="28" fill={p.wallB} />
            <rect y="28" width="80" height="20" fill={p.floor} />
            <rect x="12" y="32" width="56" height="12" fill={p.wallA} />
            <rect x="16" y="35" width="48" height="2" fill={p.light} opacity="0.45" />
            <rect x="32" y="6" width="16" height="3" fill={p.light} />
          </>
        )}
        {showEasterEggDoor && (
          <>
            <rect x="64" y="14" width="10" height="18" fill={p.ink} />
            <rect x="65" y="15" width="8" height="16" fill={p.wallA} />
            <rect x="71" y="23" width="1" height="2" fill={p.light} />
          </>
        )}
      </svg>
      {caption && (
        <span className="mono-stat" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {caption}
        </span>
      )}
    </div>
  );
};
