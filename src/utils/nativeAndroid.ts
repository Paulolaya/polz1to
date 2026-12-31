/**
 * Lightweight runtime bridge for Capacitor Android native plugins.
 * Works seamlessly in regular browsers / PWA (no-op fallback) and uses real
 * native Android APIs when packaged as a Capacitor APK.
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

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    Filesystem?: CapacitorFilesystemPlugin;
    Share?: CapacitorSharePlugin;
    StatusBar?: CapacitorStatusBarPlugin;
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
  return cleaned || `corterapido_${Date.now()}.bin`;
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

/**
 * Extracts the first HTTP(S) URL from text shared from apps like TikTok,
 * Facebook, Instagram, or X into CorteRápido on Android.
 */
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
