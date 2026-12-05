import React from 'react';
import { Window } from './Window';
import { SegmentedProgress } from './SegmentedProgress';
import { PixelIcon } from '../icons/PixelIcon';

interface LoadingDialogProps {
  message?: string;
  progress?: number;
}

/**
 * Classic "Please wait..." system progress dialog.
 */
export const LoadingDialog: React.FC<LoadingDialogProps> = ({
  message = 'Please wait... synchronizing hallway records.',
  progress = 55,
}) => {
  return (
    <div className="retro-modal-backdrop" role="status" aria-live="polite">
      <div className="retro-modal-dialog" style={{ maxWidth: 380 }}>
        <Window title="HABITAT.EXE" icon="computer">
          <div className="retro-dialog-row" style={{ marginBottom: 12 }}>
            <PixelIcon name="clock" size={32} />
            <div style={{ fontSize: 14 }}>{message}</div>
          </div>
          <SegmentedProgress value={progress} label={message} />
        </Window>
      </div>
    </div>
  );
};
