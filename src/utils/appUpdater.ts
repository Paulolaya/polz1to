import { isNativeAndroid } from './nativeAndroid';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const DEFAULT_GITHUB_REPO = (import.meta.env.VITE_GITHUB_REPO || 'Paulolaya/polz1to').trim();
const AUTO_DOWNLOAD_KEY = 'corterapido_updater_auto_download_v1';

export interface InstalledAppInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
  isNative: boolean;
  repo: string;
}

export interface RemoteReleaseInfo {
  repo: string;
  tagName: string;
  versionCode: number;
  versionName: string;
  commitSha?: string;
  publishedAt?: string;
  notes: string;
  apkName: string;
  sizeBytes: number;
  sha256?: string;
  downloadUrl: string;
  releaseUrl: string;
  source: 'backend' | 'github';
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'needs-permission'
  | 'error';

export function getAutoDownloadPref(): boolean {
  try {
    const val = localStorage.getItem(AUTO_DOWNLOAD_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setAutoDownloadPref(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_DOWNLOAD_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export async function getInstalledAppInfo(): Promise<InstalledAppInfo> {
  const envCode = Number.parseInt(import.meta.env.VITE_APP_VERSION_CODE || '', 10);
  const fallbackCode = Number.isFinite(envCode) && envCode > 0 ? envCode : 0;
  const fallbackName = (import.meta.env.VITE_APP_VERSION_NAME || '1.0.0').trim();

  if (isNativeAndroid()) {
    const updater = window.Capacitor?.Plugins?.CorteRapidoUpdater;
    if (updater) {
      try {
        const info = await updater.getAppInfo();
        return {
          packageName: info.packageName || 'com.corterapido.editor',
          versionCode: Number(info.versionCode || fallbackCode),
          versionName: info.versionName || fallbackName,
          isNative: true,
          repo: DEFAULT_GITHUB_REPO,
        };
      } catch {
        // Fallback below
      }
    }
  }

  return {
    packageName: 'com.corterapido.editor',
    versionCode: fallbackCode,
    versionName: fallbackName,
    isNative: isNativeAndroid(),
    repo: DEFAULT_GITHUB_REPO,
  };
}

function parseVersionCodeFromTag(tag: string): number {
  const parts = tag.replace(/^v/i, '').split('.');
  const last = Number(parts[parts.length - 1]);
  return Number.isFinite(last) && last > 0 ? Math.floor(last) : 0;
}

export async function fetchLatestRelease(repo: string = DEFAULT_GITHUB_REPO): Promise<RemoteReleaseInfo> {
  let backendMessage = '';

  // 1. Prefer backend proxy (supports private GitHub repos seamlessly when GITHUB_TOKEN is set on server)
  if (API_BASE || !isNativeAndroid()) {
    try {
      const endpoint = `${API_BASE}/api/app-update/latest?repo=${encodeURIComponent(repo)}`;
      const res = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      });
      const data = (await res.json().catch(() => null)) as
        | (Partial<RemoteReleaseInfo> & { ok?: boolean; message?: string })
        | null;

      if (res.ok && data?.ok && data.downloadUrl) {
        const fullDownloadUrl = data.downloadUrl.startsWith('/')
          ? `${API_BASE}${data.downloadUrl}`
          : data.downloadUrl;
        return {
          repo: data.repo || repo,
          tagName: data.tagName || `v${data.versionName || '1.0.0'}`,
          versionCode: Number(data.versionCode || 0),
          versionName: data.versionName || '1.0.0',
          commitSha: data.commitSha,
          publishedAt: data.publishedAt,
          notes: data.notes || 'Mejoras y correcciones de CorteRápido.',
          apkName: data.apkName || 'CorteRapido.apk',
          sizeBytes: Number(data.sizeBytes || 0),
          sha256: data.sha256,
          downloadUrl: fullDownloadUrl,
          releaseUrl: data.releaseUrl || `https://github.com/${repo}/releases/latest`,
          source: 'backend',
        };
      }
      if (data?.message) {
        backendMessage = data.message;
      }
    } catch {
      // Try direct public GitHub Releases fallback below
    }
  }

  // 2. Direct public GitHub Releases fallback (works even if APK has no backend URL)
  try {
    const ghRes = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(12000),
    });
    if (ghRes.ok) {
      const release = (await ghRes.json()) as {
        tag_name?: string;
        name?: string;
        body?: string;
        published_at?: string;
        html_url?: string;
        assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
      };
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const apkAsset =
        assets.find((a) => (a.name || '').toLowerCase() === 'corterapido.apk') ||
        assets.find((a) => (a.name || '').toLowerCase().endsWith('.apk'));

      if (apkAsset?.browser_download_url) {
        let versionCode = parseVersionCodeFromTag(release.tag_name || '');
        let versionName = (release.tag_name || '1.0.0').replace(/^v/i, '');
        let notes = (release.body || release.name || '').trim();
        let sha256: string | undefined;
        let commitSha: string | undefined;
        let sizeBytes = Number(apkAsset.size || 0);

        const manifestAsset = assets.find((a) => (a.name || '').toLowerCase() === 'update-manifest.json');
        if (manifestAsset?.browser_download_url) {
          try {
            const mfRes = await fetch(manifestAsset.browser_download_url, {
              signal: AbortSignal.timeout(6000),
            });
            if (mfRes.ok) {
              const mf = (await mfRes.json()) as {
                versionCode?: number;
                versionName?: string;
                notes?: string;
                sha256?: string;
                sizeBytes?: number;
                commitSha?: string;
              };
              if (typeof mf.versionCode === 'number' && mf.versionCode > 0) versionCode = mf.versionCode;
              if (typeof mf.versionName === 'string' && mf.versionName.trim()) versionName = mf.versionName.trim();
              if (typeof mf.notes === 'string' && mf.notes.trim()) notes = mf.notes.trim();
              if (typeof mf.sha256 === 'string') sha256 = mf.sha256.trim().toLowerCase();
              if (typeof mf.commitSha === 'string') commitSha = mf.commitSha;
              if (typeof mf.sizeBytes === 'number' && mf.sizeBytes > 0) sizeBytes = mf.sizeBytes;
            }
          } catch {
            // Optional manifest
          }
        }

        return {
          repo,
          tagName: release.tag_name || `v${versionName}`,
          versionCode,
          versionName,
          commitSha,
          publishedAt: release.published_at,
          notes: notes || `Actualización v${versionName}`,
          apkName: apkAsset.name || 'CorteRapido.apk',
          sizeBytes,
          sha256,
          downloadUrl: apkAsset.browser_download_url,
          releaseUrl: release.html_url || `https://github.com/${repo}/releases/latest`,
          source: 'github',
        };
      }
    }
  } catch {
    // Throw helpful error below
  }

  throw new Error(
    backendMessage ||
      'No se encontró una versión disponible en GitHub. Verifica que hayas publicado una Release con el APK y que el servidor tenga GITHUB_TOKEN si el repo es privado.',
  );
}

export async function downloadUpdateApk(
  release: RemoteReleaseInfo,
  onProgress?: (progress: number, receivedBytes: number, totalBytes: number) => void,
): Promise<{
  path: string;
  sizeBytes: number;
  sha256Verified: boolean;
  savedToDownloads?: boolean;
  downloadsFilename?: string;
  downloadsUri?: string;
  downloadsMessage?: string;
}> {
  const updater = window.Capacitor?.Plugins?.CorteRapidoUpdater;
  if (!isNativeAndroid() || !updater) {
    throw new Error('La descarga e instalación directa solo funciona dentro del APK de Android.');
  }

  let listenerHandle: { remove: () => Promise<void> } | null = null;
  if (updater.addListener && onProgress) {
    try {
      listenerHandle = await updater.addListener('downloadProgress', (ev) => {
        onProgress(ev.progress || 0, ev.receivedBytes || 0, ev.totalBytes || 0);
      });
    } catch {
      listenerHandle = null;
    }
  }

  const versionTag = (release.versionName || 'update').replace(/[^0-9A-Za-z._-]/g, '');
  const versionedFilename = `CorteRapido-v${versionTag}.apk`;

  try {
    return await updater.downloadApk({
      url: release.downloadUrl,
      filename: versionedFilename,
      expectedSha256: release.sha256,
    });
  } finally {
    if (listenerHandle) {
      listenerHandle.remove().catch(() => {});
    }
  }
}

export async function openDeviceDownloads(): Promise<boolean> {
  const updater = window.Capacitor?.Plugins?.CorteRapidoUpdater;
  if (!isNativeAndroid() || !updater?.openDownloads) {
    return false;
  }
  try {
    await updater.openDownloads();
    return true;
  } catch {
    return false;
  }
}

export async function installDownloadedApk(
  apkPath: string,
): Promise<{ installed: boolean; needsPermission: boolean }> {
  const updater = window.Capacitor?.Plugins?.CorteRapidoUpdater;
  if (!isNativeAndroid() || !updater) {
    throw new Error('Abre la app en Android para instalar el APK.');
  }
  return updater.installApk({ path: apkPath });
}

export async function openExternalUrl(url: string): Promise<void> {
  const updater = window.Capacitor?.Plugins?.CorteRapidoUpdater;
  if (isNativeAndroid() && updater) {
    try {
      await updater.openUrl({ url });
      return;
    } catch {
      // ignore
    }
  }
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
