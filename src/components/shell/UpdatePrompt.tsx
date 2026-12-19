import React, { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Badge, Button, Dialog, ProgressBar } from '../../ui';
import {
  addUpdateProgressListener,
  canInstallPackages,
  checkForAndroidUpdate,
  downloadAndInstallUpdate,
  installCachedUpdate,
  isNativeAndroidUpdater,
  openInstallPermissionSettings,
  type AvailableAndroidUpdate,
  type UpdateProgressEvent,
} from '../../lib/appUpdater';

const DISMISS_SESSION_KEY = 'habitat_updater_dismissed_version_v1';
const INITIAL_CHECK_DELAY_MS = 1_500;
const MAX_NOTE_LINES = 8;

type PromptPhase =
  | 'idle'
  | 'downloading'
  | 'installing'
  | 'permission_required'
  | 'error';

function formatMegabytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDismissedVersion(): string | null {
  try {
    return sessionStorage.getItem(DISMISS_SESSION_KEY);
  } catch {
    return null;
  }
}

function setDismissedVersion(version: string): void {
  try {
    sessionStorage.setItem(DISMISS_SESSION_KEY, version);
  } catch {
    // Ignore storage errors
  }
}

function trimReleaseNotes(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  const lines = cleaned.split(/\r?\n/);
  if (lines.length <= MAX_NOTE_LINES) return cleaned;
  return `${lines.slice(0, MAX_NOTE_LINES).join('\n')}\n…`;
}

export const UpdatePrompt: React.FC = () => {
  const [update, setUpdate] = useState<AvailableAndroidUpdate | null>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<PromptPhase>('idle');
  const [percent, setPercent] = useState<number>(0);
  const [downloadedBytes, setDownloadedBytes] = useState<number>(0);
  const [totalBytes, setTotalBytes] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [waitingForPermission, setWaitingForPermission] = useState(false);

  const waitingForPermissionRef = useRef(false);
  const checkInFlightRef = useRef(false);

  useEffect(() => {
    waitingForPermissionRef.current = waitingForPermission;
  }, [waitingForPermission]);

  const runCheck = useCallback(async (opts?: { force?: boolean }) => {
    if (!isNativeAndroidUpdater() || checkInFlightRef.current) return;
    checkInFlightRef.current = true;
    try {
      const available = await checkForAndroidUpdate(opts);
      if (!available) return;
      if (getDismissedVersion() === available.version) return;
      setUpdate(available);
      setTotalBytes((prev) => (prev > 0 ? prev : available.apkSizeBytes));
      setOpen(true);
    } finally {
      checkInFlightRef.current = false;
    }
  }, []);

  const resumeCachedInstallIfAllowed = useCallback(async () => {
    if (!isNativeAndroidUpdater()) return;
    try {
      const allowed = await canInstallPackages();
      if (!allowed) return;
      setWaitingForPermission(false);
      setErrorMessage(null);
      setPhase('installing');
      const res = await installCachedUpdate();
      if (res.status === 'permission_required') {
        setWaitingForPermission(true);
        setPhase('permission_required');
      }
    } catch (err) {
      setPhase('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to launch update installer.'
      );
    }
  }, []);

  useEffect(() => {
    if (!isNativeAndroidUpdater()) return;
    let active = true;

    const progressListenerPromise = addUpdateProgressListener(
      (event: UpdateProgressEvent) => {
        if (!active) return;
        if (event.phase === 'downloading') {
          setPhase('downloading');
          setErrorMessage(null);
          if (typeof event.percent === 'number' && Number.isFinite(event.percent)) {
            setPercent(Math.max(0, Math.min(100, Math.round(event.percent))));
          }
          if (typeof event.downloadedBytes === 'number' && Number.isFinite(event.downloadedBytes)) {
            setDownloadedBytes(event.downloadedBytes);
          }
          if (typeof event.totalBytes === 'number' && event.totalBytes > 0) {
            setTotalBytes(event.totalBytes);
          }
          return;
        }
        if (event.phase === 'installing') {
          setWaitingForPermission(false);
          setPhase('installing');
          setErrorMessage(null);
          setPercent(100);
          return;
        }
        if (event.phase === 'permission_required') {
          setWaitingForPermission(true);
          setPhase('permission_required');
          setErrorMessage(null);
          return;
        }
        if (event.phase === 'error') {
          setPhase('error');
          setErrorMessage(event.message || 'Download failed. Please try again.');
        }
      }
    ).catch(() => null);

    const delayTimer = window.setTimeout(() => {
      if (active) void runCheck({ force: true });
    }, INITIAL_CHECK_DELAY_MS);

    const stateListenerPromise = CapApp.addListener(
      'appStateChange',
      ({ isActive }) => {
        if (!active || !isActive) return;
        if (waitingForPermissionRef.current) {
          void resumeCachedInstallIfAllowed();
          return;
        }
        void runCheck();
      }
    ).catch(() => null);

    return () => {
      active = false;
      window.clearTimeout(delayTimer);
      void progressListenerPromise.then((handle) => handle?.remove?.());
      void stateListenerPromise.then((handle) => handle?.remove?.());
    };
  }, [resumeCachedInstallIfAllowed, runCheck]);

  if (!isNativeAndroidUpdater() || !open || !update) return null;

  const isDownloading = phase === 'downloading';
  const isInstalling = phase === 'installing';
  const needsPermission = phase === 'permission_required';
  const hasError = phase === 'error';
  const displayNotes = trimReleaseNotes(update.notes);
  const displayTotalBytes = totalBytes > 0 ? totalBytes : update.apkSizeBytes;

  const handleDismiss = () => {
    setDismissedVersion(update.version);
    setWaitingForPermission(false);
    setOpen(false);
  };

  const handleUpdateNow = async () => {
    setErrorMessage(null);
    setPercent(0);
    setDownloadedBytes(0);
    setTotalBytes(update.apkSizeBytes);
    setPhase('downloading');
    try {
      const result = await downloadAndInstallUpdate({
        url: update.apkUrl,
        versionName: update.version,
      });
      if (result.status === 'permission_required') {
        setWaitingForPermission(true);
        setPhase('permission_required');
      } else {
        setWaitingForPermission(false);
        setPhase('installing');
        setPercent(100);
      }
    } catch (err) {
      setPhase('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Download failed. Please try again.'
      );
    }
  };

  const handleAllowInstall = async () => {
    setWaitingForPermission(true);
    setPhase('permission_required');
    try {
      await openInstallPermissionSettings();
    } catch (err) {
      setPhase('error');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not open install permission settings.'
      );
    }
  };

  return (
    <Dialog
      open={open}
      title="Update Available"
      onClose={handleDismiss}
      footer={
        <>
          <Button onClick={handleDismiss} disabled={isInstalling}>
            Later
          </Button>
          {needsPermission ? (
            <Button variant="primary" onClick={() => void handleAllowInstall()}>
              Allow Install
            </Button>
          ) : hasError ? (
            <Button variant="primary" onClick={() => void handleUpdateNow()}>
              Retry
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={isDownloading || isInstalling}
              disabled={isDownloading || isInstalling}
              onClick={() => void handleUpdateNow()}
            >
              {isInstalling
                ? 'Installing…'
                : isDownloading
                  ? 'Downloading…'
                  : 'Update Now'}
            </Button>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 'var(--sp-2)',
          }}
        >
          <Badge tone="accent">
            v{update.installedVersion} → v{update.version}
          </Badge>
          {displayTotalBytes > 0 && (
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 'var(--fs-xs)',
                color: 'var(--text-muted)',
              }}
            >
              {formatMegabytes(displayTotalBytes)}
            </span>
          )}
        </div>

        {displayNotes && (
          <div
            style={{
              maxHeight: '140px',
              overflowY: 'auto',
              padding: 'var(--sp-2)',
              background: 'var(--bg-well)',
              border: '1px solid var(--border-shadow)',
              fontFamily: 'var(--font-ui)',
              fontSize: 'var(--fs-xs)',
              color: 'var(--text-primary)',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.45,
            }}
          >
            {displayNotes}
          </div>
        )}

        {(isDownloading || isInstalling) && (
          <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
            <ProgressBar
              value={isInstalling ? 100 : percent}
              max={100}
              label="Update download progress"
            />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontFamily: 'var(--font-mono)',
                fontSize: 'var(--fs-xs)',
                color: 'var(--text-muted)',
              }}
            >
              <span>{isInstalling ? 'Opening installer…' : `${percent}%`}</span>
              {displayTotalBytes > 0 && (
                <span>
                  {formatMegabytes(isInstalling ? displayTotalBytes : downloadedBytes)} /{' '}
                  {formatMegabytes(displayTotalBytes)}
                </span>
              )}
            </div>
          </div>
        )}

        {needsPermission && (
          <div
            style={{
              padding: 'var(--sp-2)',
              background: 'var(--bg-well)',
              border: '1px solid var(--border-shadow)',
              fontFamily: 'var(--font-ui)',
              fontSize: 'var(--fs-xs)',
              color: 'var(--text-primary)',
            }}
          >
            Allow HABITAT.EXE to install unknown apps in Android Settings. The installer will start automatically when you return.
          </div>
        )}

        {hasError && errorMessage && (
          <div
            role="alert"
            style={{
              padding: 'var(--sp-2)',
              background: 'var(--bg-well)',
              border: '1px solid var(--danger-red)',
              fontFamily: 'var(--font-ui)',
              fontSize: 'var(--fs-xs)',
              color: 'var(--danger-red)',
            }}
          >
            {errorMessage}
          </div>
        )}
      </div>
    </Dialog>
  );
};
