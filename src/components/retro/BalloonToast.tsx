import React from 'react';
import type { BalloonToastItem } from '../../types/habitat';

interface BalloonToastStackProps {
  toasts: BalloonToastItem[];
  onDismiss: (id: string) => void;
}

export const BalloonToastStack: React.FC<BalloonToastStackProps> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div className="balloon-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className="balloon-toast" role="status">
          <div className="balloon-toast__header">
            <span>{toast.title}</span>
            <button
              type="button"
              className="balloon-toast__close"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
            >
              ×
            </button>
          </div>
          <div style={{ fontSize: '13px' }}>{toast.message}</div>
        </div>
      ))}
    </div>
  );
};
