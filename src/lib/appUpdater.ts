import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export const GITHUB_RELEASES_LATEST_URL =
  'https://api.github.com/repos/Atharv903/habitat-exe/releases/latest';
const CHECK_THROTTLE_KEY = 'habitat_updater_last_check_at_v1';
const CHECK_THROTTLE_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8_000;

export type UpdateProgressPhase =
  | 'downloading'
  | 'installing'
  | 'permission_required'
  | 'error';

export interface UpdateProgressEvent {
  phase: UpdateProgressPhase;
  percent?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
}

export interface InstalledAppVersion {
  versionName: string;
  versionCode: number;
}

export interface DownloadAndInstallResult {
  status: 'installing' | 'permission_required';
  fileReady?: boolean;
}

export interface AvailableAndroidUpdate {
  version: string;
  tagName: string;
  installedVersion: string;
  title: string;
  notes: string;
  apkUrl: string;
  apkName: string;
  apkSizeBytes: number;
  publishedAt: string | null;
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

interface AppUpdaterNativePlugin {
  getInstalledVersion(): Promise<InstalledAppVersion>;
  canInstallPackages(): Promise<{ allowed: boolean }>;
  openInstallPermissionSettings(): Promise<void>;
  downloadAndInstall(opts: {
    url: string;
    versionName: string;
  }): Promise<DownloadAndInstallResult>;
  installCachedUpdate(): Promise<{ status: 'installing' | 'permission_required' }>;
  clearCachedUpdate(): Promise<void>;
  addListener(
    eventName: 'updateProgress',
    listenerFunc: (event: UpdateProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterNativePlugin>('AppUpdater');

export function isNativeAndroidUpdater(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function normalizeVersionTag(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

/**
 * Compares two semver-like strings (e.g. "v1.1.7" vs "1.1.6").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const cleanA = normalizeVersionTag(a);
  const cleanB = normalizeVersionTag(b);

  const [coreA, preA = ''] = cleanA.split('-', 2);
  const [coreB, preB = ''] = cleanB.split('-', 2);

  const partsA = coreA
    .split('.')
    .map((p) => Number.parseInt(p.replace(/[^0-9].*$/, ''), 10) || 0);
  const partsB = coreB
    .split('.')
    .map((p) => Number.parseInt(p.replace(/[^0-9].*$/, ''), 10) || 0);

  const len = Math.max(partsA.length, partsB.length, 3);
  for (let i = 0; i < len; i++) {
    const na = partsA[i] ?? 0;
    const nb = partsB[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }

  if (preA && !preB) return -1;
  if (!preA && preB) return 1;
  if (preA && preB && preA !== preB) {
    return preA > preB ? 1 : -1;
  }
  return 0;
}

function selectApkAsset(assets: GitHubReleaseAsset[] | undefined): GitHubReleaseAsset | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const apkAssets = assets.filter(
    (a) =>
      typeof a.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a.browser_download_url === 'string' &&
      a.browser_download_url.startsWith('https://')
  );
  if (apkAssets.length === 0) return null;
  const debugBuild = apkAssets.find((a) =>
    a.name!.toLowerCase().endsWith('-debug.apk')
  );
  return debugBuild ?? apkAssets[0];
}

function isCheckThrottled(): boolean {
  try {
    const raw = localStorage.getItem(CHECK_THROTTLE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || ts <= 0) return false;
    return Date.now() - ts < CHECK_THROTTLE_MS;
  } catch {
    return false;
  }
}

function recordCheckTimestamp(): void {
  try {
    localStorage.setItem(CHECK_THROTTLE_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
}

export async function getInstalledVersion(): Promise<InstalledAppVersion> {
  return AppUpdater.getInstalledVersion();
}

export async function canInstallPackages(): Promise<boolean> {
  if (!isNativeAndroidUpdater()) return false;
  const res = await AppUpdater.canInstallPackages();
  return Boolean(res.allowed);
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (!isNativeAndroidUpdater()) return;
  await AppUpdater.openInstallPermissionSettings();
}

export async function downloadAndInstallUpdate(opts: {
  url: string;
  versionName: string;
}): Promise<DownloadAndInstallResult> {
  return AppUpdater.downloadAndInstall(opts);
}

export async function installCachedUpdate(): Promise<{
  status: 'installing' | 'permission_required';
}> {
  return AppUpdater.installCachedUpdate();
}

export async function clearCachedUpdate(): Promise<void> {
  if (!isNativeAndroidUpdater()) return;
  await AppUpdater.clearCachedUpdate();
}

export function addUpdateProgressListener(
  listener: (event: UpdateProgressEvent) => void
): Promise<PluginListenerHandle> {
  return AppUpdater.addListener('updateProgress', listener);
}

export async function checkForAndroidUpdate(opts?: {
  force?: boolean;
}): Promise<AvailableAndroidUpdate | null> {
  if (!isNativeAndroidUpdater()) return null;
  if (!opts?.force && isCheckThrottled()) return null;

  recordCheckTimestamp();

  let installed: InstalledAppVersion;
  try {
    installed = await AppUpdater.getInstalledVersion();
  } catch {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(GITHUB_RELEASES_LATEST_URL, {
      method: 'GET',
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const release = (await res.json()) as GitHubReleaseResponse;
    if (release.draft || release.prerelease) return null;

    const tagName = typeof release.tag_name === 'string' ? release.tag_name.trim() : '';
    if (!tagName) return null;

    if (compareSemver(tagName, installed.versionName) <= 0) {
      return null;
    }

    const asset = selectApkAsset(release.assets);
    if (!asset?.browser_download_url || !asset.name) {
      return null;
    }

    return {
      version: normalizeVersionTag(tagName),
      tagName,
      installedVersion: normalizeVersionTag(installed.versionName),
      title: release.name?.trim() || `HABITAT.EXE ${tagName}`,
      notes: typeof release.body === 'string' ? release.body.trim() : '',
      apkUrl: asset.browser_download_url,
      apkName: asset.name,
      apkSizeBytes: typeof asset.size === 'number' && Number.isFinite(asset.size) ? asset.size : 0,
      publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
