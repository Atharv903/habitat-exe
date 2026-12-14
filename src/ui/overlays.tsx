import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './controls';

export interface WindowProps {
  title: string;
  headerRight?: React.ReactNode;
  onClose?: () => void;
  children: React.ReactNode;
  className?: string;
}

export const Window: React.FC<WindowProps> = ({
  title,
  headerRight,
  onClose,
  children,
  className = '',
}) => (
  <section className={`ui-window ${className}`} aria-label={title}>
    <header className="ui-window__titlebar">
      <div className="ui-window__title">{title}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
        {headerRight}
        <span className="ui-window__controls" style={{ display: 'inline-flex', gap: 2 }}>
          <Button
            compact
            variant="secondary"
            tabIndex={-1}
            aria-hidden="true"
            style={{ minHeight: 22, padding: '0 6px' }}
          >
            _
          </Button>
          {onClose ? (
            <Button
              compact
              variant="secondary"
              aria-label="Close"
              onClick={onClose}
              style={{ minHeight: 22, padding: '0 6px' }}
            >
              x
            </Button>
          ) : (
            <Button
              compact
              variant="secondary"
              tabIndex={-1}
              aria-hidden="true"
              style={{ minHeight: 22, padding: '0 6px' }}
            >
              x
            </Button>
          )}
        </span>
      </div>
    </header>
    <div className="ui-window__body">{children}</div>
  </section>
);

export interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Dialog: React.FC<DialogProps> = ({
  open,
  title,
  onClose,
  children,
  footer,
}) => {
  if (!open) return null;
  const content = (
    <div className="ui-backdrop ui-backdrop--center" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="ui-sheet" onClick={(e) => e.stopPropagation()}>
        <Window title={title} onClose={onClose}>
          {children}
          {footer && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
              {footer}
            </div>
          )}
        </Window>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  title,
  onClose,
  children,
}) => {
  if (!open) return null;
  const content = (
    <div className="ui-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="ui-sheet" onClick={(e) => e.stopPropagation()}>
        <Window title={title} onClose={onClose}>
          {children}
        </Window>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export interface PopoverProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Popover: React.FC<PopoverProps> = ({
  open,
  children,
  className = '',
}) => {
  if (!open) return null;
  return (
    <div className={`ui-popover ${className}`} role="dialog">
      {children}
    </div>
  );
};

export interface ContextMenuItem {
  id: string;
  label: string;
  danger?: boolean;
  dividerBefore?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export const ContextMenu: React.FC<{ items: ContextMenuItem[] }> = ({ items }) => (
  <div className="ui-ctx" role="menu">
    {items.map((item) => (
      <React.Fragment key={item.id}>
        {item.dividerBefore && <div className="ui-ctx__divider" role="separator" />}
        <button
          type="button"
          role="menuitem"
          disabled={item.disabled}
          className={`ui-ctx__item ${item.danger ? 'ui-ctx__item--danger' : ''}`}
          onClick={item.onSelect}
        >
          {item.label}
        </button>
      </React.Fragment>
    ))}
  </div>
);

export const Tooltip: React.FC<{ text: string; children: React.ReactNode }> = ({
  text,
  children,
}) => {
  const [show, setShow] = useState(false);
  return (
    <span
      className="ui-tooltip-wrap"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
    >
      {children}
      {show && (
        <span className="ui-tooltip" role="tooltip">
          {text}
        </span>
      )}
    </span>
  );
};

export interface BalloonToastProps {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}

export const BalloonToast: React.FC<BalloonToastProps> = ({
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
}) => (
  <div className="ui-toast" role="status" aria-live="polite">
    <div>
      <div className="ui-toast__title">{title}</div>
      <div>{message}</div>
    </div>
    <div className="ui-toast__actions">
      {actionLabel && onAction && (
        <Button compact variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
      {onDismiss && (
        <Button compact variant="ghost" aria-label="Dismiss toast" onClick={onDismiss}>
          x
        </Button>
      )}
    </div>
  </div>
);
