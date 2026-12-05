/**
 * Pure Web Audio API retro sound synthesizer (off by default, toggled in Settings).
 * Never requires external MP3/WAV downloads.
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'square',
  gainPeak = 0.05,
  delaySec = 0
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playClickSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(720, 0.035, 'triangle', 0.04);
}

export function playCheckInChime(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 0.09, 'square', 0.035, 0);
  playTone(659.25, 0.14, 'square', 0.035, 0.08);
}

export function playErrorDing(enabled: boolean): void {
  if (!enabled) return;
  playTone(220, 0.18, 'sawtooth', 0.04);
}

export function playBootChime(enabled: boolean): void {
  if (!enabled) return;
  playTone(261.63, 0.16, 'triangle', 0.045, 0);
  playTone(329.63, 0.16, 'triangle', 0.045, 0.12);
  playTone(392.0, 0.25, 'triangle', 0.045, 0.24);
  playTone(523.25, 0.35, 'triangle', 0.045, 0.38);
}
