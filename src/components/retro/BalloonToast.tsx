import React from 'react';
import { Button } from '../../ui';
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

  // Stack limit of 3 most recent notifications
  const visible = toasts.slice(-3);

  return (
    <div className="balloon-stack" aria-live="polite" aria-atomic="false">
      {visible.map((toast) => (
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
          <div style={{ fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span>{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <Button
                compact
                variant="primary"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
              >
                {toast.actionLabel}
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
