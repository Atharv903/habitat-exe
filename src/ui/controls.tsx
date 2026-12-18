import React, { useRef } from 'react';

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
  skipped?: boolean;
  alert?: boolean;
  tone?: 'default' | 'clean';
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
  skipped = false,
  alert = false,
  tone = 'default',
  disabled = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    className={`ui-rocker ${checked && !skipped ? 'ui-rocker--on' : ''} ${
      skipped ? 'ui-rocker--skipped' : ''
    } ${tone === 'clean' ? 'ui-rocker--clean' : ''}`.trim()}
    onClick={(e) => onToggle(e.clientX)}
  >
    {alert && !checked && !skipped && (
      <span className="ui-rocker__alert" aria-hidden="true" />
    )}
    <span className="ui-rocker__screen" aria-hidden="true">
      {skipped ? (
        <>
          <span className="ui-rocker__line ui-rocker__line--skip">
            <span className="ui-rocker__led" />
            <span>SKIP</span>
          </span>
          <span className="ui-rocker__line">
            <span className="ui-rocker__led" />
            <span>{offLabel}</span>
          </span>
        </>
      ) : (
        <>
          <span className={`ui-rocker__line ${checked ? 'ui-rocker__line--on' : ''}`}>
            <span className="ui-rocker__led" />
            <span>{onLabel}</span>
          </span>
          <span className={`ui-rocker__line ${!checked ? 'ui-rocker__line--off' : ''}`}>
            <span className="ui-rocker__led" />
            <span>{offLabel}</span>
          </span>
        </>
      )}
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
  skipped?: boolean;
  alert?: boolean;
  disabled?: boolean;
}

/**
 * Hardware-style vertical slotted lever switch for numeric/count habits (e.g. 0/2 -> 1/2 -> 2/2).
 * Supports click stepping, vertical pointer drag, and keyboard slider navigation.
 */
export const PixelLeverSwitch: React.FC<PixelLeverSwitchProps> = ({
  value,
  max,
  label,
  onChange,
  skipped = false,
  alert = false,
  disabled = false,
}) => {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, value));
  const ratio = clamped / safeMax;
  const knobBottomPx = Math.round(2 + ratio * 24);
  const done = clamped >= safeMax;

  const slotRef = useRef<HTMLSpanElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startY: number;
    dragged: boolean;
    lastVal: number;
  }>({ active: false, startY: 0, dragged: false, lastVal: clamped });

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    let next: number | null = null;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      next = Math.min(safeMax, clamped + 1);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      next = Math.max(0, clamped - 1);
    } else if (e.key === 'Home') {
      next = 0;
    } else if (e.key === 'End') {
      next = safeMax;
    }
    if (next !== null) {
      e.preventDefault();
      if (next !== clamped) onChange(next);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    dragStateRef.current = {
      active: true,
      startY: e.clientY,
      dragged: false,
      lastVal: clamped,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active || disabled) return;
    if (!st.dragged && Math.abs(e.clientY - st.startY) >= 6) {
      st.dragged = true;
    }
    if (st.dragged && slotRef.current) {
      const rect = slotRef.current.getBoundingClientRect();
      const pct = Math.max(
        0,
        Math.min(1, (rect.bottom - e.clientY) / Math.max(1, rect.height))
      );
      const stepVal = Math.round(pct * safeMax);
      if (stepVal !== st.lastVal) {
        st.lastVal = stepVal;
        onChange(stepVal, e.clientX);
      }
    }
  };

  const handlePointerEnd = () => {
    dragStateRef.current.active = false;
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (dragStateRef.current.dragged) {
      dragStateRef.current.dragged = false;
      return;
    }
    const nextVal = clamped < safeMax ? clamped + 1 : Math.max(0, safeMax - 1);
    onChange(nextVal, e.clientX);
  };

  return (
    <button
      type="button"
      role="slider"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      aria-label={`${label}: ${clamped} of ${safeMax}`}
      disabled={disabled}
      className={`ui-rocker ui-lever ${done && !skipped ? 'ui-rocker--on ui-lever--on' : ''} ${
        skipped ? 'ui-rocker--skipped' : ''
      }`.trim()}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onClick={handleClick}
    >
      {alert && !done && !skipped && (
        <span className="ui-rocker__alert" aria-hidden="true" />
      )}
      <span className="ui-rocker__screen" aria-hidden="true">
        <span
          className={`ui-rocker__line ${
            done ? 'ui-rocker__line--on' : clamped > 0 ? 'ui-rocker__line--off' : ''
          }`}
        >
          <span className="ui-rocker__led" />
          <span>
            {clamped}/{safeMax}
          </span>
        </span>
        <span
          className={`ui-rocker__line ${
            skipped ? 'ui-rocker__line--skip' : done ? 'ui-rocker__line--on' : ''
          }`}
        >
          <span className="ui-rocker__led" />
          <span>{skipped ? 'SKIP' : done ? 'DONE' : 'STEP'}</span>
        </span>
      </span>
      <span className="ui-lever__bay" aria-hidden="true">
        <span className="ui-lever__scale">
          <span>{safeMax}</span>
          <span>0</span>
        </span>
        <span className="ui-lever__slot-wrap" ref={slotRef}>
          <span className="ui-lever__slot" />
          <span className="ui-lever__handle" style={{ bottom: `${knobBottomPx}px` }}>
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

function formatTimerClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export interface PixelTimerSwitchProps {
  remainingSeconds: number;
  totalSeconds: number;
  running: boolean;
  done: boolean;
  skipped?: boolean;
  alert?: boolean;
  label: string;
  onToggleRun: (clientX?: number) => void;
  onComplete: (clientX?: number) => void;
  disabled?: boolean;
}

/**
 * Hardware-style countdown timer module with a digital MM:SS LED screen and tactile keycap.
 */
export const PixelTimerSwitch: React.FC<PixelTimerSwitchProps> = ({
  remainingSeconds,
  totalSeconds,
  running,
  done,
  skipped = false,
  alert = false,
  label,
  onToggleRun,
  onComplete,
  disabled = false,
}) => {
  const line1Text = done ? 'DONE' : skipped ? 'SKIP' : formatTimerClock(remainingSeconds);
  const line2Text = done
    ? 'CLEAR'
    : skipped
      ? 'REST'
      : running
        ? 'RUN'
        : remainingSeconds < totalSeconds
          ? 'HOLD'
          : 'WAIT';

  const line1Cls = done
    ? 'ui-rocker__line--on'
    : skipped
      ? 'ui-rocker__line--skip'
      : running
        ? 'ui-rocker__line--warn'
        : '';
  const line2Cls = done
    ? 'ui-rocker__line--on'
    : running
      ? 'ui-rocker__line--warn'
      : '';

  return (
    <button
      type="button"
      aria-pressed={done || running}
      aria-label={`${label}: ${line1Text} (${line2Text})`}
      disabled={disabled}
      className={`ui-rocker ui-timer ${done && !skipped ? 'ui-rocker--on ui-timer--on' : ''} ${
        running && !done ? 'ui-timer--running' : ''
      } ${skipped ? 'ui-rocker--skipped' : ''}`.trim()}
      onClick={(e) => (done ? onComplete(e.clientX) : onToggleRun(e.clientX))}
    >
      {alert && !done && !skipped && !running && (
        <span className="ui-rocker__alert" aria-hidden="true" />
      )}
      <span className="ui-rocker__screen" aria-hidden="true">
        <span className={`ui-rocker__line ${line1Cls}`}>
          <span className="ui-rocker__led" />
          <span>{line1Text}</span>
        </span>
        <span className={`ui-rocker__line ${line2Cls}`}>
          <span className="ui-rocker__led" />
          <span>{line2Text}</span>
        </span>
      </span>
      <span className="ui-timer__bay" aria-hidden="true">
        <span className="ui-timer__keycap">
          <span className="ui-timer__slit" />
          <span className="ui-timer__glyph">{done ? 'OK' : running ? '||' : '▶'}</span>
        </span>
      </span>
    </button>
  );
};

export interface PixelChecklistSwitchProps {
  checkedCount: number;
  totalCount: number;
  done: boolean;
  skipped?: boolean;
  alert?: boolean;
  label: string;
  onPress: (clientX?: number) => void;
  disabled?: boolean;
}

/**
 * Hardware-style checklist module showing N/M LED readout, progress pips, and a tactile press bar.
 */
export const PixelChecklistSwitch: React.FC<PixelChecklistSwitchProps> = ({
  checkedCount,
  totalCount,
  done,
  skipped = false,
  alert = false,
  label,
  onPress,
  disabled = false,
}) => {
  const safeTotal = Math.max(1, totalCount);
  const pipCount = Math.min(5, safeTotal);
  const litCount = done ? pipCount : Math.round((checkedCount / safeTotal) * pipCount);

  return (
    <button
      type="button"
      aria-label={`${label}: ${checkedCount} of ${totalCount} checked`}
      disabled={disabled}
      className={`ui-rocker ui-checkswitch ${
        done && !skipped ? 'ui-rocker--on ui-checkswitch--on' : ''
      } ${skipped ? 'ui-rocker--skipped' : ''}`.trim()}
      onClick={(e) => onPress(e.clientX)}
    >
      {alert && !done && !skipped && (
        <span className="ui-rocker__alert" aria-hidden="true" />
      )}
      <span className="ui-rocker__screen" aria-hidden="true">
        <span
          className={`ui-rocker__line ${
            done ? 'ui-rocker__line--on' : checkedCount > 0 ? 'ui-rocker__line--off' : ''
          }`}
        >
          <span className="ui-rocker__led" />
          <span>
            {checkedCount}/{totalCount}
          </span>
        </span>
        <span
          className={`ui-rocker__line ${
            skipped ? 'ui-rocker__line--skip' : done ? 'ui-rocker__line--on' : ''
          }`}
        >
          <span className="ui-rocker__led" />
          <span>{skipped ? 'SKIP' : done ? 'DONE' : 'LIST'}</span>
        </span>
      </span>
      <span className="ui-checkswitch__bay" aria-hidden="true">
        <span className="ui-checkswitch__pips">
          {Array.from({ length: pipCount }, (_, i) => (
            <span
              key={i}
              className={`ui-checkswitch__pip ${i < litCount ? 'ui-checkswitch__pip--lit' : ''}`}
            />
          ))}
        </span>
        <span className="ui-checkswitch__bar" />
      </span>
    </button>
  );
};
