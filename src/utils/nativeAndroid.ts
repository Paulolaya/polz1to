/**
 * Lightweight runtime bridge for Capacitor Android native plugins.
 * Works seamlessly in regular browsers / PWA (fallback) and uses real native
 * Android APIs (MediaStore gallery saving, Share sheet, StatusBar) inside the APK.
 */

interface CapacitorFilesystemPlugin {
  writeFile(options: {
    path: string;
    data: string;
    directory: 'CACHE' | 'DOCUMENTS' | 'DATA' | 'EXTERNAL';
    recursive?: boolean;
  }): Promise<{ uri: string }>;
}

interface CapacitorSharePlugin {
  share(options: {
    title?: string;
    text?: string;
    url?: string;
    files?: string[];
    dialogTitle?: string;
  }): Promise<unknown>;
}

interface CapacitorStatusBarPlugin {
  setBackgroundColor(options: { color: string }): Promise<void>;
  setStyle(options: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }): Promise<void>;
}

interface CorteRapidoGalleryPlugin {
  saveToGallery(options: {
    base64: string;
    filename: string;
    mimeType: string;
  }): Promise<{ saved: boolean; uri?: string; message?: string }>;
}

export interface CorteRapidoUpdaterPlugin {
  getAppInfo(): Promise<{ packageName: string; versionName: string; versionCode: number }>;
  downloadApk(options: {
    url: string;
    filename: string;
    expectedSha256?: string;
  }): Promise<{
    path: string;
    sizeBytes: number;
    sha256: string;
    sha256Verified: boolean;
    savedToDownloads?: boolean;
    downloadsFilename?: string;
    downloadsUri?: string;
    downloadsMessage?: string;
  }>;
  installApk(options: {
    path: string;
  }): Promise<{ installed: boolean; needsPermission: boolean }>;
  openDownloads?(): Promise<void>;
  openUrl(options: { url: string }): Promise<void>;
  addListener?(
    eventName: 'downloadProgress',
    cb: (data: { progress: number; receivedBytes: number; totalBytes: number }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    Filesystem?: CapacitorFilesystemPlugin;
    Share?: CapacitorSharePlugin;
    StatusBar?: CapacitorStatusBarPlugin;
    CorteRapidoGallery?: CorteRapidoGalleryPlugin;
    CorteRapidoUpdater?: CorteRapidoUpdaterPlugin;
  };
}

declare global {
  interface Window {
    Capacitor?: CapacitorBridge;
    __CORTERAPIDO_SHARED_URL__?: string;
  }
}

export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = window.Capacitor;
  if (!cap) return false;
  try {
    return Boolean(cap.isNativePlatform?.() && cap.getPlatform?.() === 'android');
  } catch {
    return false;
  }
}

export async function configureAndroidSystemBars(): Promise<void> {
  if (!isNativeAndroid()) return;
  const statusBar = window.Capacitor?.Plugins?.StatusBar;
  if (!statusBar) return;
  try {
    await statusBar.setBackgroundColor({ color: '#0B0C0F' });
    await statusBar.setStyle({ style: 'DARK' });
  } catch {
    // Plugin unavailable or ignored on older WebView
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(blob);
  });
}

function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || `corterapido_${Date.now()}.mp4`;
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Automatically saves exported video or image to the Android device Gallery
 * (via native MediaStore in the APK) or downloads it automatically on web/PWA.
 */
export async function saveExportToGalleryAuto(
  blob: Blob,
  filename: string,
): Promise<{ savedToGallery: boolean; message: string }> {
  const safeName = sanitizeFilename(filename);

  if (isNativeAndroid()) {
    const gallery = window.Capacitor?.Plugins?.CorteRapidoGallery;
    if (gallery) {
      try {
        const base64 = await blobToBase64(blob);
        const res = await gallery.saveToGallery({
          base64,
          filename: safeName,
          mimeType: blob.type || 'video/mp4',
        });
        if (res?.saved) {
          return {
            savedToGallery: true,
            message: 'Guardado automáticamente en tu galería (álbum CorteRápido).',
          };
        }
      } catch {
        // Fallback below
      }
    }

    // Secondary fallback inside older APK builds without gallery plugin
    const fs = window.Capacitor?.Plugins?.Filesystem;
    if (fs) {
      try {
        const base64 = await blobToBase64(blob);
        await fs.writeFile({
          path: safeName,
          data: base64,
          directory: 'DOCUMENTS',
          recursive: true,
        });
        return {
          savedToGallery: true,
          message: 'Guardado en Documentos. También puedes usar Compartir para enviarlo a tu galería.',
        };
      } catch {
        // ignore
      }
    }

    return {
      savedToGallery: false,
      message: 'Renderizado listo. Pulsa Compartir video para guardarlo o enviarlo.',
    };
  }

  // Web / PWA: trigger instant browser download
  triggerBrowserDownload(blob, safeName);
  return {
    savedToGallery: true,
    message: 'Descarga iniciada automáticamente en tu dispositivo.',
  };
}

/**
 * Opens native Share sheet (Capacitor Share on Android APK, Web Share API on
 * mobile browsers, or falls back to saving a copy).
 */
export async function shareExportedBlob(blob: Blob, filename: string): Promise<boolean> {
  const safeName = sanitizeFilename(filename);

  if (isNativeAndroid()) {
    const fs = window.Capacitor?.Plugins?.Filesystem;
    const share = window.Capacitor?.Plugins?.Share;
    if (fs && share) {
      try {
        const base64Data = await blobToBase64(blob);
        const written = await fs.writeFile({
          path: safeName,
          data: base64Data,
          directory: 'CACHE',
          recursive: true,
        });
        try {
          await share.share({
            title: safeName,
            files: [written.uri],
            dialogTitle: 'Compartir video',
          });
        } catch {
          await share.share({
            title: safeName,
            url: written.uri,
            dialogTitle: 'Compartir video',
          });
        }
        return true;
      } catch {
        return false;
      }
    }
  }

  // Web Share API Level 2 (supports files on Android Chrome / iOS Safari)
  try {
    const file = new File([blob], safeName, { type: blob.type || 'video/mp4' });
    const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
    if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      await nav.share({
        title: safeName,
        files: [file],
      });
      return true;
    }
  } catch {
    return false;
  }

  triggerBrowserDownload(blob, safeName);
  return true;
}

/**
 * Attempts to save and open the native Android share/save sheet when running
 * inside the Capacitor APK. Returns true if handled natively, false otherwise.
 */
export async function saveBlobOnNativeAndroid(blob: Blob, filename: string): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  const fs = window.Capacitor?.Plugins?.Filesystem;
  const share = window.Capacitor?.Plugins?.Share;
  if (!fs || !share) return false;

  try {
    const safeName = sanitizeFilename(filename);
    const base64Data = await blobToBase64(blob);
    const written = await fs.writeFile({
      path: safeName,
      data: base64Data,
      directory: 'CACHE',
      recursive: true,
    });
    try {
      await share.share({
        title: safeName,
        files: [written.uri],
        dialogTitle: 'Guardar o compartir archivo',
      });
    } catch {
      await share.share({
        title: safeName,
        url: written.uri,
        dialogTitle: 'Guardar o compartir archivo',
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function extractFirstUrl(rawText: string): string | null {
  const match = rawText.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0] : null;
}

export function listenForSharedLink(onUrl: (url: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const consumePending = () => {
    const pending = window.__CORTERAPIDO_SHARED_URL__;
    if (typeof pending === 'string' && pending.trim()) {
      window.__CORTERAPIDO_SHARED_URL__ = undefined;
      const found = extractFirstUrl(pending);
      if (found) onUrl(found);
    }
  };

  consumePending();

  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<string>).detail;
    if (typeof detail === 'string') {
      const found = extractFirstUrl(detail);
      if (found) {
        window.__CORTERAPIDO_SHARED_URL__ = undefined;
        onUrl(found);
      }
    }
  };

  window.addEventListener('corterapido:shared-url', handler);
  return () => {
    window.removeEventListener('corterapido:shared-url', handler);
  };
}
