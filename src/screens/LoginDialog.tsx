import React, { useState } from 'react';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { PixelIcon } from '../components/icons/PixelIcon';
import { isFirebaseConfigured, signInWithGoogle } from '../lib/firebase';
import { useHabitatStore } from '../store/useHabitatStore';

/**
 * Single retro dialog window shown on first launch / signed-out state.
 * Handles Google Sign-In (popup on desktop, redirect fallback on mobile/blocked),
 * and allows Local Offline Preview when Firebase .env keys have not been added yet.
 */
export const LoginDialog: React.FC = () => {
  const { setUser, pushToast } = useHabitatStore();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const configured = isFirebaseConfigured();

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setErrorMsg(msg);
      pushToast({
        title: 'Sign-In Error',
        message: msg,
        kind: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewSignIn = () => {
    try {
      localStorage.setItem('habitat_exe_preview_session', '1');
    } catch {
      // Ignore storage errors
    }
    setUser({
      uid: 'local-preview',
      email: 'visitor@habitat.local',
      displayName: 'Local Visitor',
      isPreview: true,
    });
    pushToast({
      title: 'Offline Preview Active',
      message: 'Changes are saved in browser storage until Firebase .env is configured.',
    });
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div style={{ width: '100%', maxWidth: 420 }}>
        <Window title="Welcome to HABITAT.EXE" icon="key">
          <div className="retro-dialog-row" style={{ marginBottom: 14 }}>
            <PixelIcon name="computer" size={32} />
            <div>
              <h1 className="retro-h2" style={{ marginBottom: 4 }}>
                Sign in to HABITAT.EXE
              </h1>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                Nobody else is online. Sign in with Google to synchronize your
                habits across devices and keep an offline copy in this terminal.
              </p>
            </div>
          </div>

          {!configured && (
            <div
              className="retro-well"
              style={{ marginBottom: 12, fontSize: 12, lineHeight: 1.45 }}
            >
              <strong>Firebase keys not detected in .env.</strong> Copy{' '}
              <code>.env.example</code> to <code>.env</code> and add your
              Firebase Web App credentials to enable Google Sign-In and cloud
              sync.
            </div>
          )}

          {errorMsg && (
            <div
              className="retro-sunken"
              role="alert"
              style={{
                marginBottom: 12,
                color: 'var(--danger-red)',
                fontSize: 13,
              }}
            >
              {errorMsg}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <RetroButton
              variant="primary"
              onClick={handleGoogleSignIn}
              disabled={busy || !configured}
            >
              <PixelIcon name="key" size={16} />
              <span>{busy ? 'Connecting...' : 'Sign in with Google'}</span>
            </RetroButton>

            {!configured && (
              <RetroButton onClick={handlePreviewSignIn}>
                <PixelIcon name="floppy" size={16} />
                <span>Enter Local Offline Preview</span>
              </RetroButton>
            )}
          </div>
        </Window>
      </div>
    </div>
  );
};
