import React, { useEffect, useState } from 'react';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { RetroInput } from '../components/retro/RetroInput';
import { PixelIcon } from '../components/icons/PixelIcon';
import {
  isEmulatorActive,
  isFirebaseConfigured,
  signInEmulatorAccount,
  signInWithGoogle,
} from '../lib/firebase';
import { readPendingInviteCode } from '../lib/socialInvite';
import { useHabitatStore } from '../store/useHabitatStore';

/**
 * Single retro dialog window shown on first launch / signed-out state.
 * Handles Google Sign-In (popup on desktop, redirect fallback on mobile/blocked),
 * emulator sign-in when running against localhost Firebase Emulator,
 * and allows Local Offline Preview when Firebase .env keys have not been added yet.
 */
export const LoginDialog: React.FC = () => {
  const { setUser, pushToast } = useHabitatStore();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emuEmail, setEmuEmail] = useState('test@habitat.local');
  const [emuPassword, setEmuPassword] = useState('habitat-test-123');
  const [inviteBanner, setInviteBanner] = useState<{
    displayName: string;
    handle: string;
  } | null>(null);
  const configured = isFirebaseConfigured();
  const emulator = isEmulatorActive();

  useEffect(() => {
    const code = readPendingInviteCode();
    if (!code || !configured) return;
    let active = true;
    void import('../lib/socialGraph')
      .then(({ lookupInviteLink }) => lookupInviteLink(code))
      .then((res) => {
        if (active && res) {
          setInviteBanner({
            displayName: res.invite.displayName,
            handle: res.invite.handle,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [configured]);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const fbUser = await signInWithGoogle();
      if (fbUser) {
        try {
          localStorage.removeItem('habitat_exe_preview_session');
        } catch {
          // Ignore storage errors
        }
        setUser({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          providerId: fbUser.providerData?.[0]?.providerId ?? 'google.com',
          isPreview: false,
        });
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (
        /^sign-in cancelled\.?$/i.test(msg) ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        return;
      }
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
      title: 'Offline Mode Active',
      message: configured
        ? 'Habits are stored locally on this device. Sign in anytime from Settings to sync.'
        : 'Changes are saved in local storage until Firebase .env is configured.',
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
                Sign in with Google to sync across devices.
              </p>
            </div>
          </div>

          {inviteBanner && (
            <div
              className="retro-well"
              style={{ marginBottom: 12, fontSize: 12, lineHeight: 1.45 }}
            >
              <strong>{inviteBanner.displayName}</strong> ({inviteBanner.handle}) invited you
              to HABITAT.EXE — sign in with Google to connect as verified friends.
            </div>
          )}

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

            {emulator && (
              <div
                className="retro-well"
                style={{
                  display: 'grid',
                  gap: 8,
                  marginTop: 6,
                  padding: 8,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  Firebase Emulator Test Sign-In (localhost only)
                </div>
                <RetroInput
                  aria-label="Emulator email"
                  type="email"
                  value={emuEmail}
                  onChange={(e) => setEmuEmail(e.target.value)}
                />
                <RetroInput
                  aria-label="Emulator password"
                  type="password"
                  value={emuPassword}
                  onChange={(e) => setEmuPassword(e.target.value)}
                />
                <RetroButton
                  variant="primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      await signInEmulatorAccount(emuEmail.trim(), emuPassword);
                    } catch (err: unknown) {
                      const msg =
                        err instanceof Error ? err.message : 'Emulator sign-in failed.';
                      setErrorMsg(msg);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Sign in Emulator Account
                </RetroButton>
              </div>
            )}

            <RetroButton onClick={handlePreviewSignIn} disabled={busy}>
              <PixelIcon name="floppy" size={16} />
              <span>
                {configured ? 'Continue Offline (Local Mode)' : 'Enter Local Offline Preview'}
              </span>
            </RetroButton>
          </div>
        </Window>
      </div>
    </div>
  );
};
