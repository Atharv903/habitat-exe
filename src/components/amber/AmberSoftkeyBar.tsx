import React from 'react';

interface AmberSoftkeyBarProps {
  leftLabel: string;
  centerLabel: string;
  rightLabel: string;
  onLeft: () => void;
  onRight: () => void;
}

/**
 * Contextual feature-phone softkey bar (>= 52px tall tap zones).
 */
export const AmberSoftkeyBar: React.FC<AmberSoftkeyBarProps> = ({
  leftLabel,
  centerLabel,
  rightLabel,
  onLeft,
  onRight,
}) => {
  return (
    <nav className="amber-softkey-bar" aria-label="Softkey navigation">
      <button
        type="button"
        className="amber-softkey-btn"
        data-sound="amber_beep"
        onClick={onLeft}
      >
        {leftLabel}
      </button>
      <div className="amber-softkey-center" aria-live="polite">
        {centerLabel}
      </div>
      <button
        type="button"
        className="amber-softkey-btn"
        data-sound="amber_beep"
        onClick={onRight}
      >
        {rightLabel}
      </button>
    </nav>
  );
};
