import React, { useEffect, useRef, useState } from 'react';

interface ScreensaverProps {
  enabled: boolean;
  idleMs?: number;
}

/**
 * Optional desktop-only slow pixel hallway/light-pool screensaver (off by default).
 * Wakes immediately on any pointer, keyboard, or touch event.
 */
export const Screensaver: React.FC<ScreensaverProps> = ({
  enabled,
  idleMs = 180000,
}) => {
  const [active, setActive] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!enabled || window.innerWidth < 768) {
      setActive(false);
      return;
    }
    let timer = window.setTimeout(() => setActive(true), idleMs);
    const wake = () => {
      setActive(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setActive(true), idleMs);
    };
    window.addEventListener('mousemove', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('keydown', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [enabled, idleMs]);

  useEffect(() => {
    if (!active || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let t = 0;
    const draw = () => {
      t += 0.008;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#050805';
      ctx.fillRect(0, 0, w, h);
      const px = w * (0.5 + Math.sin(t) * 0.25);
      const py = h * (0.45 + Math.cos(t * 0.7) * 0.12);
      const grad = ctx.createRadialGradient(px, py, 8, px, py, w * 0.35);
      grad.addColorStop(0, 'rgba(216, 224, 184, 0.28)');
      grad.addColorStop(1, 'rgba(5, 8, 5, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={180}
      aria-label="Idle screensaver — press any key to wake"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: 'var(--z-screensaver)' as unknown as number,
        imageRendering: 'pixelated',
        cursor: 'none',
      }}
      onClick={() => setActive(false)}
    />
  );
};
