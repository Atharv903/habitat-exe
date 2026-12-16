import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  compact?: boolean;
  loading?: boolean;
  pressed?: boolean;
  visualState?: 'default' | 'hover' | 'pressed' | 'disabled';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  compact = false,
  loading = false,
  pressed = false,
  visualState,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}) => {
  const isDisabled = Boolean(disabled || loading || visualState === 'disabled');
  const cls = [
    'ui-btn',
    variant === 'primary' ? 'ui-btn--primary' : '',
    variant === 'danger' ? 'ui-btn--danger' : '',
    variant === 'ghost' ? 'ui-btn--ghost' : '',
    variant === 'icon' ? 'ui-btn--icon' : '',
    compact ? 'ui-btn--compact' : '',
    loading ? 'ui-btn--loading' : '',
    pressed ? 'ui-btn--active' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      className={cls}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-pressed={pressed || undefined}
      data-state={visualState}
      {...rest}
    >
      {loading && <span className="ui-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
};

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  return (
    <div className="ui-seg" role="radiogroup" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={opt.disabled}
            className={`ui-seg__btn ${active ? 'ui-seg__btn--active' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  disabled?: boolean;
}

export interface TabsProps<T extends string> {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
}: TabsProps<T>) {
  return (
    <div className="ui-tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled}
            className={`ui-tab ${active ? 'ui-tab--active' : ''}`}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
}) => (
  <label className={`ui-choice ${disabled ? 'ui-choice--disabled' : ''}`}>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={`ui-toggle__track ${checked ? 'ui-toggle__track--on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="ui-toggle__thumb" aria-hidden="true" />
    </button>
    <span>{label}</span>
  </label>
);

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
}) => (
  <label className={`ui-choice ${disabled ? 'ui-choice--disabled' : ''}`}>
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      className={`ui-check__box ${checked ? 'ui-check__box--checked' : ''}`}
      onClick={() => onChange(!checked)}
    >
      {checked ? 'x' : ''}
    </button>
    <span>{label}</span>
  </label>
);

export interface RadioProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}

export const Radio: React.FC<RadioProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
}) => (
  <label className={`ui-choice ${disabled ? 'ui-choice--disabled' : ''}`}>
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      className="ui-radio__dot"
      onClick={onChange}
    >
      {checked && <span className="ui-radio__inner" aria-hidden="true" />}
    </button>
    <span>{label}</span>
  </label>
);

export interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export const Stepper: React.FC<StepperProps> = ({
  value,
  min = 0,
  max = 999,
  step = 1,
  label,
  disabled = false,
  onChange,
}) => {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  return (
    <div className="ui-stepper" role="group" aria-label={label ?? 'Numeric stepper'}>
      <Button
        compact
        disabled={disabled || value <= min}
        aria-label={`Decrease ${label ?? 'value'}`}
        onClick={() => onChange(clamp(value - step))}
      >
        -
      </Button>
      <button
        type="button"
        className="ui-stepper__val"
        disabled={disabled}
        aria-label={`Current value ${value}`}
        onClick={() => onChange(clamp(value + step))}
      >
        {value}
      </button>
      <Button
        compact
        disabled={disabled || value >= max}
        aria-label={`Increase ${label ?? 'value'}`}
        onClick={() => onChange(clamp(value + step))}
      >
        +
      </Button>
    </div>
  );
};

export interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export const Slider: React.FC<SliderProps> = ({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  unit = '',
  disabled = false,
  onChange,
}) => {
  const id = `sl-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className="ui-slider">
      <div className="ui-slider__header">
        <label htmlFor={id}>{label}</label>
        <span className="mono-stat">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="ui-slider__input"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
};

export interface PixelRockerSwitchProps {
  checked: boolean;
  onToggle: (clientX?: number) => void;
  label: string;
  onLabel?: string;
  offLabel?: string;
  disabled?: boolean;
}

/**
 * Hardware-style pixelated rocker switch with a mini LED status screen on top.
 * Adapts across all themes via `--switch-*` CSS custom properties.
 */
export const PixelRockerSwitch: React.FC<PixelRockerSwitchProps> = ({
  checked,
  onToggle,
  label,
  onLabel = 'ON',
  offLabel = 'OFF',
  disabled = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    className={`ui-rocker ${checked ? 'ui-rocker--on' : ''}`}
    onClick={(e) => onToggle(e.clientX)}
  >
    <span className="ui-rocker__screen" aria-hidden="true">
      <span className={`ui-rocker__line ${checked ? 'ui-rocker__line--on' : ''}`}>
        <span className="ui-rocker__led" />
        <span>{onLabel}</span>
      </span>
      <span className={`ui-rocker__line ${!checked ? 'ui-rocker__line--off' : ''}`}>
        <span className="ui-rocker__led" />
        <span>{offLabel}</span>
      </span>
    </span>
    <span className="ui-rocker__bay" aria-hidden="true">
      <span className="ui-rocker__slot">
        <span className="ui-rocker__paddle">
          <span className="ui-rocker__half ui-rocker__half--top">
            <span className="ui-rocker__bar" />
            <span className="ui-rocker__glyph ui-rocker__glyph--i">I</span>
          </span>
          <span className="ui-rocker__seam" />
          <span className="ui-rocker__half ui-rocker__half--bot">
            <span className="ui-rocker__ridge" />
            <span className="ui-rocker__glyph ui-rocker__glyph--o">O</span>
          </span>
        </span>
      </span>
    </span>
  </button>
);

export interface PixelLeverSwitchProps {
  value: number;
  max: number;
  label: string;
  onChange: (nextValue: number, clientX?: number) => void;
  disabled?: boolean;
}

/**
 * Hardware-style vertical slotted lever switch for numeric/count habits (e.g. 0/2 -> 1/2 -> 2/2).
 * Slides vertically from bottom (0) to top (max) along a recessed channel.
 */
export const PixelLeverSwitch: React.FC<PixelLeverSwitchProps> = ({
  value,
  max,
  label,
  onChange,
  disabled = false,
}) => {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, value));
  const ratio = clamped / safeMax;
  const knobBottomPx = Math.round(2 + ratio * 22);
  const done = clamped >= safeMax;
  const nextVal = clamped >= safeMax ? 0 : clamped + 1;

  return (
    <button
      type="button"
      role="slider"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      aria-label={`${label}: ${clamped} of ${safeMax}`}
      disabled={disabled}
      className={`ui-rocker ui-lever ${done ? 'ui-rocker--on ui-lever--on' : ''}`}
      onClick={(e) => onChange(nextVal, e.clientX)}
    >
      <span className="ui-rocker__screen" aria-hidden="true">
        <span className={`ui-rocker__line ${done ? 'ui-rocker__line--on' : clamped > 0 ? 'ui-rocker__line--off' : ''}`}>
          <span className="ui-rocker__led" />
          <span>{clamped}/{safeMax}</span>
        </span>
        <span className={`ui-rocker__line ${done ? 'ui-rocker__line--on' : ''}`}>
          <span className="ui-rocker__led" />
          <span>{done ? 'DONE' : 'STEP'}</span>
        </span>
      </span>
      <span className="ui-lever__bay" aria-hidden="true">
        <span className="ui-lever__scale">
          <span>{safeMax}</span>
          <span>0</span>
        </span>
        <span className="ui-lever__slot-wrap">
          <span className="ui-lever__slot" />
          <span
            className="ui-lever__handle"
            style={{ bottom: `${knobBottomPx}px` }}
          >
            <span className="ui-lever__stem" />
            <span className="ui-lever__knob" />
          </span>
        </span>
        <span className="ui-lever__ticks">
          <span />
          <span />
          <span />
        </span>
      </span>
    </button>
  );
};
