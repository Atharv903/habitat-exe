import React from 'react';
import { EmptyScene, type EmptySceneVariant } from '../components/liminal/EmptyScene';
import type { ThemeVariant } from '../types/habitat';
import { Button } from './controls';

export interface TagChipProps {
  label: string;
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}

export const TagChip: React.FC<TagChipProps> = ({
  label,
  selected = false,
  onClick,
  disabled = false,
}) => (
  <button
    type="button"
    disabled={disabled}
    aria-pressed={selected}
    className={`ui-chip ${selected ? 'ui-chip--selected' : ''}`}
    onClick={onClick}
  >
    {label}
  </button>
);

export interface BadgeProps {
  children: React.ReactNode;
  tone?: 'default' | 'accent' | 'danger' | 'success';
}

export const Badge: React.FC<BadgeProps> = ({ children, tone = 'default' }) => {
  const cls =
    tone === 'default' ? 'ui-badge' : `ui-badge ui-badge--${tone}`;
  return <span className={cls}>{children}</span>;
};

export interface ProgressBarProps {
  value: number;
  max?: number;
  segments?: number;
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  segments = 16,
  label,
}) => {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const filled = Math.round(ratio * segments);
  return (
    <div
      className="ui-progress"
      role="progressbar"
      aria-label={label ?? 'Progress'}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          className={`ui-progress__seg ${i >= filled ? 'ui-progress__seg--empty' : ''}`}
        />
      ))}
    </div>
  );
};

export interface PixelRingProps {
  percent: number;
  size?: number;
  label?: string;
}

export const PixelRing: React.FC<PixelRingProps> = ({
  percent,
  size = 56,
  label,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="ui-ring" style={{ width: size, height: size }} aria-label={`${clamped}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          className="ui-ring__arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--bg-well)"
          strokeWidth={stroke}
        />
        <circle
          className="ui-ring__arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--ui-accent)"
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="ui-ring__label">{label ?? `${clamped}%`}</span>
    </div>
  );
};

export const Skeleton: React.FC<{ height?: number; width?: string }> = ({
  height = 16,
  width = '100%',
}) => <div className="ui-skeleton" style={{ height, width }} aria-hidden="true" />;

export const HourglassLoader: React.FC<{ message?: string }> = ({
  message = 'Please wait...',
}) => (
  <div className="ui-hourglass" role="status" aria-live="polite">
    <span className="ui-spinner" aria-hidden="true" />
    <span>{message}</span>
  </div>
);

export interface EmptyStateProps {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  scene?: EmptySceneVariant;
  theme?: ThemeVariant;
}

export const EmptySceneWrapper: React.FC<{
  variant: EmptySceneVariant;
  theme: ThemeVariant;
}> = ({ variant, theme }) => <EmptyScene variant={variant} theme={theme} />;

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  body,
  actionLabel,
  onAction,
  scene,
  theme = 'teal',
}) => (
  <div className="ui-empty">
    {scene && <EmptySceneWrapper variant={scene} theme={theme} />}
    <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
      {title}
    </div>
    <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
      {body}
    </p>
    {actionLabel && onAction && (
      <Button variant="primary" onClick={onAction}>
        {actionLabel}
      </Button>
    )}
  </div>
);

export interface ListRowProps {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  accentColor?: string;
  selected?: boolean;
  className?: string;
}

export const ListRow: React.FC<ListRowProps> = ({
  leading,
  title,
  subtitle,
  trailing,
  accentColor,
  selected = false,
  className = '',
}) => (
  <div className={`ui-row ${selected ? 'ui-row--selected' : ''} ${className}`.trim()}>
    {accentColor && (
      <span
        className="ui-row__accent"
        style={{ background: accentColor }}
        aria-hidden="true"
      />
    )}
    {leading}
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 'var(--fs-md)' }}>
        {title}
      </div>
      {subtitle && (
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--fs-xs)',
            opacity: selected ? 0.9 : 0.78,
          }}
        >
          {subtitle}
        </div>
      )}
    </div>
    {trailing}
  </div>
);

export interface CalendarCellProps {
  dayNumber: number;
  ratioText?: string;
  selected?: boolean;
  outside?: boolean;
  hasNote?: boolean;
  onClick?: () => void;
  ariaLabel: string;
}

export const CalendarCell: React.FC<CalendarCellProps> = ({
  dayNumber,
  ratioText,
  selected = false,
  outside = false,
  hasNote = false,
  onClick,
  ariaLabel,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel}
    aria-pressed={selected}
    className={[
      'ui-cal-cell',
      selected ? 'ui-cal-cell--selected' : '',
      outside ? 'ui-cal-cell--outside' : '',
    ]
      .filter(Boolean)
      .join(' ')}
  >
    <span style={{ fontWeight: 700 }}>{dayNumber}</span>
    {ratioText && <span>{ratioText}</span>}
    {hasNote && <span className="ui-cal-cell__dot" aria-hidden="true" />}
  </button>
);

export type HeatmapLevel = 'untracked' | 0 | 1 | 2 | 3 | 4;

export interface HeatmapCellProps {
  level: HeatmapLevel;
  label: string;
  defrag?: boolean;
  onClick?: () => void;
}

export const HeatmapCell: React.FC<HeatmapCellProps> = ({
  level,
  label,
  defrag = false,
  onClick,
}) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onClick={onClick}
    className={`ui-hm-cell ui-hm-cell--${level} ${defrag ? 'ui-hm-cell--defrag' : ''}`}
  />
);
