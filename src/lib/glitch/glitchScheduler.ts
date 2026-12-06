import type { GlitchIntensity, ThemeVariant } from '../../types/habitat';

export type GlitchKind =
  | 'slice_shift'
  | 'backlight_dip'
  | 'scanline_dropout'
  | 'lcd_ghosting'
  | 'status_hiccup'
  | 'rolling_bar'
  | 'edge_chroma';

export interface GlitchGateContext {
  intensity: GlitchIntensity;
  enabledByFlag: boolean;
  cleanMode: boolean;
  reduceMotion: boolean;
  prefersReducedMotion: boolean;
  isInputFocused: boolean;
  activeTimerCount: number;
  openDialogCount: number;
  nowMs: number;
  lastInteractionMs: number;
  lastHabitCompleteMs: number;
  recentTimestampsMs: number[]; // timestamps within last 60_000ms
}

/**
 * Pure safety & rate-limit gate for the Glitch Engine.
 * Enforces <= 3 glitches per minute, >= 500ms tap quiet period,
 * and suppression during input focus, active timers, dialogs, or completions.
 */
export function shouldAllowGlitch(ctx: GlitchGateContext): boolean {
  if (!ctx.enabledByFlag || ctx.intensity === 'off' || ctx.cleanMode) {
    return false;
  }
  if (ctx.reduceMotion || ctx.prefersReducedMotion) {
    return false;
  }
  if (ctx.isInputFocused || ctx.activeTimerCount > 0 || ctx.openDialogCount > 0) {
    return false;
  }
  if (ctx.nowMs - ctx.lastInteractionMs < 500) {
    return false;
  }
  if (ctx.nowMs - ctx.lastHabitCompleteMs < 1200) {
    return false;
  }
  const inLastMinute = ctx.recentTimestampsMs.filter(
    (t) => ctx.nowMs - t < 60_000
  );
  if (inLastMinute.length >= 3) {
    return false;
  }
  return true;
}

export function pickGlitchKind(
  theme: ThemeVariant,
  isOnlineSynced: boolean,
  allowRollingBar: boolean
): GlitchKind {
  const pool: GlitchKind[] = [
    'slice_shift',
    'backlight_dip',
    'scanline_dropout',
    'lcd_ghosting',
  ];
  if (isOnlineSynced) pool.push('status_hiccup');
  if (allowRollingBar) pool.push('rolling_bar');
  if (theme !== 'amber') pool.push('edge_chroma');

  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx];
}

export interface GlitchCallbacks {
  getGateContext: () => Omit<GlitchGateContext, 'nowMs' | 'recentTimestampsMs'>;
  getTheme: () => ThemeVariant;
  isOnlineSynced: () => boolean;
  onStatusHiccup: (active: boolean) => void;
  onRollingBar: (active: boolean) => void;
  onSoundTie?: (kind: 'backlight_dip' | 'status_hiccup') => void;
}

/**
 * CSS-class-toggling glitch scheduler using zero per-frame JS loops.
 */
export class GlitchScheduler {
  private timerId: number | null = null;
  private clearTimers: number[] = [];
  private recentTimestamps: number[] = [];
  private lastRollingBarAt = 0;
  private targetEl: HTMLElement | null = null;
  private running = false;

  public start(targetEl: HTMLElement, callbacks: GlitchCallbacks): void {
    this.stop();
    this.targetEl = targetEl;
    this.running = true;
    this.scheduleNext(callbacks, true);
  }

  public stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.clearTimers.forEach((id) => window.clearTimeout(id));
    this.clearTimers = [];
    this.clearCssClasses();
    this.targetEl = null;
  }

  private clearCssClasses(): void {
    if (!this.targetEl) return;
    this.targetEl.classList.remove(
      'glitch-slice-shift',
      'glitch-backlight-dip',
      'glitch-scanline-dropout',
      'glitch-lcd-ghosting',
      'glitch-edge-chroma'
    );
  }

  private scheduleNext(callbacks: GlitchCallbacks, isInitial = false): void {
    if (!this.running) return;
    const baseCtx = callbacks.getGateContext();
    // Initial check fires shortly after enabling (~1.4-2.8s) so user sees toggle feedback;
    // subsequent ticks follow Whisper (~14-24s) / Light (~10-18s) cadence, capped <= 3/min.
    const minMs = isInitial
      ? baseCtx.intensity === 'light'
        ? 1_200
        : 2_200
      : baseCtx.intensity === 'light'
        ? 10_000
        : 14_000;
    const spanMs = isInitial ? 1_200 : baseCtx.intensity === 'light' ? 8_000 : 10_000;
    const delayMs = minMs + Math.floor(Math.random() * spanMs);

    this.timerId = window.setTimeout(() => {
      if (!this.running) return;
      this.tick(callbacks);
      this.scheduleNext(callbacks, false);
    }, delayMs);
  }

  private tick(callbacks: GlitchCallbacks): void {
    const nowMs = Date.now();
    this.recentTimestamps = this.recentTimestamps.filter(
      (t) => nowMs - t < 60_000
    );

    const ctx: GlitchGateContext = {
      ...callbacks.getGateContext(),
      nowMs,
      recentTimestampsMs: this.recentTimestamps,
    };
    if (!shouldAllowGlitch(ctx)) return;

    const allowRolling = nowMs - this.lastRollingBarAt >= 55_000;
    const kind = pickGlitchKind(
      callbacks.getTheme(),
      callbacks.isOnlineSynced(),
      allowRolling
    );
    this.recentTimestamps.push(nowMs);
    this.triggerKind(kind, callbacks, nowMs);
  }

  private addTempTimer(fn: () => void, ms: number): void {
    const id = window.setTimeout(fn, ms);
    this.clearTimers.push(id);
  }

  private triggerKind(
    kind: GlitchKind,
    callbacks: GlitchCallbacks,
    nowMs: number
  ): void {
    const el = this.targetEl;
    if (!el) return;
    el.setAttribute('data-glitch-last', kind);
    el.setAttribute(
      'data-glitch-count',
      String(Number(el.getAttribute('data-glitch-count') || '0') + 1)
    );

    switch (kind) {
      case 'slice_shift': {
        const px = (Math.random() > 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * 2));
        el.style.setProperty('--glitch-shift-px', `${px}px`);
        el.classList.add('glitch-slice-shift');
        this.addTempTimer(() => el.classList.remove('glitch-slice-shift'), 60 + Math.random() * 45);
        break;
      }
      case 'backlight_dip': {
        // Double dip spaced >= 380ms so luminance changes stay <= 3/sec (WCAG 2.3.1)
        el.classList.add('glitch-backlight-dip');
        callbacks.onSoundTie?.('backlight_dip');
        this.addTempTimer(() => el.classList.remove('glitch-backlight-dip'), 60);
        this.addTempTimer(() => el.classList.add('glitch-backlight-dip'), 400);
        this.addTempTimer(() => el.classList.remove('glitch-backlight-dip'), 460);
        break;
      }
      case 'scanline_dropout': {
        const rowY = 12 + Math.floor(Math.random() * 76);
        el.style.setProperty('--glitch-row-y', `${rowY}%`);
        el.classList.add('glitch-scanline-dropout');
        this.addTempTimer(() => el.classList.remove('glitch-scanline-dropout'), 34);
        break;
      }
      case 'lcd_ghosting': {
        el.classList.add('glitch-lcd-ghosting');
        this.addTempTimer(() => el.classList.remove('glitch-lcd-ghosting'), 120);
        break;
      }
      case 'status_hiccup': {
        callbacks.onStatusHiccup(true);
        callbacks.onSoundTie?.('status_hiccup');
        this.addTempTimer(() => callbacks.onStatusHiccup(false), 400);
        break;
      }
      case 'rolling_bar': {
        this.lastRollingBarAt = nowMs;
        callbacks.onRollingBar(true);
        this.addTempTimer(() => callbacks.onRollingBar(false), 2550);
        break;
      }
      case 'edge_chroma': {
        el.classList.add('glitch-edge-chroma');
        this.addTempTimer(() => el.classList.remove('glitch-edge-chroma'), 95);
        break;
      }
    }
  }
}
