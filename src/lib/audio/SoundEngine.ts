import { createOfficeReverbIR } from './reverb';
import {
  renderSoundBuffer,
  SOUND_CATALOG,
  SOUND_META_MAP,
  type SoundCategory,
  type SoundId,
  type SoundRecipeMeta,
} from './recipes';
import { triggerHaptic, type HapticPattern } from './haptics';
import type { ThemeVariant } from '../../types/habitat';

export interface AudioMixSettings {
  theme: ThemeVariant;
  soundEnabled: boolean;
  masterVolume: number;
  uiVolume: number;
  feedbackVolume: number;
  ambienceVolume: number;
  ambienceEnabled: boolean;
  hapticsEnabled: boolean;
  reduceAudioIntensity: boolean;
}

export interface PlayOptions {
  /** Override variation index (0-based) for Sound Lab */
  variation?: number;
  /** Screen X coordinate in px (for stereo panner ±0.3) */
  clientX?: number;
  /** Pointer velocity/intensity multiplier (0.6..1.35) */
  velocity?: number;
  /** Multiplier for pitch (e.g. swipe progress or slider value) */
  pitchMultiplier?: number;
  /** Optional Sound Lab overrides */
  filterMultiplier?: number;
  reverbOverride?: number;
  gainDbOffset?: number;
  skipHaptic?: boolean;
}

export interface SoundAuditItem {
  id: SoundId;
  label: string;
  category: SoundCategory;
  variationsRendered: number;
  expectedVariations: number;
  peakDbfs: number;
  targetPeakDbfs: number;
  clips: boolean;
  exceedsTarget: boolean;
  missingVariation: boolean;
}

interface ActiveVoice {
  id: SoundId;
  source: AudioBufferSourceNode;
  startedAt: number;
  stop: () => void;
}

const DEFAULT_MIX: AudioMixSettings = {
  theme: 'teal',
  soundEnabled: true,
  masterVolume: 0.6,
  uiVolume: 0.85,
  feedbackVolume: 0.95,
  ambienceVolume: 0.5,
  ambienceEnabled: false,
  hapticsEnabled: true,
  reduceAudioIntensity: false,
};

function dbToAmp(db: number): number {
  return Math.pow(10, db / 20);
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private feedbackBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private ambienceDuckGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private analyser: AnalyserNode | null = null;

  private buffers = new Map<SoundId, AudioBuffer[]>();
  private lastVariation = new Map<SoundId, number>();
  private lastPlayedAt = new Map<SoundId, number>();
  private activeVoices: ActiveVoice[] = [];
  private settings: AudioMixSettings = { ...DEFAULT_MIX };

  private prerenderPromise: Promise<void> | null = null;
  private prerenderDone = false;
  private unlocked = false;
  private duckTimer: number | null = null;

  // Ambience bed nodes
  private ambienceRunning = false;
  private ambienceStopFn: (() => void) | null = null;
  private ambienceCreakTimer: number | null = null;
  private ambienceHvacFilter: BiquadFilterNode | null = null;

  private readonly maxVoices = 16;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) {
          void this.ctx.suspend().catch(() => {});
        } else if (this.unlocked) {
          void this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  public updateSettings(partial: Partial<AudioMixSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.applyBusGains();

    if (this.settings.soundEnabled && this.settings.ambienceEnabled && this.unlocked) {
      this.startAmbienceBed();
    } else {
      this.stopAmbienceBed();
    }
  }

  public isReady(): boolean {
    return this.prerenderDone;
  }

  public pauseForBackground(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  public resumeFromBackground(): void {
    if (this.ctx && this.unlocked && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public getTheme(): ThemeVariant {
    return this.settings.theme;
  }

  public shiftRoomTone(routePath: string): void {
    if (!this.ctx || !this.ambienceHvacFilter || !this.ambienceRunning) return;
    let hash = 0;
    for (let i = 0; i < routePath.length; i++) {
      hash = (hash * 31 + routePath.charCodeAt(i)) | 0;
    }
    const targetHz = 175 + (Math.abs(hash) % 70);
    this.ambienceHvacFilter.frequency.setTargetAtTime(
      targetHz,
      this.ctx.currentTime,
      0.35
    );
  }

  public briefAmbienceDropout(durationMs = 220): void {
    this.play('glitch_dropout', { skipHaptic: true });
    if (!this.ctx || !this.ambienceDuckGain || !this.ambienceRunning) return;
    const now = this.ctx.currentTime;
    this.ambienceDuckGain.gain.setTargetAtTime(0.2, now, 0.015);
    window.setTimeout(() => {
      if (this.ctx && this.ambienceDuckGain) {
        this.ambienceDuckGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.08);
      }
    }, durationMs);
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;

      this.ctx = new Ctx({ latencyHint: 'interactive' });
      this.buildSignalGraph(this.ctx);
    }
    return this.ctx;
  }

  /**
   * Ensures the single AudioContext and signal graph exist, resumes it synchronously
   * within user gestures, and starts pre-rendering all sound buffers.
   */
  public async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.unlocked = true;
    this.applyBusGains();

    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    if (!this.prerenderPromise) {
      this.prerenderPromise = this.prerenderAll();
    }
    await this.prerenderPromise;

    if (this.settings.soundEnabled && this.settings.ambienceEnabled) {
      this.startAmbienceBed();
    }
  }

  /**
   * Starts pre-rendering buffers in background without requiring AudioContext unlock first.
   */
  public warmUp(): Promise<void> {
    if (typeof window === 'undefined' || typeof OfflineAudioContext === 'undefined') {
      return Promise.resolve();
    }
    if (!this.prerenderPromise) {
      this.prerenderPromise = this.prerenderAll();
    }
    return this.prerenderPromise;
  }

  private buildSignalGraph(ctx: AudioContext): void {
    // Category buses
    this.uiBus = ctx.createGain();
    this.feedbackBus = ctx.createGain();
    this.ambienceBus = ctx.createGain();
    this.ambienceDuckGain = ctx.createGain();

    // Master chain: gentle glue compressor -> brickwall limiter (-1 dBTP) -> analyser -> out
    this.masterGain = ctx.createGain();

    const glueComp = ctx.createDynamicsCompressor();
    glueComp.threshold.value = -14;
    glueComp.knee.value = 12;
    glueComp.ratio.value = 2.5;
    glueComp.attack.value = 0.008;
    glueComp.release.value = 0.16;

    const brickwall = ctx.createDynamicsCompressor();
    brickwall.threshold.value = -1.2;
    brickwall.knee.value = 0;
    brickwall.ratio.value = 20;
    brickwall.attack.value = 0.001;
    brickwall.release.value = 0.06;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.78;

    // Shared carpeted-office room reverb send
    this.reverbSend = ctx.createGain();
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = createOfficeReverbIR(ctx.sampleRate);

    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.55;

    this.uiBus.connect(this.masterGain);
    this.feedbackBus.connect(this.masterGain);
    this.ambienceBus.connect(this.ambienceDuckGain);
    this.ambienceDuckGain.connect(this.masterGain);

    this.reverbSend.connect(this.convolver);
    this.convolver.connect(reverbReturn);
    reverbReturn.connect(this.masterGain);

    this.masterGain.connect(glueComp);
    glueComp.connect(brickwall);
    brickwall.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.applyBusGains();
  }

  private applyBusGains(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.soundEnabled ? this.settings.masterVolume : 0;
    this.masterGain.gain.setTargetAtTime(master, now, 0.015);
    this.uiBus?.gain.setTargetAtTime(this.settings.uiVolume, now, 0.015);
    this.feedbackBus?.gain.setTargetAtTime(
      this.settings.reduceAudioIntensity
        ? this.settings.feedbackVolume * 0.72
        : this.settings.feedbackVolume,
      now,
      0.015
    );
    this.ambienceBus?.gain.setTargetAtTime(
      this.settings.ambienceEnabled ? this.settings.ambienceVolume * 0.18 : 0,
      now,
      0.12
    );
    if (this.reverbSend) {
      this.reverbSend.gain.setTargetAtTime(
        this.settings.reduceAudioIntensity ? 0 : 1,
        now,
        0.02
      );
    }
  }

  private async prerenderAll(): Promise<void> {
    const sampleRate = this.ctx?.sampleRate ?? 44100;

    // Render high-frequency / core UI sounds first without blocking on network requests
    const sorted = [...SOUND_CATALOG].sort((a, b) => {
      if (a.category !== b.category) return a.category === 'ui' ? -1 : 1;
      return (b.highFrequency ? 1 : 0) - (a.highFrequency ? 1 : 0);
    });

    for (let i = 0; i < sorted.length; i++) {
      const meta = sorted[i];
      if (!this.buffers.has(meta.id)) {
        const list: AudioBuffer[] = [];
        for (let v = 0; v < meta.variations; v++) {
          const buf = await renderSoundBuffer(meta, v, sampleRate);
          list.push(buf);
        }
        this.buffers.set(meta.id, list);
      }

      // Yield briefly every 10 sounds after the first fast batch
      if (i >= 10 && i % 10 === 9) {
        await new Promise((r) => window.setTimeout(r, 0));
      }
    }

    this.prerenderDone = true;
  }

  private async getOrRenderPool(id: SoundId, meta: SoundRecipeMeta): Promise<AudioBuffer[] | null> {
    const existing = this.buffers.get(id);
    if (existing && existing.length > 0) return existing;
    const sampleRate = this.ctx?.sampleRate ?? 44100;
    const buf = await renderSoundBuffer(meta, 0, sampleRate);
    const list = [buf];
    if (!this.buffers.has(id)) {
      this.buffers.set(id, list);
    }
    return this.buffers.get(id) ?? list;
  }

  private pickVariation(id: SoundId, count: number, forced?: number): number {
    if (typeof forced === 'number' && forced >= 0 && forced < count) {
      return forced;
    }
    if (count <= 1) return 0;
    const prev = this.lastVariation.get(id) ?? -1;
    let next = Math.floor(Math.random() * count);
    if (next === prev) {
      next = (next + 1 + Math.floor(Math.random() * (count - 1))) % count;
    }
    this.lastVariation.set(id, next);
    return next;
  }

  public play(id: SoundId, opts: PlayOptions = {}): void {
    const meta = SOUND_META_MAP.get(id);
    if (!meta) return;

    if (!opts.skipHaptic) {
      const haptic = this.mapHaptic(id);
      if (haptic) triggerHaptic(haptic, this.settings.hapticsEnabled);
    }

    if (!this.settings.soundEnabled) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.unlocked = true;
    this.applyBusGains();

    if (!this.prerenderPromise) {
      this.prerenderPromise = this.prerenderAll();
    }

    // Rate limit rapid repeats
    const nowMs = performance.now();
    const minInterval = meta.id === 'slider_tick' || meta.id === 'key_tick' || meta.id === 'amber_tick' ? 22 : 16;
    const prevMs = this.lastPlayedAt.get(id) ?? 0;
    if (nowMs - prevMs < minInterval) return;
    this.lastPlayedAt.set(id, nowMs);

    const dispatch = (pool: AudioBuffer[]) => {
      if (!pool || pool.length === 0) return;
      this.scheduleVoice(id, meta, pool, opts, nowMs);
    };

    const cachedPool = this.buffers.get(id);
    if (ctx.state === 'running' && cachedPool && cachedPool.length > 0) {
      dispatch(cachedPool);
      return;
    }

    // Resume suspended mobile/background context and/or render missing sound on-demand
    const resumeP = ctx.state === 'suspended' ? ctx.resume().catch(() => {}) : Promise.resolve();
    const poolP = cachedPool && cachedPool.length > 0
      ? Promise.resolve(cachedPool)
      : this.getOrRenderPool(id, meta);

    void Promise.all([resumeP, poolP]).then(([, pool]) => {
      if (pool && pool.length > 0 && this.settings.soundEnabled) {
        dispatch(pool);
      }
    });
  }

  private scheduleVoice(
    id: SoundId,
    meta: SoundRecipeMeta,
    pool: AudioBuffer[],
    opts: PlayOptions,
    nowMs: number
  ): void {
    if (!this.ctx) return;
    const idx = this.pickVariation(id, pool.length, opts.variation);
    const buffer = pool[idx];

    // Polyphony cap with oldest-voice stealing
    while (this.activeVoices.length >= this.maxVoices) {
      const oldest = this.activeVoices.shift();
      oldest?.stop();
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    // Humanization: pitch ±2-4%, gain ±1.5 dB, filter cutoff ±8%
    const jitterPitch = 1 + (Math.random() * 0.06 - 0.03);
    const vel = Math.max(0.6, Math.min(1.35, opts.velocity ?? 1));
    const velPitch = 1 + (vel - 1) * 0.04;
    src.playbackRate.value = Math.max(
      0.5,
      Math.min(2.0, jitterPitch * velPitch * (opts.pitchMultiplier ?? 1))
    );

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const baseCutoff = 11500 * (opts.filterMultiplier ?? 1) * (0.92 + Math.random() * 0.16);
    filter.frequency.value = Math.max(600, Math.min(20000, baseCutoff * (0.9 + vel * 0.12)));

    const voiceGain = ctx.createGain();
    const jitterDb = (Math.random() * 3 - 1.5) + (opts.gainDbOffset ?? 0);
    const amp = dbToAmp(jitterDb) * (0.85 + vel * 0.15);
    voiceGain.gain.setValueAtTime(amp, now);

    // Stereo panner from screen X (max ±0.3)
    const panner = ctx.createStereoPanner();
    if (typeof opts.clientX === 'number' && typeof window !== 'undefined' && window.innerWidth > 0) {
      const norm = (opts.clientX / window.innerWidth) * 2 - 1;
      panner.pan.value = Math.max(-0.3, Math.min(0.3, norm * 0.3));
    } else {
      panner.pan.value = 0;
    }

    const bus = meta.category === 'feedback' ? this.feedbackBus : this.uiBus;
    if (!bus || !this.reverbSend) return;

    src.connect(filter);
    filter.connect(voiceGain);
    voiceGain.connect(panner);
    panner.connect(bus);

    const revAmount = this.settings.reduceAudioIntensity
      ? 0
      : (opts.reverbOverride ?? meta.reverbSend);
    if (revAmount > 0.01) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = revAmount;
      panner.connect(sendGain);
      sendGain.connect(this.reverbSend);
    }

    // Duck ambience by ~6dB during UI/feedback sounds
    this.duckAmbience();

    const voiceEntry: ActiveVoice = {
      id,
      source: src,
      startedAt: nowMs,
      stop: () => {
        try {
          voiceGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.008);
          src.stop(ctx.currentTime + 0.03);
        } catch {
          // Already stopped
        }
      },
    };
    this.activeVoices.push(voiceEntry);

    src.onended = () => {
      const i = this.activeVoices.indexOf(voiceEntry);
      if (i >= 0) this.activeVoices.splice(i, 1);
    };

    src.start(now);
  }

  public triggerHapticFor(id: SoundId): void {
    const haptic = this.mapHaptic(id);
    if (haptic) triggerHaptic(haptic, this.settings.hapticsEnabled);
  }

  private mapHaptic(id: SoundId): HapticPattern | null {
    switch (id) {
      case 'button_down':
      case 'primary_down':
      case 'amber_beep':
      case 'checkbox_on':
      case 'checkbox_off':
      case 'tab_switch':
      case 'reorder_pickup':
      case 'reorder_drop':
        return 'press';
      case 'habit_complete':
      case 'timer_finish':
      case 'achievement':
      case 'amber_sms':
        return 'complete';
      case 'error':
      case 'dialog_destructive':
        return 'error';
      case 'streak_milestone':
        return 'milestone';
      default:
        return null;
    }
  }

  private duckAmbience(): void {
    if (!this.ctx || !this.ambienceDuckGain || !this.ambienceRunning) return;
    const now = this.ctx.currentTime;
    this.ambienceDuckGain.gain.setTargetAtTime(0.5, now, 0.03); // ~-6 dB
    if (this.duckTimer) window.clearTimeout(this.duckTimer);
    this.duckTimer = window.setTimeout(() => {
      if (this.ctx && this.ambienceDuckGain) {
        this.ambienceDuckGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.35);
      }
    }, 380);
  }

  /**
   * Optional liminal office ambience bed (OFF by default):
   * 50Hz mains hum + harmonics, faint fluorescent buzz, distant HVAC rumble,
   * slow LFO filter modulation, and rare soft ceiling-tile creaks.
   */
  public startAmbienceBed(): void {
    if (this.ambienceRunning || !this.ctx || !this.ambienceBus) return;
    const ctx = this.ctx;
    this.ambienceRunning = true;

    const humOsc1 = ctx.createOscillator();
    humOsc1.type = 'sine';
    humOsc1.frequency.value = 50;
    const humOsc2 = ctx.createOscillator();
    humOsc2.type = 'triangle';
    humOsc2.frequency.value = 100;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.22;

    // Fluorescent 120Hz/240Hz faint buzz
    const buzzOsc = ctx.createOscillator();
    buzzOsc.type = 'sawtooth';
    buzzOsc.frequency.value = 120;
    const buzzFilter = ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 360;
    buzzFilter.Q.value = 3.0;
    const buzzGain = ctx.createGain();
    buzzGain.gain.value = 0.06;

    // Distant HVAC pink-ish rumble
    const len = ctx.sampleRate * 4;
    const noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 0.5;
    }
    const hvacSrc = ctx.createBufferSource();
    hvacSrc.buffer = noiseBuf;
    hvacSrc.loop = true;

    const hvacFilter = ctx.createBiquadFilter();
    hvacFilter.type = 'lowpass';
    hvacFilter.frequency.value = 210;
    this.ambienceHvacFilter = hvacFilter;

    // Slow LFO so HVAC never sounds like a static loop
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 65;
    lfo.connect(lfoGain);
    lfoGain.connect(hvacFilter.frequency);

    const hvacGain = ctx.createGain();
    hvacGain.gain.value = 0.45;

    humOsc1.connect(humGain);
    humOsc2.connect(humGain);
    humGain.connect(this.ambienceBus);

    buzzOsc.connect(buzzFilter);
    buzzFilter.connect(buzzGain);
    buzzGain.connect(this.ambienceBus);

    hvacSrc.connect(hvacFilter);
    hvacFilter.connect(hvacGain);
    hvacGain.connect(this.ambienceBus);

    humOsc1.start();
    humOsc2.start();
    buzzOsc.start();
    hvacSrc.start();
    lfo.start();

    // Very rare soft ceiling creak / distant door resonance every 18-32s
    const scheduleCreak = () => {
      this.ambienceCreakTimer = window.setTimeout(() => {
        if (!this.ambienceRunning || !this.ctx || !this.ambienceBus) return;
        const cOsc = this.ctx.createOscillator();
        const cGain = this.ctx.createGain();
        const t = this.ctx.currentTime;
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(240 + Math.random() * 140, t);
        cOsc.frequency.exponentialRampToValueAtTime(140, t + 0.45);
        cGain.gain.setValueAtTime(0.0001, t);
        cGain.gain.linearRampToValueAtTime(0.08, t + 0.08);
        cGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        cOsc.connect(cGain);
        cGain.connect(this.ambienceBus);
        if (this.reverbSend) cGain.connect(this.reverbSend);
        cOsc.start(t);
        cOsc.stop(t + 0.6);
        scheduleCreak();
      }, 18000 + Math.random() * 14000);
    };
    scheduleCreak();

    this.ambienceStopFn = () => {
      try {
        humOsc1.stop();
        humOsc2.stop();
        buzzOsc.stop();
        hvacSrc.stop();
        lfo.stop();
      } catch {
        // Ignore
      }
      if (this.ambienceCreakTimer) {
        window.clearTimeout(this.ambienceCreakTimer);
        this.ambienceCreakTimer = null;
      }
      this.ambienceHvacFilter = null;
    };
  }

  public stopAmbienceBed(): void {
    if (!this.ambienceRunning) return;
    this.ambienceRunning = false;
    this.ambienceStopFn?.();
    this.ambienceStopFn = null;
  }

  /**
   * Automated Sound Lab audit: checks every sound for clipping, target loudness,
   * and minimum 4 variations on high-frequency UI sounds.
   */
  public auditAllSounds(): SoundAuditItem[] {
    return SOUND_CATALOG.map((meta: SoundRecipeMeta) => {
      const pool = this.buffers.get(meta.id) ?? [];
      let maxAmp = 0;
      for (const buf of pool) {
        for (let c = 0; c < buf.numberOfChannels; c++) {
          const data = buf.getChannelData(c);
          for (let i = 0; i < data.length; i++) {
            const a = Math.abs(data[i]);
            if (a > maxAmp) maxAmp = a;
          }
        }
      }
      const peakDbfs = maxAmp > 0 ? 20 * Math.log10(maxAmp) : -96;
      const clips = peakDbfs >= -0.5;
      const exceedsTarget = peakDbfs > meta.targetPeakDbfs + 0.8;
      const missingVariation = Boolean(meta.highFrequency && pool.length < 4);

      return {
        id: meta.id,
        label: meta.label,
        category: meta.category,
        variationsRendered: pool.length,
        expectedVariations: meta.variations,
        peakDbfs: Number(peakDbfs.toFixed(1)),
        targetPeakDbfs: meta.targetPeakDbfs,
        clips,
        exceedsTarget,
        missingVariation,
      };
    });
  }
}

export const soundEngine = new SoundEngine();
