export type SoundCategory = 'ui' | 'feedback' | 'ambience';

export type SoundId =
  | 'button_down'
  | 'button_up'
  | 'primary_down'
  | 'primary_up'
  | 'disabled'
  | 'checkbox_on'
  | 'checkbox_off'
  | 'slider_tick'
  | 'tab_switch'
  | 'menu_open'
  | 'menu_close'
  | 'window_open'
  | 'window_close'
  | 'dialog_open'
  | 'dialog_confirm'
  | 'dialog_cancel'
  | 'dialog_destructive'
  | 'input_focus'
  | 'key_tick'
  | 'reorder_pickup'
  | 'reorder_drop'
  | 'swipe_complete'
  | 'swipe_skip'
  | 'habit_complete'
  | 'habit_undo'
  | 'streak_milestone'
  | 'achievement'
  | 'error'
  | 'sync_tick'
  | 'offline'
  | 'online'
  | 'timer_start'
  | 'timer_tick'
  | 'timer_finish'
  | 'boot'
  | 'shutdown'
  | 'amber_beep'
  | 'amber_tick'
  | 'amber_poweron'
  | 'amber_sms'
  | 'amber_gsm_buzz'
  | 'glitch_relay'
  | 'glitch_dropout';

export interface SoundRecipeMeta {
  id: SoundId;
  label: string;
  category: SoundCategory;
  variations: number;
  targetPeakDbfs: number;
  reverbSend: number;
  durationSec: number;
  highFrequency?: boolean;
}

export const SOUND_CATALOG: SoundRecipeMeta[] = [
  { id: 'button_down', label: 'Button Down', category: 'ui', variations: 4, targetPeakDbfs: -12, reverbSend: 0.14, durationSec: 0.06, highFrequency: true },
  { id: 'button_up', label: 'Button Up', category: 'ui', variations: 4, targetPeakDbfs: -15, reverbSend: 0.12, durationSec: 0.05, highFrequency: true },
  { id: 'primary_down', label: 'Primary Down', category: 'ui', variations: 4, targetPeakDbfs: -12, reverbSend: 0.18, durationSec: 0.08, highFrequency: true },
  { id: 'primary_up', label: 'Primary Up', category: 'ui', variations: 4, targetPeakDbfs: -14, reverbSend: 0.14, durationSec: 0.06, highFrequency: true },
  { id: 'disabled', label: 'Disabled Tap', category: 'ui', variations: 4, targetPeakDbfs: -14, reverbSend: 0.08, durationSec: 0.07 },
  { id: 'checkbox_on', label: 'Checkbox On', category: 'ui', variations: 4, targetPeakDbfs: -12, reverbSend: 0.16, durationSec: 0.09, highFrequency: true },
  { id: 'checkbox_off', label: 'Checkbox Off', category: 'ui', variations: 4, targetPeakDbfs: -13, reverbSend: 0.14, durationSec: 0.09, highFrequency: true },
  { id: 'slider_tick', label: 'Slider Scrub', category: 'ui', variations: 4, targetPeakDbfs: -16, reverbSend: 0.08, durationSec: 0.035, highFrequency: true },
  { id: 'tab_switch', label: 'Taskbar Tab', category: 'ui', variations: 4, targetPeakDbfs: -12, reverbSend: 0.18, durationSec: 0.09, highFrequency: true },
  { id: 'menu_open', label: 'Start Menu Open', category: 'ui', variations: 2, targetPeakDbfs: -12, reverbSend: 0.25, durationSec: 0.16 },
  { id: 'menu_close', label: 'Start Menu Close', category: 'ui', variations: 2, targetPeakDbfs: -13, reverbSend: 0.2, durationSec: 0.13 },
  { id: 'window_open', label: 'Window Open', category: 'ui', variations: 2, targetPeakDbfs: -12, reverbSend: 0.24, durationSec: 0.15 },
  { id: 'window_close', label: 'Window Close', category: 'ui', variations: 2, targetPeakDbfs: -12, reverbSend: 0.22, durationSec: 0.14 },
  { id: 'dialog_open', label: 'Dialog Open', category: 'ui', variations: 2, targetPeakDbfs: -11, reverbSend: 0.28, durationSec: 0.22 },
  { id: 'dialog_confirm', label: 'Dialog Confirm (OK)', category: 'feedback', variations: 2, targetPeakDbfs: -10, reverbSend: 0.26, durationSec: 0.24 },
  { id: 'dialog_cancel', label: 'Dialog Cancel', category: 'ui', variations: 2, targetPeakDbfs: -12, reverbSend: 0.2, durationSec: 0.14 },
  { id: 'dialog_destructive', label: 'Destructive Confirm', category: 'feedback', variations: 2, targetPeakDbfs: -9, reverbSend: 0.34, durationSec: 0.36 },
  { id: 'input_focus', label: 'Input Focus', category: 'ui', variations: 4, targetPeakDbfs: -16, reverbSend: 0.1, durationSec: 0.05 },
  { id: 'key_tick', label: 'Key Tick', category: 'ui', variations: 4, targetPeakDbfs: -18, reverbSend: 0.08, durationSec: 0.035, highFrequency: true },
  { id: 'reorder_pickup', label: 'Reorder Pick-Up', category: 'ui', variations: 2, targetPeakDbfs: -12, reverbSend: 0.18, durationSec: 0.11 },
  { id: 'reorder_drop', label: 'Reorder Drop', category: 'ui', variations: 2, targetPeakDbfs: -12, reverbSend: 0.22, durationSec: 0.13 },
  { id: 'swipe_complete', label: 'Swipe Complete Whoosh', category: 'feedback', variations: 2, targetPeakDbfs: -12, reverbSend: 0.28, durationSec: 0.18 },
  { id: 'swipe_skip', label: 'Swipe Skip Whoosh', category: 'ui', variations: 2, targetPeakDbfs: -13, reverbSend: 0.24, durationSec: 0.16 },
  { id: 'habit_complete', label: 'Habit Complete (Signature)', category: 'feedback', variations: 3, targetPeakDbfs: -8, reverbSend: 0.38, durationSec: 0.78 },
  { id: 'habit_undo', label: 'Undo / Uncheck', category: 'feedback', variations: 2, targetPeakDbfs: -11, reverbSend: 0.25, durationSec: 0.42 },
  { id: 'streak_milestone', label: 'Streak Milestone (7/30/100d)', category: 'feedback', variations: 2, targetPeakDbfs: -6, reverbSend: 0.52, durationSec: 2.2 },
  { id: 'achievement', label: 'Achievement Unlocked', category: 'feedback', variations: 2, targetPeakDbfs: -8, reverbSend: 0.36, durationSec: 0.85 },
  { id: 'error', label: 'Error Thud', category: 'feedback', variations: 2, targetPeakDbfs: -10, reverbSend: 0.24, durationSec: 0.34 },
  { id: 'sync_tick', label: 'Sync Complete Tick', category: 'ui', variations: 2, targetPeakDbfs: -18, reverbSend: 0.1, durationSec: 0.05 },
  { id: 'offline', label: 'Offline Tone', category: 'feedback', variations: 2, targetPeakDbfs: -12, reverbSend: 0.28, durationSec: 0.32 },
  { id: 'online', label: 'Back Online Tone', category: 'feedback', variations: 2, targetPeakDbfs: -12, reverbSend: 0.28, durationSec: 0.32 },
  { id: 'timer_start', label: 'Timer Start', category: 'feedback', variations: 2, targetPeakDbfs: -11, reverbSend: 0.22, durationSec: 0.2 },
  { id: 'timer_tick', label: 'Timer Tick', category: 'ui', variations: 4, targetPeakDbfs: -18, reverbSend: 0.08, durationSec: 0.03, highFrequency: true },
  { id: 'timer_finish', label: 'Timer Finish', category: 'feedback', variations: 2, targetPeakDbfs: -8, reverbSend: 0.4, durationSec: 0.9 },
  { id: 'boot', label: 'Boot Sequence', category: 'feedback', variations: 1, targetPeakDbfs: -6, reverbSend: 0.42, durationSec: 2.4 },
  { id: 'shutdown', label: 'Shutdown / Sign-Out', category: 'feedback', variations: 1, targetPeakDbfs: -8, reverbSend: 0.4, durationSec: 1.5 },
  { id: 'amber_beep', label: 'Amber Key Beep', category: 'ui', variations: 4, targetPeakDbfs: -12, reverbSend: 0.14, durationSec: 0.055, highFrequency: true },
  { id: 'amber_tick', label: 'Amber Keypad Tick', category: 'ui', variations: 4, targetPeakDbfs: -16, reverbSend: 0.08, durationSec: 0.03, highFrequency: true },
  { id: 'amber_poweron', label: 'Amber Power-On Chime', category: 'feedback', variations: 1, targetPeakDbfs: -7, reverbSend: 0.3, durationSec: 0.42 },
  { id: 'amber_sms', label: 'Amber SMS Alert', category: 'feedback', variations: 2, targetPeakDbfs: -9, reverbSend: 0.25, durationSec: 0.34 },
  { id: 'amber_gsm_buzz', label: 'Amber GSM Buzz', category: 'ui', variations: 2, targetPeakDbfs: -16, reverbSend: 0.1, durationSec: 0.26 },
  { id: 'glitch_relay', label: 'Glitch Relay Tick', category: 'ui', variations: 2, targetPeakDbfs: -18, reverbSend: 0.12, durationSec: 0.04 },
  { id: 'glitch_dropout', label: 'Glitch Dropout', category: 'ui', variations: 2, targetPeakDbfs: -19, reverbSend: 0.08, durationSec: 0.06 },
];

export const SOUND_META_MAP = new Map<SoundId, SoundRecipeMeta>(
  SOUND_CATALOG.map((m) => [m.id, m])
);

function createNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  seedInit: number
): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = seedInit >>> 0;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return buf;
}

function addTransient(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  startTime: number,
  durSec: number,
  cutoffHz: number,
  gainAmp: number,
  seed: number,
  q = 1.4
): void {
  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, durSec + 0.01, seed);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = cutoffHz;
  filter.Q.value = q;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainAmp, startTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(startTime);
  src.stop(startTime + durSec + 0.005);
}

function addTone(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  startTime: number,
  durSec: number,
  freqStart: number,
  freqEnd: number,
  type: OscillatorType,
  gainAmp: number,
  cutoffHz = 6500
): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, freqEnd),
      startTime + durSec
    );
  }

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoffHz;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(gainAmp, startTime + Math.min(0.008, durSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durSec);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + durSec + 0.01);
}

/**
 * Adds a low-end thump WITH a saturated 2nd/3rd harmonic layer (400-900Hz)
 * so the weight translates clearly on small phone speakers as well as headphones.
 */
function addSpeakerSafeThump(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  startTime: number,
  durSec: number,
  baseHz: number,
  gainAmp: number
): void {
  // Fundamental sub/low body
  addTone(ctx, dest, startTime, durSec, baseHz * 1.4, baseHz * 0.75, 'sine', gainAmp, 1200);
  // 2nd/3rd harmonic punch in 400-900Hz phone-speaker sweet spot
  const harmonicHz = Math.min(880, Math.max(410, baseHz * 3.5));
  addTone(ctx, dest, startTime, durSec * 0.65, harmonicHz, harmonicHz * 0.7, 'triangle', gainAmp * 0.42, 2400);
}

/**
 * Normalizes an AudioBuffer to its target peak dBFS and applies a subtle
 * ~22kHz sample-hold retro polish + soft 8kHz high-shelf taming.
 */
function masterBuffer(
  buffer: AudioBuffer,
  targetPeakDbfs: number,
  retroSampleHold = false
): AudioBuffer {
  const chCount = buffer.numberOfChannels;
  let peak = 0;

  for (let c = 0; c < chCount; c++) {
    const data = buffer.getChannelData(c);
    if (retroSampleHold) {
      // Gentle ~22kHz sample-and-hold on every 2nd sample for subtle Y2K texture
      for (let i = 1; i < data.length; i += 2) {
        data[i] = data[i - 1] * 0.85 + data[i] * 0.15;
      }
    }
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }
  }

  const targetAmp = Math.pow(10, Math.min(-1, targetPeakDbfs) / 20);
  const scale = peak > 0.00001 ? targetAmp / peak : 1;

  for (let c = 0; c < chCount; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.max(-0.89, Math.min(0.89, data[i] * scale));
    }
  }
  return buffer;
}

export async function renderSoundBuffer(
  meta: SoundRecipeMeta,
  variationIndex: number,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const length = Math.max(1, Math.ceil(meta.durationSec * sampleRate));
  const ctx = new OfflineAudioContext(1, length, sampleRate);

  // Soft >8kHz high-shelf taming to prevent listening fatigue
  const shelf = ctx.createBiquadFilter();
  shelf.type = 'highshelf';
  shelf.frequency.value = 8000;
  shelf.gain.value = -4.5;
  shelf.connect(ctx.destination);

  const vPitch = 1 + (variationIndex - 1.5) * 0.025;
  const seed = (meta.id.charCodeAt(0) * 97 + variationIndex * 7919) >>> 0;
  let useRetroHold = false;

  switch (meta.id) {
    case 'button_down':
    case 'primary_down': {
      const isPrimary = meta.id === 'primary_down';
      addTransient(ctx, shelf, 0, 0.006, (isPrimary ? 2900 : 2400) * vPitch, 0.9, seed, 1.8);
      addSpeakerSafeThump(ctx, shelf, 0.001, isPrimary ? 0.06 : 0.045, (isPrimary ? 155 : 185) * vPitch, 0.75);
      addTransient(ctx, shelf, 0.008, 0.012, 4200 * vPitch, 0.25, seed + 3, 2.5);
      useRetroHold = true;
      break;
    }
    case 'button_up':
    case 'primary_up': {
      addTransient(ctx, shelf, 0, 0.004, 3400 * vPitch, 0.65, seed + 11, 2.0);
      addTone(ctx, shelf, 0.001, 0.038, 520 * vPitch, 320 * vPitch, 'triangle', 0.45, 3600);
      break;
    }
    case 'disabled': {
      addTransient(ctx, shelf, 0, 0.005, 750 * vPitch, 0.45, seed, 1.0);
      addTone(ctx, shelf, 0, 0.055, 140 * vPitch, 95 * vPitch, 'sine', 0.6, 420);
      break;
    }
    case 'checkbox_on': {
      addTransient(ctx, shelf, 0, 0.005, 3200 * vPitch, 0.75, seed, 2.0);
      addTone(ctx, shelf, 0.002, 0.045, 440 * vPitch, 680 * vPitch, 'triangle', 0.65, 4800);
      addTone(ctx, shelf, 0.02, 0.06, 880 * vPitch, 1020 * vPitch, 'sine', 0.35, 5200);
      break;
    }
    case 'checkbox_off': {
      addTransient(ctx, shelf, 0, 0.005, 2500 * vPitch, 0.65, seed, 1.8);
      addTone(ctx, shelf, 0.002, 0.055, 620 * vPitch, 360 * vPitch, 'triangle', 0.6, 3600);
      break;
    }
    case 'slider_tick': {
      addTransient(ctx, shelf, 0, 0.003, 3800 * vPitch, 0.7, seed, 2.6);
      addTone(ctx, shelf, 0, 0.022, 920 * vPitch, 780 * vPitch, 'sine', 0.4, 4200);
      useRetroHold = true;
      break;
    }
    case 'tab_switch': {
      addTransient(ctx, shelf, 0, 0.005, 2600 * vPitch, 0.65, seed, 1.8);
      addSpeakerSafeThump(ctx, shelf, 0.001, 0.055, 175 * vPitch, 0.55);
      addTone(ctx, shelf, 0.006, 0.065, 540 * vPitch, 610 * vPitch, 'sine', 0.35, 3800);
      break;
    }
    case 'menu_open': {
      addTransient(ctx, shelf, 0, 0.006, 2200, 0.6, seed);
      addSpeakerSafeThump(ctx, shelf, 0, 0.08, 145, 0.6);
      addTone(ctx, shelf, 0.015, 0.12, 330, 523.25, 'triangle', 0.48, 3600);
      break;
    }
    case 'menu_close': {
      addTransient(ctx, shelf, 0, 0.005, 1900, 0.55, seed);
      addTone(ctx, shelf, 0, 0.11, 493.88, 293.66, 'triangle', 0.5, 2800);
      break;
    }
    case 'window_open': {
      addTransient(ctx, shelf, 0, 0.006, 2600, 0.6, seed);
      addTone(ctx, shelf, 0.004, 0.11, 392, 659.25, 'sine', 0.6, 4200);
      addTone(ctx, shelf, 0.01, 0.12, 784, 987.77, 'triangle', 0.25, 4800);
      break;
    }
    case 'window_close': {
      addTransient(ctx, shelf, 0, 0.005, 2000, 0.55, seed);
      addTone(ctx, shelf, 0.002, 0.11, 587.33, 293.66, 'sine', 0.58, 3000);
      break;
    }
    case 'dialog_open': {
      addTransient(ctx, shelf, 0, 0.007, 1600, 0.55, seed);
      addSpeakerSafeThump(ctx, shelf, 0, 0.12, 125, 0.75);
      addTone(ctx, shelf, 0.025, 0.16, 261.63, 392, 'sine', 0.45, 2600);
      break;
    }
    case 'dialog_confirm': {
      addTransient(ctx, shelf, 0, 0.006, 2800, 0.65, seed);
      addTone(ctx, shelf, 0, 0.12, 523.25, 523.25, 'triangle', 0.55, 4500);
      addTone(ctx, shelf, 0.06, 0.16, 659.25, 659.25, 'sine', 0.55, 5000);
      break;
    }
    case 'dialog_cancel': {
      addTransient(ctx, shelf, 0, 0.005, 2100, 0.5, seed);
      addTone(ctx, shelf, 0, 0.11, 440, 293.66, 'triangle', 0.5, 2800);
      break;
    }
    case 'dialog_destructive': {
      addTransient(ctx, shelf, 0, 0.008, 1200, 0.75, seed, 1.2);
      addSpeakerSafeThump(ctx, shelf, 0, 0.22, 95, 0.85);
      addTone(ctx, shelf, 0.02, 0.28, 220, 146.83, 'sawtooth', 0.3, 1400);
      useRetroHold = true;
      break;
    }
    case 'input_focus': {
      addTransient(ctx, shelf, 0, 0.003, 3100 * vPitch, 0.55, seed, 2.2);
      addTone(ctx, shelf, 0, 0.035, 640 * vPitch, 720 * vPitch, 'sine', 0.35, 3200);
      break;
    }
    case 'key_tick': {
      addTransient(ctx, shelf, 0, 0.004, 3400 * vPitch, 0.7, seed, 2.2);
      addTone(ctx, shelf, 0.001, 0.02, 420 * vPitch, 290 * vPitch, 'triangle', 0.45, 2600);
      useRetroHold = true;
      break;
    }
    case 'reorder_pickup': {
      addTransient(ctx, shelf, 0, 0.005, 2700, 0.65, seed);
      addTone(ctx, shelf, 0, 0.09, 340, 520, 'triangle', 0.55, 3600);
      break;
    }
    case 'reorder_drop': {
      addTransient(ctx, shelf, 0, 0.006, 2200, 0.7, seed);
      addSpeakerSafeThump(ctx, shelf, 0, 0.09, 145, 0.7);
      addTone(ctx, shelf, 0.005, 0.09, 440, 320, 'sine', 0.45, 3000);
      break;
    }
    case 'swipe_complete': {
      addTransient(ctx, shelf, 0, 0.14, 1800, 0.55, seed, 0.9);
      addTone(ctx, shelf, 0.01, 0.15, 360, 740, 'sine', 0.5, 4200);
      break;
    }
    case 'swipe_skip': {
      addTransient(ctx, shelf, 0, 0.13, 1400, 0.5, seed, 0.9);
      addTone(ctx, shelf, 0.01, 0.13, 460, 260, 'sine', 0.45, 2800);
      break;
    }
    case 'habit_complete': {
      // Signature 4-layer sound: mechanical click + warm thump + 2-note glass chime + shimmer
      addTransient(ctx, shelf, 0, 0.006, 3100 * vPitch, 0.75, seed, 2.0);
      addSpeakerSafeThump(ctx, shelf, 0.002, 0.18, 128, 0.78);
      addTransient(ctx, shelf, 0.012, 0.014, 4800, 0.22, seed + 5, 2.8); // switch rattle
      // Glass two-note chime (C5 -> G5)
      addTone(ctx, shelf, 0.015, 0.36, 523.25, 523.25, 'sine', 0.58, 6200);
      addTone(ctx, shelf, 0.015, 0.25, 1046.5, 1046.5, 'triangle', 0.18, 6500);
      addTone(ctx, shelf, 0.11, 0.58, 783.99, 783.99, 'sine', 0.62, 6800);
      addTone(ctx, shelf, 0.11, 0.55, 1567.98, 1567.98, 'sine', 0.16, 7200); // shimmer
      break;
    }
    case 'habit_undo': {
      addTransient(ctx, shelf, 0, 0.005, 2200, 0.55, seed);
      addTone(ctx, shelf, 0.01, 0.2, 659.25, 523.25, 'sine', 0.5, 3600);
      addTone(ctx, shelf, 0.12, 0.26, 440, 329.63, 'sine', 0.45, 2600);
      break;
    }
    case 'streak_milestone': {
      // Restrained cinematic swell: sub hit + rising pad + warm fifths + shimmer
      addSpeakerSafeThump(ctx, shelf, 0.01, 0.65, 82, 0.85);
      addTone(ctx, shelf, 0.02, 1.7, 220, 220, 'sine', 0.42, 2400);
      addTone(ctx, shelf, 0.08, 1.8, 329.63, 329.63, 'triangle', 0.32, 3200);
      addTone(ctx, shelf, 0.22, 1.85, 493.88, 493.88, 'sine', 0.36, 4600);
      addTone(ctx, shelf, 0.45, 1.65, 987.77, 1318.5, 'sine', 0.18, 6200);
      break;
    }
    case 'achievement': {
      // System balloon notification ding + subtle riser
      addTransient(ctx, shelf, 0, 0.005, 3400, 0.6, seed);
      addTone(ctx, shelf, 0.0, 0.16, 440, 659.25, 'sine', 0.35, 3800);
      addTone(ctx, shelf, 0.12, 0.58, 880, 880, 'sine', 0.6, 6200);
      addTone(ctx, shelf, 0.12, 0.65, 1318.5, 1318.5, 'triangle', 0.22, 6800);
      break;
    }
    case 'error': {
      // Dull thud + slightly dissonant soft two-tone, never harsh
      addTransient(ctx, shelf, 0, 0.007, 1100, 0.55, seed, 1.1);
      addSpeakerSafeThump(ctx, shelf, 0, 0.16, 110, 0.75);
      addTone(ctx, shelf, 0.02, 0.15, 293.66, 277.18, 'triangle', 0.45, 1800);
      addTone(ctx, shelf, 0.12, 0.19, 207.65, 196.0, 'triangle', 0.48, 1500);
      break;
    }
    case 'sync_tick': {
      addTransient(ctx, shelf, 0, 0.003, 4100, 0.5, seed, 2.4);
      addTone(ctx, shelf, 0, 0.035, 1046.5, 1046.5, 'sine', 0.3, 4500);
      break;
    }
    case 'offline': {
      addTone(ctx, shelf, 0, 0.15, 523.25, 440, 'sine', 0.5, 2600);
      addTone(ctx, shelf, 0.12, 0.18, 392, 293.66, 'sine', 0.5, 2200);
      break;
    }
    case 'online': {
      addTone(ctx, shelf, 0, 0.14, 349.23, 440, 'sine', 0.5, 3200);
      addTone(ctx, shelf, 0.11, 0.19, 523.25, 659.25, 'sine', 0.55, 4200);
      break;
    }
    case 'timer_start': {
      addTransient(ctx, shelf, 0, 0.005, 2800, 0.65, seed);
      addTone(ctx, shelf, 0.004, 0.16, 440, 659.25, 'triangle', 0.55, 4200);
      break;
    }
    case 'timer_tick': {
      addTransient(ctx, shelf, 0, 0.003, 3500 * vPitch, 0.65, seed, 2.6);
      addTone(ctx, shelf, 0, 0.02, 820 * vPitch, 720 * vPitch, 'sine', 0.35, 3600);
      break;
    }
    case 'timer_finish': {
      addTransient(ctx, shelf, 0, 0.006, 3000, 0.6, seed);
      addSpeakerSafeThump(ctx, shelf, 0, 0.2, 130, 0.65);
      addTone(ctx, shelf, 0.01, 0.28, 659.25, 659.25, 'sine', 0.5, 5200);
      addTone(ctx, shelf, 0.18, 0.32, 783.99, 783.99, 'sine', 0.5, 5600);
      addTone(ctx, shelf, 0.36, 0.48, 1046.5, 1046.5, 'sine', 0.55, 6200);
      break;
    }
    case 'boot': {
      // CRT degauss thump + 50Hz mains hum + POST beep + HDD seek burst + warm startup chord
      addSpeakerSafeThump(ctx, shelf, 0, 0.38, 68, 0.85);
      addTone(ctx, shelf, 0.05, 1.2, 50, 50, 'sawtooth', 0.14, 340);
      addTone(ctx, shelf, 0.28, 0.11, 1000, 1000, 'square', 0.28, 3200); // POST beep
      // HDD seek ticks
      for (let i = 0; i < 6; i++) {
        addTransient(ctx, shelf, 0.46 + i * 0.065, 0.012, 2600 + i * 180, 0.32, seed + i, 2.2);
      }
      // Warm Y2K startup chord (Fmaj9)
      addTone(ctx, shelf, 0.92, 1.35, 174.61, 174.61, 'sine', 0.42, 2800);
      addTone(ctx, shelf, 0.98, 1.3, 261.63, 261.63, 'triangle', 0.34, 3200);
      addTone(ctx, shelf, 1.05, 1.25, 329.63, 329.63, 'sine', 0.36, 4200);
      addTone(ctx, shelf, 1.12, 1.2, 440, 440, 'sine', 0.28, 4800);
      useRetroHold = true;
      break;
    }
    case 'shutdown': {
      // Descending warm chord + power-down thump
      addTone(ctx, shelf, 0, 0.55, 440, 329.63, 'sine', 0.4, 3400);
      addTone(ctx, shelf, 0.18, 0.65, 329.63, 220, 'triangle', 0.38, 2600);
      addTone(ctx, shelf, 0.42, 0.8, 220, 110, 'sine', 0.45, 1400);
      addSpeakerSafeThump(ctx, shelf, 0.85, 0.45, 85, 0.65);
      break;
    }
    case 'amber_beep': {
      addTransient(ctx, shelf, 0, 0.004, 3000 * vPitch, 0.5, seed, 2.0);
      addTone(ctx, shelf, 0.002, 0.042, 1180 * vPitch, 1180 * vPitch, 'square', 0.55, 4200);
      useRetroHold = true;
      break;
    }
    case 'amber_tick': {
      addTransient(ctx, shelf, 0, 0.003, 3600 * vPitch, 0.6, seed, 2.4);
      addTone(ctx, shelf, 0, 0.018, 880 * vPitch, 740 * vPitch, 'square', 0.4, 3200);
      useRetroHold = true;
      break;
    }
    case 'amber_poweron': {
      // Original short two-note monophonic chime (D5 -> A5)
      addTransient(ctx, shelf, 0, 0.005, 2400, 0.4, seed);
      addTone(ctx, shelf, 0.01, 0.13, 587.33, 587.33, 'square', 0.55, 3600);
      addTone(ctx, shelf, 0.15, 0.24, 880.0, 880.0, 'square', 0.6, 4200);
      useRetroHold = true;
      break;
    }
    case 'amber_sms': {
      // Deadpan double-pulse SMS alert (F5 -> F5)
      addTone(ctx, shelf, 0.0, 0.09, 698.46, 698.46, 'square', 0.55, 3800);
      addTone(ctx, shelf, 0.14, 0.12, 698.46, 698.46, 'square', 0.58, 3800);
      useRetroHold = true;
      break;
    }
    case 'amber_gsm_buzz': {
      // Quiet 217Hz TDMA GSM-interference burst
      for (let i = 0; i < 4; i++) {
        addTone(ctx, shelf, i * 0.055, 0.032, 217, 217, 'sawtooth', 0.35, 1900);
        addTransient(ctx, shelf, i * 0.055, 0.018, 1750, 0.25, seed + i, 2.5);
      }
      useRetroHold = true;
      break;
    }
    case 'glitch_relay': {
      addTransient(ctx, shelf, 0, 0.004, 2100, 0.65, seed, 2.2);
      addTone(ctx, shelf, 0.002, 0.025, 310, 220, 'triangle', 0.4, 1600);
      break;
    }
    case 'glitch_dropout': {
      addTransient(ctx, shelf, 0, 0.006, 950, 0.5, seed, 1.4);
      addTone(ctx, shelf, 0, 0.04, 130, 85, 'sine', 0.45, 500);
      break;
    }
  }

  const rendered = await ctx.startRendering();
  return masterBuffer(rendered, meta.targetPeakDbfs, useRetroHold);
}
