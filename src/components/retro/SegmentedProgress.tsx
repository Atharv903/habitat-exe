import React from 'react';

interface SegmentedProgressProps {
  value: number; // 0 - 100
  segments?: number;
  label?: string;
}

/**
 * Classic Windows installer segmented blue-block progress bar.
 */
export const SegmentedProgress: React.FC<SegmentedProgressProps> = ({
  value,
  segments = 16,
  label = 'Progress',
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const filled = Math.round((clamped / 100) * segments);

  return (
    <div
      className="retro-progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: segments }).map((_, idx) => (
        <span
          key={idx}
          className={`retro-progress__block ${
            idx >= filled ? 'retro-progress__block--empty' : ''
          }`}
        />
      ))}
    </div>
  );
};
