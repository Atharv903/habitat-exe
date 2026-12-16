import React from 'react';
import { addDays, getWeekday } from '../../lib/dates';

export interface HeatmapCell {
  date: string;
  level: 0 | 1 | 2 | 3 | 4;
  label: string;
}

interface RetroHeatmapProps {
  endDate: string;
  weeks?: number;
  getCell: (dateStr: string) => { level: 0 | 1 | 2 | 3 | 4; label: string };
  onSelectDate?: (dateStr: string) => void;
  terminalStyle?: boolean;
  amberStyle?: boolean;
}

/**
 * GitHub-style activity heatmap rendered in crisp retro 1px pixel squares.
 */
export const RetroHeatmap: React.FC<RetroHeatmapProps> = ({
  endDate,
  weeks = 16,
  getCell,
  onSelectDate,
  terminalStyle = false,
  amberStyle = false,
}) => {
  // Align columns to end on the week containing endDate
  const endDow = getWeekday(endDate);
  const totalDays = weeks * 7 - (6 - endDow);
  const startDate = addDays(endDate, -(totalDays - 1));

  const columns: HeatmapCell[][] = [];
  let cursor = startDate;
  for (let w = 0; w < weeks; w++) {
    const col: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      if (cursor > endDate) break;
      const cellInfo = getCell(cursor);
      col.push({ date: cursor, ...cellInfo });
      cursor = addDays(cursor, 1);
    }
    if (col.length > 0) columns.push(col);
  }

  const levelColor = (level: 0 | 1 | 2 | 3 | 4) => {
    if (terminalStyle) {
      switch (level) {
        case 0:
          return '#0D190D';
        case 1:
          return '#15421D';
        case 2:
          return '#1E732F';
        case 3:
          return '#28B348';
        case 4:
          return '#33FF66';
      }
    }
    switch (level) {
      case 0:
        return 'var(--bg-sunken)';
      case 1:
        return '#9ECAE1';
      case 2:
        return '#4292C6';
      case 3:
        return '#1084D0';
      case 4:
        return '#000080';
    }
  };

  return (
    <div style={{ overflowX: 'auto', maxWidth: '100%', paddingBottom: 4 }}>
      <div
        style={{
          display: 'inline-flex',
          gap: 3,
          padding: 6,
          background: amberStyle
            ? 'transparent'
            : terminalStyle
              ? '#050905'
              : 'var(--bg-well)',
          boxShadow: amberStyle ? 'none' : 'var(--bevel-inset)',
          border: amberStyle ? '1px solid var(--lcd-ink, #1A0F00)' : undefined,
        }}
        role="grid"
        aria-label="Activity heatmap"
      >
        {columns.map((col, ci) => (
          <div
            key={ci}
            style={{ display: 'flex', flexDirection: 'column', gap: 3 }}
          >
            {col.map((cell) => (
              <button
                key={cell.date}
                type="button"
                title={cell.label}
                aria-label={cell.label}
                className={amberStyle ? `dither-${cell.level}` : undefined}
                onClick={() => onSelectDate?.(cell.date)}
                style={{
                  width: 13,
                  height: 13,
                  padding: 0,
                  border: amberStyle
                    ? '1px solid var(--lcd-ink, #1A0F00)'
                    : terminalStyle
                      ? '1px solid #183E1E'
                      : '1px solid var(--border-shadow)',
                  background: amberStyle ? undefined : levelColor(cell.level),
                  cursor: onSelectDate ? 'pointer' : 'default',
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
