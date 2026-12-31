import { AutoTrackConfig, AutoTrackKeyframe, AutoTrackSensitivity } from '../types/editor';

/**
 * Samples evenly spaced frames from the video onto a small offscreen canvas,
 * combines frame-to-frame motion + edge/contrast salience + mild upper-center bias,
 * and applies bidirectional exponential smoothing so the virtual camera follows
 * the main subject smoothly without jitter or black edges.
 */
export async function analyzeVideoAutoTrack(
  videoUrl: string,
  duration: number,
  sensitivity: AutoTrackSensitivity = 'balanced',
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<AutoTrackKeyframe[]> {
  if (!videoUrl || !Number.isFinite(duration) || duration <= 0.1) {
    return [{ t: 0, x: 0.5, y: 0.48 }];
  }

  const W = 72;
  const H = 72;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [{ t: 0, x: 0.5, y: 0.48 }];

  const sampleCount = Math.max(8, Math.min(36, Math.round(duration * 2.2)));

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';
  video.src = videoUrl;

  const rawPoints: AutoTrackKeyframe[] = [];

  try {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('error', onErr);
        signal?.removeEventListener('abort', onAbort);
      };
      const onReady = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error('No se pudo leer el video para analizar el seguimiento.'));
      };
      const onAbort = () => {
        cleanup();
        reject(new DOMException('Análisis cancelado', 'AbortError'));
      };
      video.addEventListener('loadedmetadata', onReady);
      video.addEventListener('error', onErr);
      signal?.addEventListener('abort', onAbort);
    });

    let prevLuma: Float32Array | null = null;
    const totalPixels = W * H;

    for (let i = 0; i < sampleCount; i++) {
      if (signal?.aborted) throw new DOMException('Análisis cancelado', 'AbortError');
      const t = sampleCount === 1 ? 0 : (duration * i) / (sampleCount - 1);
      const safeT = Math.min(Math.max(0, t), Math.max(0, duration - 0.04));

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          video.removeEventListener('seeked', finish);
          video.removeEventListener('error', finish);
          resolve();
        };
        const timer = window.setTimeout(finish, 900);
        video.addEventListener('seeked', () => {
          window.clearTimeout(timer);
          finish();
        }, { once: true });
        video.addEventListener('error', () => {
          window.clearTimeout(timer);
          finish();
        }, { once: true });
        video.currentTime = safeT;
      });

      try {
        ctx.drawImage(video, 0, 0, W, H);
      } catch {
        break;
      }

      const data = ctx.getImageData(0, 0, W, H).data;
      const luma = new Float32Array(totalPixels);
      for (let p = 0; p < totalPixels; p++) {
        const idx = p * 4;
        luma[p] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      }

      let sumW = 0;
      let sumX = 0;
      let sumY = 0;

      for (let y = 2; y < H - 2; y++) {
        const ny = y / (H - 1);
        // Gentle upper-middle human subject prior
        const centerYPrior = 1 - 0.35 * Math.abs(ny - 0.44);
        for (let x = 2; x < W - 2; x++) {
          const p = y * W + x;
          const idx = p * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          // Spatial edge magnitude (Sobel-lite)
          const gx = Math.abs(luma[p + 1] - luma[p - 1]);
          const gy = Math.abs(luma[p + W] - luma[p - W]);
          const edge = (gx + gy) / 255;

          // Temporal motion delta
          const motion = prevLuma ? Math.abs(luma[p] - prevLuma[p]) / 255 : 0;

          // Mild skin/warm subject hint (helps keep speakers & faces centered)
          const skinHint = r > 90 && g > 40 && b > 20 && r > g && r > b && r - g > 14 ? 0.55 : 0;

          // Combined salience weight
          const rawWeight = motion * 3.8 + edge * 1.15 + skinHint;
          if (rawWeight < 0.22) continue;

          const nx = x / (W - 1);
          const weight = rawWeight * centerYPrior;
          sumW += weight;
          sumX += nx * weight;
          sumY += ny * weight;
        }
      }

      prevLuma = luma;

      if (sumW > 12) {
        rawPoints.push({
          t: safeT,
          x: Math.max(0.08, Math.min(0.92, sumX / sumW)),
          y: Math.max(0.1, Math.min(0.9, sumY / sumW)),
        });
      } else {
        const fallback = rawPoints[rawPoints.length - 1] || { t: safeT, x: 0.5, y: 0.48 };
        rawPoints.push({ t: safeT, x: fallback.x, y: fallback.y });
      }

      onProgress?.(Math.min(1, (i + 1) / sampleCount));
    }
  } finally {
    video.removeAttribute('src');
    video.load();
  }

  if (rawPoints.length === 0) {
    return [{ t: 0, x: 0.5, y: 0.48 }];
  }

  return smoothKeyframes(rawPoints, sensitivity);
}

export function smoothKeyframes(
  points: AutoTrackKeyframe[],
  sensitivity: AutoTrackSensitivity,
): AutoTrackKeyframe[] {
  if (points.length <= 2) return points;
  const alpha = sensitivity === 'fast' ? 0.52 : sensitivity === 'balanced' ? 0.3 : 0.16;

  // Forward pass
  const fwd = points.map((p) => ({ ...p }));
  for (let i = 1; i < fwd.length; i++) {
    fwd[i].x = fwd[i - 1].x * (1 - alpha) + fwd[i].x * alpha;
    fwd[i].y = fwd[i - 1].y * (1 - alpha) + fwd[i].y * alpha;
  }

  // Backward pass for zero phase lag
  const out = fwd.map((p) => ({ ...p }));
  for (let i = out.length - 2; i >= 0; i--) {
    out[i].x = out[i + 1].x * (1 - alpha) + out[i].x * alpha;
    out[i].y = out[i + 1].y * (1 - alpha) + out[i].y * alpha;
  }
  return out;
}

/**
 * Returns the clamped pan shift (in pixels relative to canvas center) so the
 * video always fills the target format with zero black bars when auto-tracking.
 */
export function computeAutoTrackPixelOffset(
  autoTrack: AutoTrackConfig | undefined,
  currentTime: number,
  drawWidth: number,
  drawHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): { offsetX: number; offsetY: number } {
  if (!autoTrack?.enabled || !autoTrack.keyframes.length) {
    return { offsetX: 0, offsetY: 0 };
  }

  const kfs = autoTrack.keyframes;
  let targetX = kfs[0].x;
  let targetY = kfs[0].y;

  if (currentTime >= kfs[kfs.length - 1].t) {
    targetX = kfs[kfs.length - 1].x;
    targetY = kfs[kfs.length - 1].y;
  } else if (currentTime > kfs[0].t) {
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i];
      const b = kfs[i + 1];
      if (currentTime >= a.t && currentTime <= b.t) {
        const span = Math.max(0.0001, b.t - a.t);
        const u = (currentTime - a.t) / span;
        // Smoothstep easing for ultra-fluid camera motion
        const s = u * u * (3 - 2 * u);
        targetX = a.x + (b.x - a.x) * s;
        targetY = a.y + (b.y - a.y) * s;
        break;
      }
    }
  }

  const maxShiftX = Math.max(0, (drawWidth - canvasWidth) / 2);
  const maxShiftY = Math.max(0, (drawHeight - canvasHeight) / 2);

  const desiredX = (0.5 - targetX) * drawWidth;
  const desiredY = (0.5 - targetY) * drawHeight;

  return {
    offsetX: Math.max(-maxShiftX, Math.min(maxShiftX, desiredX)),
    offsetY: Math.max(-maxShiftY, Math.min(maxShiftY, desiredY)),
  };
}
