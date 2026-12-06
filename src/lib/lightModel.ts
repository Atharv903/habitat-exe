import type { TimeMood } from './ambientCopy';

export interface LightModelSnapshot {
  mood: TimeMood;
  brightness: number; // 0.85 .. 1.04
  warmthShift: number; // 0 .. 1 (higher at night/dusk)
  amberBacklightBase: string;
  amberHotspot: string;
  amberFalloff: string;
  tintOverlay: string;
  vignetteStrength: number;
  halationStrength: number;
  hotspotX: number; // percentage 38..62
  hotspotY: number; // percentage 32..56
}

export function computeGlobalLightModel(
  date: Date = new Date(),
  atmosphereIntensity = 100
): LightModelSnapshot {
  const h = date.getHours() + date.getMinutes() / 60;
  const scale = Math.max(0, Math.min(1, atmosphereIntensity / 100));

  let mood: TimeMood = 'noon';
  let brightness = 1.0;
  let warmthShift = 0.1;
  let amberBacklightBase = '#FFA81A';
  let amberHotspot = '#FFB92E';
  let amberFalloff = '#E88A00';
  let tintOverlay = 'rgba(238, 232, 205, 0.10)';
  let vignetteStrength = 0.28;
  let halationStrength = 0.22;

  if (h >= 2 && h < 5) {
    mood = 'empty';
    brightness = 0.9;
    warmthShift = 0.78;
    amberBacklightBase = '#F59A14';
    amberHotspot = '#FFB126';
    amberFalloff = '#D47600';
    tintOverlay = 'rgba(216, 224, 184, 0.18)';
    vignetteStrength = 0.44;
    halationStrength = 0.3;
  } else if (h >= 5 && h < 9) {
    mood = 'dawn';
    brightness = 0.96;
    warmthShift = 0.2;
    amberBacklightBase = '#FFA81A';
    amberHotspot = '#FFBF3B';
    amberFalloff = '#E88A00';
    tintOverlay = 'rgba(186, 214, 247, 0.16)';
    vignetteStrength = 0.3;
    halationStrength = 0.24;
  } else if (h >= 9 && h < 17) {
    mood = 'noon';
    brightness = 1.0;
    warmthShift = 0.05;
    amberBacklightBase = '#FFA81A';
    amberHotspot = '#FFB92E';
    amberFalloff = '#E88A00';
    tintOverlay = 'rgba(238, 232, 205, 0.12)';
    vignetteStrength = 0.26;
    halationStrength = 0.2;
  } else if (h >= 17 && h < 21) {
    mood = 'dusk';
    brightness = 0.95;
    warmthShift = 0.55;
    amberBacklightBase = '#FC9F16';
    amberHotspot = '#FFB629';
    amberFalloff = '#DE7F00';
    tintOverlay = 'rgba(235, 168, 92, 0.16)';
    vignetteStrength = 0.34;
    halationStrength = 0.28;
  } else {
    mood = 'night';
    brightness = 0.92;
    warmthShift = 0.85;
    amberBacklightBase = '#F79812';
    amberHotspot = '#FFB024';
    amberFalloff = '#D47500';
    tintOverlay = 'rgba(30, 50, 75, 0.22)';
    vignetteStrength = 0.4;
    halationStrength = 0.3;
  }

  // Off-center drifting hotspot coordinate (60-90s slow orbital drift)
  const t = date.getTime() / 1000;
  const hotspotX = 43 + Math.sin(t / 13) * 6;
  const hotspotY = 41 + Math.cos(t / 11) * 5;

  return {
    mood,
    brightness,
    warmthShift,
    amberBacklightBase,
    amberHotspot,
    amberFalloff,
    tintOverlay,
    vignetteStrength: Number((vignetteStrength * scale).toFixed(3)),
    halationStrength: Number((halationStrength * scale).toFixed(3)),
    hotspotX: Number(hotspotX.toFixed(2)),
    hotspotY: Number(hotspotY.toFixed(2)),
  };
}

export function applyLightModelToRoot(snap: LightModelSnapshot, atmospherePct = 100): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const scale = Math.max(0, Math.min(1, atmospherePct / 100));
  root.setAttribute('data-time-mood', snap.mood);
  root.style.setProperty('--atmosphere-scale', String(Number(scale.toFixed(3))));
  root.style.setProperty('--light-brightness', String(snap.brightness));
  root.style.setProperty('--light-tint', snap.tintOverlay);
  root.style.setProperty('--light-vignette', String(snap.vignetteStrength));
  root.style.setProperty('--light-halation', String(snap.halationStrength));
  root.style.setProperty('--hotspot-x', `${snap.hotspotX}%`);
  root.style.setProperty('--hotspot-y', `${snap.hotspotY}%`);
  root.style.setProperty('--amber-base', snap.amberBacklightBase);
  root.style.setProperty('--amber-hotspot', snap.amberHotspot);
  root.style.setProperty('--amber-falloff', snap.amberFalloff);
}

export async function detectLowPowerMode(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  try {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ charging: boolean; level: number }>;
      connection?: { saveData?: boolean };
    };
    if (nav.connection?.saveData) return true;
    if (typeof nav.getBattery === 'function') {
      const bat = await nav.getBattery();
      if (!bat.charging && bat.level <= 0.2) return true;
    }
  } catch {
    // Ignore unsupported Battery API
  }
  return false;
}
