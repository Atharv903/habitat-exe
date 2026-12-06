import React from 'react';

interface LiminalBackdropProps {
  crtEnabled: boolean;
  reduceMotion: boolean;
}

const DUST_MOTES = [
  { left: '6%', top: '30%', delay: '0s', duration: '11s' },
  { left: '11%', top: '64%', delay: '-3s', duration: '13s' },
  { left: '16%', top: '82%', delay: '-6s', duration: '10s' },
  { left: '22%', top: '42%', delay: '-2s', duration: '14s' },
  { left: '78%', top: '52%', delay: '-5s', duration: '12s' },
  { left: '84%', top: '76%', delay: '-1s', duration: '11s' },
  { left: '89%', top: '34%', delay: '-7s', duration: '13s' },
  { left: '94%', top: '62%', delay: '-4s', duration: '10s' },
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
                animationDuration: mote.duration,
              }}
            />
          ))}
      </div>
      {crtEnabled && <div className="crt-overlay" aria-hidden="true" />}
    </>
  );
};
