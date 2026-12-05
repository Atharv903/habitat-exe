import React from 'react';

interface LiminalBackdropProps {
  crtEnabled: boolean;
  reduceMotion: boolean;
}

const DUST_MOTES = [
  { left: '14%', top: '24%', delay: '0s' },
  { left: '38%', top: '68%', delay: '4s' },
  { left: '62%', top: '36%', delay: '8s' },
  { left: '78%', top: '74%', delay: '12s' },
  { left: '88%', top: '20%', delay: '15s' },
];

export const LiminalBackdrop: React.FC<LiminalBackdropProps> = ({
  crtEnabled,
  reduceMotion,
}) => {
  return (
    <>
      <div className="liminal-layer liminal-flicker" aria-hidden="true">
        <div className="liminal-grid" />
        <div className="liminal-tint" />
        <div className="liminal-vignette" />
        {!reduceMotion &&
          DUST_MOTES.map((mote, idx) => (
            <span
              key={idx}
              className="liminal-dust"
              style={{
                left: mote.left,
                top: mote.top,
                animationDelay: mote.delay,
              }}
            />
          ))}
      </div>
      {crtEnabled && <div className="crt-overlay" aria-hidden="true" />}
    </>
  );
};
