import { useCallback, useEffect, useState } from 'react';
import { soundEngine, type PlayOptions } from './SoundEngine';
import type { SoundId } from './recipes';

export function useSound() {
  const [ready, setReady] = useState(soundEngine.isReady());

  useEffect(() => {
    if (ready) return;
    let active = true;
    soundEngine.warmUp().then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, [ready]);

  const play = useCallback((id: SoundId, opts?: PlayOptions) => {
    soundEngine.play(id, opts);
  }, []);

  const unlock = useCallback(() => soundEngine.unlock(), []);

  return { play, unlock, ready };
}

/**
 * Global delegated listener for UI sounds via `data-sound="..."` attributes
 * with sensible defaults for buttons, checkboxes, selects, sliders, and inputs.
 */
export function installGlobalSoundDelegation(): () => void {
  let downTime = 0;
  let downX = 0;
  let downTarget: HTMLElement | null = null;
  let lastSliderTick = 0;

  const unlockOnGesture = () => {
    void soundEngine.unlock();
  };

  const resolveControl = (target: EventTarget | null): HTMLElement | null => {
    if (!(target instanceof Element)) return null;
    const hit = target.closest(
      '[data-sound], button, a[href], input, select, textarea, [role="menuitem"], [role="tab"]'
    );
    return hit instanceof HTMLElement ? hit : null;
  };

  const onPointerDown = (e: PointerEvent) => {
    unlockOnGesture();
    const el = resolveControl(e.target);
    if (!el) return;

    downTime = performance.now();
    downX = e.clientX;
    downTarget = el;

    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') {
      soundEngine.play('disabled', { clientX: e.clientX, skipHaptic: true });
      return;
    }

    const attr = el.getAttribute('data-sound');
    if (attr === 'none') return;
    if (attr === 'primary') {
      soundEngine.play('primary_down', { clientX: e.clientX, skipHaptic: true });
      return;
    }
    if (attr === 'tab') {
      soundEngine.play('tab_switch', { clientX: e.clientX, skipHaptic: true });
      return;
    }
    if (attr && attr !== 'default') {
      soundEngine.play(attr as SoundId, { clientX: e.clientX, skipHaptic: true });
      return;
    }

    const isAmber = soundEngine.getTheme() === 'amber' || soundEngine.getTheme() === 'olive';
    if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'menuitem') {
      if (isAmber && (!attr || attr === 'default' || attr === 'primary' || attr === 'amber_beep')) {
        soundEngine.play('amber_beep', { clientX: e.clientX, skipHaptic: true });
        return;
      }
      const isPrimary = el.classList.contains('retro-btn--primary');
      soundEngine.play(isPrimary ? 'primary_down' : 'button_down', {
        clientX: e.clientX,
        skipHaptic: true,
      });
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    unlockOnGesture();
    if (!downTarget) return;
    const el = downTarget;
    downTarget = null;
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return;

    const attr = el.getAttribute('data-sound');
    if (attr === 'none') return;

    // Trigger press haptic on pointerup (valid user activation frame on Android Chrome)
    if (attr === 'tab') {
      soundEngine.triggerHapticFor('tab_switch');
      return;
    }
    if (attr === 'primary') {
      soundEngine.triggerHapticFor('primary_down');
    } else if (attr && attr !== 'default') {
      soundEngine.triggerHapticFor(attr as SoundId);
    } else {
      soundEngine.triggerHapticFor('button_down');
    }

    const elapsed = Math.max(20, performance.now() - downTime);
    const dist = Math.abs(e.clientX - downX);
    const velocity = Math.max(0.75, Math.min(1.3, 120 / elapsed + dist * 0.002));

    const isAmber = soundEngine.getTheme() === 'amber' || soundEngine.getTheme() === 'olive';
    if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'menuitem') {
      if (isAmber && (!attr || attr === 'default' || attr === 'primary' || attr === 'amber_beep')) {
        return;
      }
      const isPrimary = el.classList.contains('retro-btn--primary') || attr === 'primary';
      soundEngine.play(isPrimary ? 'primary_up' : 'button_up', {
        clientX: e.clientX,
        velocity,
        skipHaptic: true,
      });
    }
  };

  const onChange = (e: Event) => {
    const el = e.target;
    if (!(el instanceof HTMLElement)) return;
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      soundEngine.play(el.checked ? 'checkbox_on' : 'checkbox_off');
    } else if (el instanceof HTMLSelectElement) {
      soundEngine.play('tab_switch');
    }
  };

  const onInput = (e: Event) => {
    const el = e.target;
    const tickId: SoundId =
      soundEngine.getTheme() === 'amber' || soundEngine.getTheme() === 'olive' ? 'amber_tick' : 'slider_tick';
    const keyId: SoundId =
      soundEngine.getTheme() === 'amber' || soundEngine.getTheme() === 'olive' ? 'amber_tick' : 'key_tick';
    if (el instanceof HTMLInputElement && el.type === 'range') {
      const now = performance.now();
      if (now - lastSliderTick < 40) return;
      lastSliderTick = now;
      const min = Number(el.min) || 0;
      const max = Number(el.max) || 100;
      const val = Number(el.value) || 0;
      const norm = max > min ? (val - min) / (max - min) : 0.5;
      soundEngine.play(tickId, {
        pitchMultiplier: 0.8 + norm * 0.5,
        skipHaptic: true,
      });
    } else if (
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement
    ) {
      if (el.type !== 'checkbox' && el.type !== 'range' && el.type !== 'file') {
        soundEngine.play(keyId, { skipHaptic: true });
      }
    }
  };

  const onFocusIn = (e: FocusEvent) => {
    const el = e.target;
    if (
      el instanceof HTMLInputElement &&
      el.type !== 'checkbox' &&
      el.type !== 'range' &&
      el.type !== 'file'
    ) {
      soundEngine.play('input_focus', { skipHaptic: true });
    } else if (el instanceof HTMLTextAreaElement) {
      soundEngine.play('input_focus', { skipHaptic: true });
    }
  };

  const onKeyDown = () => {
    unlockOnGesture();
  };

  const onTouchUnlock = () => {
    unlockOnGesture();
  };

  document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  document.addEventListener('pointerup', onPointerUp, { capture: true, passive: true });
  document.addEventListener('touchstart', onTouchUnlock, { capture: true, passive: true });
  document.addEventListener('touchend', onTouchUnlock, { capture: true, passive: true });
  document.addEventListener('click', onTouchUnlock, { capture: true, passive: true });
  document.addEventListener('change', onChange, { passive: true });
  document.addEventListener('input', onInput, { passive: true });
  document.addEventListener('focusin', onFocusIn, { passive: true });
  document.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  return () => {
    document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    document.removeEventListener('pointerup', onPointerUp, { capture: true });
    document.removeEventListener('touchstart', onTouchUnlock, { capture: true });
    document.removeEventListener('touchend', onTouchUnlock, { capture: true });
    document.removeEventListener('click', onTouchUnlock, { capture: true });
    document.removeEventListener('change', onChange);
    document.removeEventListener('input', onInput);
    document.removeEventListener('focusin', onFocusIn);
    document.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
