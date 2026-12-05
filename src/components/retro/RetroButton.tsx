import React from 'react';

interface RetroButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'danger';
  compact?: boolean;
}

export const RetroButton: React.FC<RetroButtonProps> = ({
  variant = 'default',
  compact = false,
  className = '',
  onClick,
  children,
  ...props
}) => {
  const classes = [
    'retro-btn',
    variant === 'primary' ? 'retro-btn--primary' : '',
    variant === 'danger' ? 'retro-btn--danger' : '',
    compact ? 'retro-btn--compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={classes}
      onClick={onClick}
      {...props}
    >
      {children}
    </button>
  );
};
