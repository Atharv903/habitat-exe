import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Window } from './Window';
import { RetroButton } from './RetroButton';
import { PixelIcon } from '../icons/PixelIcon';
import { soundEngine } from '../../lib/audio/SoundEngine';
import { useHabitatStore } from '../../store/useHabitatStore';

interface DialogProps {
  open: boolean;
  title: string;
  icon?: 'info' | 'warning' | 'computer' | 'trophy' | 'key';
  onClose: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
  dangerConfirm?: boolean;
  confirmDisabled?: boolean;
  children: React.ReactNode;
}

/**
 * Classic retro modal dialog (bottom-sheet aligned on mobile, centered on desktop).
 */
export const Dialog: React.FC<DialogProps> = ({
  open,
  title,
  icon = 'info',
  onClose,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  dangerConfirm = false,
  confirmDisabled = false,
  children,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    useHabitatStore.getState().adjustOpenDialogs(1);
    soundEngine.play('dialog_open');
    const prevFocus = document.activeElement as HTMLElement | null;

    const getFocusable = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      );

    // Move focus inside dialog on open
    window.setTimeout(() => {
      const focusables = getFocusable();
      focusables[0]?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const focusables = getFocusable();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      useHabitatStore.getState().adjustOpenDialogs(-1);
      prevFocus?.focus();
    };
  }, [open]);

  if (!open) return null;

  const dialogContent = (
    <div
      className="retro-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} className="retro-modal-dialog">
        <Window title={title} icon={icon} onClose={onClose}>
          <div className="retro-dialog-row">
            <PixelIcon name={icon} size={32} />
            <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
          </div>
          {(onConfirm || cancelLabel) && (
            <div className="retro-dialog-actions">
              {cancelLabel && (
                <RetroButton data-sound="dialog_cancel" onClick={onClose}>
                  {cancelLabel}
                </RetroButton>
              )}
              {onConfirm && confirmLabel && (
                <RetroButton
                  variant={dangerConfirm ? 'danger' : 'primary'}
                  data-sound={dangerConfirm ? 'dialog_destructive' : 'dialog_confirm'}
                  onClick={onConfirm}
                  disabled={confirmDisabled}
                >
                  {confirmLabel}
                </RetroButton>
              )}
            </div>
          )}
        </Window>
      </div>
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? document.querySelector('.optics-surface') ?? document.body
      : null;

  return portalTarget ? createPortal(dialogContent, portalTarget) : dialogContent;
};
