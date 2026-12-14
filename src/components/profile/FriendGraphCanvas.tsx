import React from 'react';
import type { TwoHopSuggestion } from '../../types/habitat';

export interface FriendGraphNodeItem {
  uid: string;
  displayName: string;
  handle: string;
  friendStreakDays: number;
  bothCheckedInToday: boolean;
}

interface FriendGraphCanvasProps {
  selfName: string;
  friends: FriendGraphNodeItem[];
  suggestions: TwoHopSuggestion[];
  sendingUid?: string | null;
  onAddSuggestion: (uid: string) => void;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export const FriendGraphCanvas: React.FC<FriendGraphCanvasProps> = ({
  selfName,
  friends,
  suggestions,
  sendingUid,
  onAddSuggestion,
}) => {
  const cx = 210;
  const cy = 115;
  const visibleFriends = friends.slice(0, 8);
  const visibleSuggestions = suggestions.slice(0, 6);

  const friendPos = new Map<string, { x: number; y: number; angle: number }>();
  visibleFriends.forEach((f, idx) => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / Math.max(1, visibleFriends.length);
    const x = cx + Math.cos(angle) * 92;
    const y = cy + Math.sin(angle) * 56;
    friendPos.set(f.uid, { x, y, angle });
  });

  const suggestionLayout = visibleSuggestions.map((s, idx) => {
    const anchor = s.mutualFriendUids.find((u) => friendPos.has(u));
    const baseAngle = anchor
      ? (friendPos.get(anchor)?.angle ?? 0) + ((idx % 2 === 0 ? 1 : -1) * 0.32)
      : -Math.PI / 2 + (idx * Math.PI * 2) / Math.max(1, visibleSuggestions.length);
    const rawX = cx + Math.cos(baseAngle) * 168;
    const rawY = cy + Math.sin(baseAngle) * 88;
    return {
      suggestion: s,
      x: Math.max(30, Math.min(390, rawX)),
      y: Math.max(24, Math.min(206, rawY)),
    };
  });

  return (
    <div
      style={{
        background: 'var(--bg-well)',
        boxShadow: 'var(--elev-sunken)',
        padding: 'var(--sp-2)',
      }}
    >
      <svg
        viewBox="0 0 420 230"
        width="100%"
        role="img"
        aria-label="Verified friend relationship graph"
        style={{ display: 'block', maxHeight: 240 }}
      >
        {/* Subtle orbit rings */}
        <ellipse
          cx={cx}
          cy={cy}
          rx={92}
          ry={56}
          fill="none"
          stroke="var(--border-shadow)"
          strokeDasharray="2 4"
          strokeOpacity={0.45}
        />
        {visibleSuggestions.length > 0 && (
          <ellipse
            cx={cx}
            cy={cy}
            rx={168}
            ry={88}
            fill="none"
            stroke="var(--border-shadow)"
            strokeDasharray="2 6"
            strokeOpacity={0.3}
          />
        )}

        {/* Edges: You <-> Direct Friends */}
        {visibleFriends.map((f) => {
          const pos = friendPos.get(f.uid);
          if (!pos) return null;
          const mx = (cx + pos.x) / 2;
          const my = (cy + pos.y) / 2;
          return (
            <g key={`edge_${f.uid}`}>
              <line
                x1={cx}
                y1={cy}
                x2={pos.x}
                y2={pos.y}
                stroke={f.bothCheckedInToday ? 'var(--ui-success)' : 'var(--accent)'}
                strokeWidth={f.bothCheckedInToday ? 2.5 : 1.5}
              />
              {f.friendStreakDays > 0 && (
                <text
                  x={mx}
                  y={my - 3}
                  textAnchor="middle"
                  fontSize="8"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-primary)"
                >
                  {f.friendStreakDays}d
                </text>
              )}
            </g>
          );
        })}

        {/* Edges: Direct Friends <-> 2-Hop Suggestions */}
        {suggestionLayout.map(({ suggestion, x, y }) =>
          suggestion.mutualFriendUids.map((mUid) => {
            const mPos = friendPos.get(mUid);
            if (!mPos) return null;
            return (
              <line
                key={`hop_${mUid}_${suggestion.profile.uid}`}
                x1={mPos.x}
                y1={mPos.y}
                x2={x}
                y2={y}
                stroke="var(--border-shadow)"
                strokeWidth={1.2}
                strokeDasharray="4 3"
              />
            );
          })
        )}

        {/* 2-Hop Suggestion Nodes */}
        {suggestionLayout.map(({ suggestion, x, y }) => {
          const busy = sendingUid === suggestion.profile.uid;
          return (
            <g
              key={`sug_${suggestion.profile.uid}`}
              role="button"
              tabIndex={0}
              aria-label={`Add ${suggestion.profile.displayName} (${suggestion.mutualCount} mutual)`}
              style={{ cursor: busy ? 'wait' : 'pointer' }}
              onClick={() => {
                if (!busy) onAddSuggestion(suggestion.profile.uid);
              }}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !busy) {
                  e.preventDefault();
                  onAddSuggestion(suggestion.profile.uid);
                }
              }}
            >
              <title>
                {`${suggestion.profile.displayName} (${suggestion.profile.handle}) · ${suggestion.mutualCount} mutual · Click to add`}
              </title>
              <circle
                cx={x}
                cy={y}
                r={14}
                fill="var(--bg-window)"
                stroke="var(--border-shadow)"
                strokeDasharray="3 2"
                strokeWidth={1.5}
              />
              <text
                x={x}
                y={y + 3}
                textAnchor="middle"
                fontSize="8"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                +{initialsOf(suggestion.profile.displayName)}
              </text>
              <text
                x={x}
                y={y + 23}
                textAnchor="middle"
                fontSize="8"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
              >
                {suggestion.profile.displayName.slice(0, 10)}
              </text>
            </g>
          );
        })}

        {/* Direct Verified Friend Nodes */}
        {visibleFriends.map((f) => {
          const pos = friendPos.get(f.uid);
          if (!pos) return null;
          return (
            <g key={`node_${f.uid}`}>
              <title>{`${f.displayName} (${f.handle}) · ${f.friendStreakDays}d shared streak`}</title>
              <circle
                cx={pos.x}
                cy={pos.y}
                r={16}
                fill="var(--bg-window)"
                stroke={f.bothCheckedInToday ? 'var(--ui-success)' : 'var(--accent)'}
                strokeWidth={2}
              />
              <text
                x={pos.x}
                y={pos.y + 3}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                {initialsOf(f.displayName)}
              </text>
              <text
                x={pos.x}
                y={pos.y + 26}
                textAnchor="middle"
                fontSize="8"
                fontFamily="var(--font-mono)"
                fill="var(--text-primary)"
              >
                {f.displayName.slice(0, 11)}
              </text>
            </g>
          );
        })}

        {/* Center Node: You */}
        <g>
          <circle
            cx={cx}
            cy={cy}
            r={20}
            fill="var(--accent)"
            stroke="var(--text-primary)"
            strokeWidth={2}
          />
          <text
            x={cx}
            y={cy + 3}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fontFamily="var(--font-mono)"
            fill="var(--text-on-accent)"
          >
            YOU
          </text>
          <text
            x={cx}
            y={cy + 31}
            textAnchor="middle"
            fontSize="8"
            fontFamily="var(--font-mono)"
            fill="var(--text-muted)"
          >
            {selfName.slice(0, 12)}
          </text>
        </g>
      </svg>
    </div>
  );
};
