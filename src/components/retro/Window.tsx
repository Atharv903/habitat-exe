import React from 'react';
import { PixelIcon } from '../icons/PixelIcon';

interface WindowProps {
  title: string;
  icon?: React.ComponentProps<typeof PixelIcon>['name'];
  inactive?: boolean;
  onClose?: () => void;
  onMinimize?: () => void;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Classic Win98/XP desktop window with beveled 3D frame and gradient title bar.
 */
export const Window: React.FC<WindowProps> = ({
  title,
  icon = 'computer',
  inactive = false,
  onClose,
  onMinimize,
  headerRight,
  children,
  className = '',
}) => {
  return (
    <section
      className={`retro-window ${className}`}
      aria-label={title}
    >
      <header
        className={`retro-titlebar ${inactive ? 'retro-titlebar--inactive' : ''}`}
      >
        <div className="retro-titlebar__left">
          <PixelIcon name={icon} size={16} />
          <span className="retro-titlebar__title">{title}</span>
        </div>
        <div className="retro-titlebar__controls">
          {headerRight}
          <button
            type="button"
            className="retro-title-btn"
            aria-label={onMinimize ? 'Minimize window' : 'Minimize (decorative)'}
            onClick={onMinimize}
            tabIndex={onMinimize ? 0 : -1}
          >
            _
          </button>
          <button
            type="button"
            className="retro-title-btn"
            aria-label="Maximize (decorative)"
            tabIndex={-1}
          >
            □
          </button>
          <button
            type="button"
            className="retro-title-btn"
            aria-label={onClose ? 'Close window' : 'Close (decorative)'}
            onClick={onClose}
            tabIndex={onClose ? 0 : -1}
          >
            ×
          </button>
        </div>
      </header>
      <div className="retro-window__body">{children}</div>
    </section>
  );
};
