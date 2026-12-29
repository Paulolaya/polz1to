import { DefaultPreferences, LogoConfig } from '../types/editor';

const PREFS_STORAGE_KEY = 'corterapido_defaults_v1';

let cachedDefaultLogoUrl: string | null = null;

/**
 * Generates a crisp, genuinely transparent PNG watermark logo on an offscreen canvas.
 * Used as the default logo upon first visit; users can upload any custom PNG and save it.
 */
export function generateDefaultTransparentLogoDataUrl(): string {
  if (cachedDefaultLogoUrl) return cachedDefaultLogoUrl;

  const canvas = document.createElement('canvas');
  canvas.width = 520;
  canvas.height = 148;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle drop shadow for contrast over bright or dark video frames
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;

  // Minimal rounded geometric emblem on the left (transparent interior stroke)
  const iconX = 24;
  const iconY = 26;
  const iconSize = 96;
  const r = 24;

  ctx.beginPath();
  ctx.roundRect(iconX, iconY, iconSize, iconSize, r);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.stroke();

  // Sharp play/cut triangle mark inside emblem
  ctx.beginPath();
  ctx.moveTo(iconX + 36, iconY + 28);
  ctx.lineTo(iconX + 74, iconY + 48);
  ctx.lineTo(iconX + 36, iconY + 68);
  ctx.closePath();
  ctx.fillStyle = '#3B82F6';
  ctx.fill();

  // Wordmark (clean white with crisp alpha background)
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('TU MARCA', 142, 66);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = '500 22px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText('LOGO PNG · EDITABLE', 144, 108);

  ctx.restore();

  cachedDefaultLogoUrl = canvas.toDataURL('image/png');
  return cachedDefaultLogoUrl;
}

export function getFactoryDefaultPreferences(): DefaultPreferences {
  return {
    aspectRatio: '9:16',
    autoFrameMode: 'cover',
    bgColor: '#000000',
    blurStrength: 22,
    logo: {
      enabled: true,
      dataUrl: generateDefaultTransparentLogoDataUrl(),
      name: 'logo-predeterminado.png',
      x: 0.5,
      y: 0.11,
      scale: 0.42,
      opacity: 0.92,
      rotation: 0,
      isDefault: true,
    },
  };
}

export function loadDefaultPreferences(): DefaultPreferences {
  const factory = getFactoryDefaultPreferences();
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return factory;
    const parsed = JSON.parse(raw) as Partial<DefaultPreferences>;
    if (!parsed || typeof parsed !== 'object') return factory;
    return {
      aspectRatio: parsed.aspectRatio || factory.aspectRatio,
      autoFrameMode: parsed.autoFrameMode || factory.autoFrameMode,
      bgColor: typeof parsed.bgColor === 'string' ? parsed.bgColor : factory.bgColor,
      blurStrength: typeof parsed.blurStrength === 'number' ? parsed.blurStrength : factory.blurStrength,
      logo: {
        ...factory.logo,
        ...(parsed.logo || {}),
        dataUrl:
          parsed.logo?.dataUrl && parsed.logo.dataUrl.startsWith('data:image/')
            ? parsed.logo.dataUrl
            : factory.logo.dataUrl,
      },
    };
  } catch {
    return factory;
  }
}

export function saveDefaultPreferences(prefs: DefaultPreferences): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'El logo PNG es muy pesado para guardarse como predeterminado local. Usa un archivo menor a 2 MB.',
    };
  }
}

export function clearDefaultPreferences(): DefaultPreferences {
  try {
    window.localStorage.removeItem(PREFS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return getFactoryDefaultPreferences();
}

export function preferencesToLogoConfig(prefs: DefaultPreferences): LogoConfig {
  return {
    ...prefs.logo,
    fullDuration: true,
    startSec: 0,
    endSec: 0,
  };
}
