import React from 'react';

type EmptySceneVariant = 'corridor' | 'door' | 'exit' | 'lightpool';

interface EmptySceneProps {
  variant?: EmptySceneVariant;
  caption?: string;
}

/**
 * Hand-crafted retro pixel/vector liminal empty-state scenes.
 */
export const EmptyScene: React.FC<EmptySceneProps> = ({
  variant = 'corridor',
  caption,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <svg
        width="160"
        height="96"
        viewBox="0 0 80 48"
        className="pixelated"
        shapeRendering="crispEdges"
        aria-hidden="true"
        style={{
          border: '2px solid var(--border-dark)',
          boxShadow: 'var(--bevel-inset)',
          background: '#1c2426',
        }}
      >
        {variant === 'corridor' && (
          <>
            <rect width="80" height="22" fill="#465359" />
            <rect y="22" width="80" height="26" fill="#2e3b42" />
            <polygon points="0,0 30,16 30,32 0,48" fill="#5e6d73" />
            <polygon points="80,0 50,16 50,32 80,48" fill="#536167" />
            <rect x="30" y="16" width="20" height="16" fill="#182022" />
            <rect x="35" y="18" width="10" height="14" fill="#8fa382" opacity="0.35" />
            <rect x="36" y="4" width="8" height="2" fill="#eef6cf" />
            <rect x="26" y="10" width="28" height="2" fill="#d8e0b8" opacity="0.6" />
          </>
        )}
        {variant === 'door' && (
          <>
            <rect width="80" height="34" fill="#6d7668" />
            <rect y="34" width="80" height="14" fill="#3a454d" />
            <rect x="31" y="10" width="18" height="24" fill="#2a1e17" />
            <rect x="33" y="12" width="14" height="22" fill="#5c402c" />
            <rect x="44" y="23" width="2" height="2" fill="#ffd43b" />
            <rect x="28" y="34" width="24" height="14" fill="#d8e0b8" opacity="0.25" />
          </>
        )}
        {variant === 'exit' && (
          <>
            <rect width="80" height="48" fill="#171e1a" />
            <rect x="28" y="8" width="24" height="10" fill="#0d120f" />
            <rect x="29" y="9" width="22" height="8" fill="#c92a2a" />
            <rect x="32" y="11" width="16" height="4" fill="#ffe3e3" />
            <rect x="20" y="26" width="40" height="22" fill="#3a1919" opacity="0.4" />
          </>
        )}
        {variant === 'lightpool' && (
          <>
            <rect width="80" height="48" fill="#1b2226" />
            <rect x="34" y="2" width="12" height="3" fill="#eef6cf" />
            <polygon points="34,5 46,5 62,48 18,48" fill="#d8e0b8" opacity="0.2" />
            <rect x="22" y="38" width="36" height="10" fill="#707e64" opacity="0.45" />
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
