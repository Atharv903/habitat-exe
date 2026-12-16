import React from 'react';
import ReactDOM from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { initNativePlatform } from './lib/native';
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import '@fontsource/pixelify-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/ibm-plex-mono/700.css';
import '@fontsource/vt323/400.css';
import '@fontsource/tiny5/400.css';
import App from './App';
import './styles/tokens.css';
import './styles/themes.css';
import './styles/chrome.css';
import './styles/liminal.css';
import './styles/amber.css';
import './styles/tokens-v2.css';
import './styles/ui-v2.css';
import './styles/shell-v2.css';
import './styles/motion-v2.css';
import './styles/optics-glitch.css';
import './styles/responsive.css';

import { useHabitatStore } from './store/useHabitatStore';

// Pre-apply persisted theme & UI v2 attribute before first render to minimize CLS/flash
try {
  const uiPref = localStorage.getItem('habitat_ui_v2_pref_v1');
  const urlUi = new URLSearchParams(window.location.search).get('ui');
  const uiOn = urlUi === 'v1' ? false : urlUi === 'v2' ? true : uiPref !== '0';
  document.documentElement.setAttribute('data-ui-v2', uiOn ? 'on' : 'off');

  const raw =
    localStorage.getItem('habitat_optics_v1') ||
    localStorage.getItem('habitat_device_theme_v1:local-preview');
  if (raw) {
    const parsed = JSON.parse(raw) as { theme?: string };
    if (
      parsed.theme === 'teal' ||
      parsed.theme === 'terminal' ||
      parsed.theme === 'fluorescent' ||
      parsed.theme === 'amber' ||
      parsed.theme === 'olive'
    ) {
      document.documentElement.setAttribute('data-theme', parsed.theme);
    }
  }
} catch {
  // ignore
}

initNativePlatform();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if ('serviceWorker' in navigator && import.meta.env.PROD && !Capacitor.isNativePlatform()) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        const readWorkerVersion = (worker: ServiceWorker | null) => {
          if (!worker) return;
          const channel = new MessageChannel();
          channel.port1.onmessage = (ev) => {
            const ver = (ev.data as { version?: string } | undefined)?.version;
            if (ver) {
              useHabitatStore.getState().updateSyncReport({ swVersion: ver });
            }
          };
          worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
        };

        readWorkerVersion(reg.active || navigator.serviceWorker.controller);

        const promptWaiting = (worker: ServiceWorker | null) => {
          if (!worker) return;
          useHabitatStore.getState().setSwUpdateAvailable(true, () => {
            worker.postMessage({ type: 'SKIP_WAITING' });
          });
          useHabitatStore.getState().pushSyncEvent('info', 'New app version available');
        };

        if (reg.waiting) {
          promptWaiting(reg.waiting);
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              promptWaiting(reg.waiting || installing);
            }
            if (installing.state === 'activated') {
              readWorkerVersion(installing);
            }
          });
        });

        reg.update().catch((err: unknown) => {
          useHabitatStore
            .getState()
            .pushSyncEvent(
              'warn',
              `SW update check warning: ${err instanceof Error ? err.message : 'unknown'}`
            );
        });
      })
      .catch((err: unknown) => {
        useHabitatStore.getState().updateSyncReport({ swVersion: 'registration-error' });
        useHabitatStore
          .getState()
          .pushSyncEvent(
            'warn',
            `SW registration failed: ${err instanceof Error ? err.message : 'unknown'}`
          );
      });
  });
} else if ('serviceWorker' in navigator) {
  useHabitatStore.getState().updateSyncReport({ swVersion: 'dev-disabled' });
}
