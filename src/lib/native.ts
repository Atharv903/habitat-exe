import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Keyboard } from '@capacitor/keyboard';
import { soundEngine } from './audio/SoundEngine';
import {
  flushPendingNotificationActions,
  registerNativeNotificationActionHandlers,
  syncNativeHabitReminders,
} from './notifications';
import { drainOriginIslandPendingActions } from './originIsland';
import { useHabitatStore } from '../store/useHabitatStore';

let nativeInitialized = false;

/**
 * Initializes Android/Capacitor native shell integrations:
 * edge-to-edge black system bars, keyboard body state, background audio pause,
 * and hardware back-button routing (close dialog -> history back -> exit on /).
 */
export function initNativePlatform(): void {
  if (nativeInitialized || !Capacitor.isNativePlatform()) return;
  nativeInitialized = true;

  void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#000000' }).catch(() => {});
  void SplashScreen.hide({ fadeOutDuration: 220 }).catch(() => {});
  registerNativeNotificationActionHandlers();

  const handleDeepLinkUrl = (url: string) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'habitat:') return;
      const route = `/${parsed.host}${parsed.pathname}`.replace(/\/+$/, '') || '/';
      const mapped = route === '/today' ? '/' : route;
      window.history.pushState(null, '', mapped);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } catch {
      // Ignore malformed deep links
    }
  };

  void CapApp.getLaunchUrl()
    .then((res) => {
      if (res?.url) handleDeepLinkUrl(res.url);
    })
    .catch(() => {});

  void CapApp.addListener('appUrlOpen', ({ url }) => {
    handleDeepLinkUrl(url);
  }).catch(() => {});

  void Keyboard.addListener('keyboardWillShow', () => {
    document.documentElement.setAttribute('data-keyboard', 'open');
  }).catch(() => {});

  void Keyboard.addListener('keyboardWillHide', () => {
    document.documentElement.removeAttribute('data-keyboard');
  }).catch(() => {});

  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      soundEngine.resumeFromBackground();
      const st = useHabitatStore.getState();
      if (st.initialSyncReady && st.user) {
        void drainOriginIslandPendingActions();
        void flushPendingNotificationActions();
        void syncNativeHabitReminders(st.habits);
      }
    } else {
      soundEngine.pauseForBackground();
    }
  }).catch(() => {});

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    const store = useHabitatStore.getState();
    if (store.openDialogCount > 0) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      return;
    }
    const path = window.location.pathname;
    if (path !== '/' && path !== '/setup' && canGoBack) {
      window.history.back();
      return;
    }
    if (path !== '/' && path !== '/setup') {
      window.history.replaceState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    void CapApp.exitApp();
  }).catch(() => {});
}
