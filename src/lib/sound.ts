import { soundEngine } from './audio/SoundEngine';

export function playClickSound(enabled: boolean): void {
  if (!enabled) return;
  soundEngine.play('button_down');
}

export function playCheckInChime(enabled: boolean): void {
  if (!enabled) return;
  soundEngine.play('habit_complete');
}

export function playErrorDing(enabled: boolean): void {
  if (!enabled) return;
  soundEngine.play('error');
}

export function playBootChime(enabled: boolean): void {
  if (!enabled) return;
  soundEngine.play('boot');
}
