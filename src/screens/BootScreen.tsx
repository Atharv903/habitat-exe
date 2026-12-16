import React, { useEffect, useState } from 'react';
import { SegmentedProgress } from '../components/retro/SegmentedProgress';
import { RetroButton } from '../components/retro/RetroButton';
import { soundEngine } from '../lib/audio/SoundEngine';

interface BootScreenProps {
  soundEnabled: boolean;
  onFinish: () => void;
}

const BOOT_LINES = [
  'HABITAT BIOS v2.000 (Build 0400)',
  'Checking 640K conventional hallway memory... OK',
  'Mounting IndexedDB offline volume... OK',
  'Loading audio drivers... OK',
  'Fluorescent ballast calibration... 60Hz steady',
  'Starting HABITAT.EXE...',
];

export const BootScreen: React.FC<BootScreenProps> = ({
  soundEnabled,
  onFinish,
}) => {
  const [progress, setProgress] = useState(10);

  useEffect(() => {
    void soundEngine.warmUp();

    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          window.clearInterval(interval);
          return 100;
        }
        return Math.min(100, prev + 22);
      });
    }, 280);

    const handleGestureUnlock = () => {
      void soundEngine.unlock().then(() => {
        if (soundEnabled) {
          soundEngine.play(
            soundEngine.getTheme() === 'amber' || soundEngine.getTheme() === 'olive'
              ? 'amber_poweron'
              : 'boot'
          );
        }
      });
    };

    const doneTimer = window.setTimeout(onFinish, 1050);
    const onKey = (e: KeyboardEvent) => {
      handleGestureUnlock();
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        onFinish();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', handleGestureUnlock, { once: true });

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', handleGestureUnlock);
    };
  }, [onFinish, soundEnabled]);

  return (
    <div className="boot-screen" role="dialog" aria-label="Starting HABITAT.EXE">
      <div>
        <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
          HABITAT.EXE
        </div>
        {BOOT_LINES.map((line, i) => (
          <div key={i} style={{ fontSize: 13, marginBottom: 4 }}>
            &gt; {line}
          </div>
        ))}
      </div>

      <div style={{ maxWidth: 420, width: '100%' }}>
        <div style={{ fontSize: 12, marginBottom: 6 }}>
          Loading workspace... {progress}%
        </div>
        <SegmentedProgress value={progress} label="Boot progress" />
        <div style={{ marginTop: 12 }}>
          <RetroButton compact onClick={onFinish}>
            Press any key or tap to start
          </RetroButton>
        </div>
      </div>
    </div>
  );
};
