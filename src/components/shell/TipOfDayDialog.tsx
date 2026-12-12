import React, { useState } from 'react';
import { Button, Checkbox, Dialog } from '../../ui';

const TIPS = [
  'Press Ctrl+K (or tap +) to open Run... and quick-add habits in plain English.',
  'Deleted habits stay in the Recycle Bin for 30 days. You can restore anytime.',
  'Toggle Defrag blocks inside Insights to view your history like a disk defragmenter.',
  'Switch to Compact density in Control Panel to fit more habits per screen.',
];

interface TipOfDayDialogProps {
  open: boolean;
  showAtStartup: boolean;
  onToggleStartup: (v: boolean) => void;
  onClose: () => void;
}

export const TipOfDayDialog: React.FC<TipOfDayDialogProps> = ({
  open,
  showAtStartup,
  onToggleStartup,
  onClose,
}) => {
  const [idx, setIdx] = useState(0);
  return (
    <Dialog
      open={open}
      title="Tip of the Day"
      onClose={onClose}
      footer={
        <>
          <Button onClick={() => setIdx((i) => (i + 1) % TIPS.length)}>Next tip</Button>
          <Button variant="primary" onClick={onClose}>OK</Button>
        </>
      }
    >
      <p style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-md)' }}>
        {TIPS[idx]}
      </p>
      <Checkbox
        checked={showAtStartup}
        onChange={onToggleStartup}
        label="Show tips at startup"
      />
    </Dialog>
  );
};
