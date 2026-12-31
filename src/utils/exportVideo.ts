import {
  CoverConfig,
  ExportOptions,
  ExtraAudioTrack,
  getPresetById,
  ImageExportOptions,
  LogoConfig,
  OriginalAudioConfig,
  TextLayer,
  VideoTransform,
} from '../types/editor';
import { renderCompositionFrame } from './canvasRenderer';

export interface ExportJobParams {
  videoUrl: string;
  videoDuration: number;
  trimStart: number;
  trimEnd: number;
  transform: VideoTransform;
  logo: LogoConfig;
  logoImage: HTMLImageElement | null;
  textLayers?: TextLayer[];
  originalAudio: OriginalAudioConfig;
  audioTracks: ExtraAudioTrack[];
  cover?: CoverConfig;
  options: ExportOptions;
  signal: AbortSignal;
  onProgress: (progress: number, statusLabel: string) => void;
}

export interface ExportJobResult {
  blob: Blob;
  extension: string;
  mimeType: string;
}

export function detectBestRecorderMime(): { mimeType: string; extension: string; label: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4', label: 'MP4 (H.264)' },
    { mimeType: 'video/mp4', extension: 'mp4', label: 'MP4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm', label: 'WebM (VP9 + Opus)' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm', label: 'WebM (VP8 + Opus)' },
    { mimeType: 'video/webm', extension: 'webm', label: 'WebM' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', extension: 'webm', label: 'WebM' };
}

function getExportDimensions(transform: VideoTransform, resolution: '720p' | '1080p'): { width: number; height: number } {
  const preset = getPresetById(transform.aspectRatio);
  const scale = resolution === '720p' ? 720 / 1080 : 1;
  // Ensure even dimensions for H.264 / VP9 compatibility
  const width = Math.max(2, Math.round((preset.width * scale) / 2) * 2);
  const height = Math.max(2, Math.round((preset.height * scale) / 2) * 2);
  return { width, height };
}

export async function exportComposedVideo(params: ExportJobParams): Promise<ExportJobResult> {
  const {
    videoUrl,
    trimStart,
    trimEnd,
    transform,
    logo,
    logoImage,
    textLayers = [],
    originalAudio,
    audioTracks,
    cover,
    options,
    signal,
    onProgress,
  } = params;

  const speed = Math.max(0.5, Math.min(2, transform.playbackSpeed || 1));
  const clipStart = Math.max(0, trimStart);
  const clipEnd = Math.max(clipStart + 0.1, trimEnd);
  const clipDuration = clipEnd - clipStart;
  const outputDuration = clipDuration / speed;
  const { width, height } = getExportDimensions(transform, options.resolution);
  const { mimeType, extension } = detectBestRecorderMime();

  onProgress(0.02, 'Preparando renderizado…');

  const exportVideo = document.createElement('video');
  exportVideo.src = videoUrl;
  exportVideo.crossOrigin = 'anonymous';
  exportVideo.playsInline = true;
  exportVideo.preload = 'auto';
  exportVideo.muted = false;
  exportVideo.playbackRate = speed;

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('No se pudo cargar el video para exportar. Si proviene de un enlace externo, verifica que permita CORS.'));
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException('Exportación cancelada', 'AbortError'));
    };
    const cleanup = () => {
      exportVideo.removeEventListener('loadedmetadata', onLoaded);
      exportVideo.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
    };
    exportVideo.addEventListener('loadedmetadata', onLoaded);
    exportVideo.addEventListener('error', onError);
    signal.addEventListener('abort', onAbort);
  });

  // Seek to clip start
  await new Promise<void>((resolve) => {
    if (Math.abs(exportVideo.currentTime - clipStart) < 0.04) {
      resolve();
      return;
    }
    const onSeeked = () => {
      exportVideo.removeEventListener('seeked', onSeeked);
      resolve();
    };
    exportVideo.addEventListener('seeked', onSeeked);
    exportVideo.currentTime = clipStart;
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('No se pudo inicializar el lienzo de exportación.');

  // Prepare audio mixing graph
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }
  const dest = audioCtx.createMediaStreamDestination();

  // Original video audio routed through GainNode
  const videoGain = audioCtx.createGain();
  videoGain.gain.value = originalAudio.muted ? 0 : originalAudio.volume;
  try {
    const mediaSource = audioCtx.createMediaElementSource(exportVideo);
    mediaSource.connect(videoGain);
    videoGain.connect(dest);
  } catch {
    // Fallback if browser disallows media element source capture
    exportVideo.muted = originalAudio.muted;
    exportVideo.volume = Math.min(1, Math.max(0, originalAudio.volume));
  }

  // Mix ALL additional / detached audio tracks with exact offsets, trims, loops, and fades
  const activeExtraNodes: AudioBufferSourceNode[] = [];
  const activeExtraGains: GainNode[] = [];
  let extraStarted = false;

  const scheduleAllAudioTracks = () => {
    if (extraStarted) return;
    extraStarted = true;
    const nowCtx = audioCtx.currentTime;

    for (const track of audioTracks) {
      if (track.muted) continue;
      const src = audioCtx.createBufferSource();
      src.buffer = track.buffer;
      const trimS = Math.max(0, track.trimStartSec);
      const trimE = Math.min(track.buffer.duration, track.trimEndSec || track.buffer.duration);
      const playableDur = Math.max(0.05, trimE - trimS);
      const gain = audioCtx.createGain();
      const relOffset = (track.offsetSec - clipStart) / speed;
      src.playbackRate.value = 1;

      if (relOffset >= 0) {
        if (relOffset > outputDuration) continue;
        if (track.loop) {
          src.loop = true;
          src.loopStart = trimS;
          src.loopEnd = trimE;
          src.start(nowCtx + relOffset, trimS);
        } else {
          src.start(nowCtx + relOffset, trimS, Math.min(playableDur, outputDuration - relOffset));
        }
        if (track.fadeInSec > 0) {
          gain.gain.setValueAtTime(0, nowCtx + relOffset);
          gain.gain.linearRampToValueAtTime(track.volume, nowCtx + relOffset + track.fadeInSec);
        } else {
          gain.gain.setValueAtTime(track.volume, nowCtx + relOffset);
        }
        const endPlayTime = track.loop
          ? nowCtx + outputDuration
          : nowCtx + relOffset + Math.min(playableDur, outputDuration - relOffset);
        if (track.fadeOutSec > 0 && endPlayTime - track.fadeOutSec > nowCtx + relOffset) {
          gain.gain.setValueAtTime(track.volume, endPlayTime - track.fadeOutSec);
          gain.gain.linearRampToValueAtTime(0, endPlayTime);
        }
      } else {
        const skipInto = -relOffset;
        if (track.loop) {
          const modOffset = skipInto % playableDur;
          src.loop = true;
          src.loopStart = trimS;
          src.loopEnd = trimE;
          src.start(nowCtx, trimS + modOffset);
        } else {
          if (skipInto >= playableDur) continue;
          const remain = playableDur - skipInto;
          src.start(nowCtx, trimS + skipInto, Math.min(remain, clipDuration));
        }
        gain.gain.setValueAtTime(track.volume, nowCtx);
      }

      src.connect(gain);
      gain.connect(dest);
      activeExtraNodes.push(src);
      activeExtraGains.push(gain);
    }
  };

  // Combine canvas video stream + mixed audio stream
  const canvasStream = canvas.captureStream(options.fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  for (const at of dest.stream.getAudioTracks()) {
    combinedTracks.push(at);
  }
  const combinedStream = new MediaStream(combinedTracks);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: Math.max(2_000_000, options.bitrateMbps * 1_000_000),
    audioBitsPerSecond: 192_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  // Pre-render first frame so stream starts clean
  renderCompositionFrame({
    ctx,
    canvasWidth: width,
    canvasHeight: height,
    video: exportVideo,
    logoImage,
    transform,
    logo,
    textLayers,
    currentTime: clipStart,
    duration: exportVideo.duration,
    showGuides: false,
  });

  let rafId = 0;
  let stopped = false;

  const cleanupResources = () => {
    if (rafId) cancelAnimationFrame(rafId);
    try {
      exportVideo.pause();
      exportVideo.removeAttribute('src');
      exportVideo.load();
    } catch {
      // ignore
    }
    try {
      for (const n of activeExtraNodes) {
        try { n.stop(); } catch { /* ignore */ }
        try { n.disconnect(); } catch { /* ignore */ }
      }
      for (const g of activeExtraGains) {
        try { g.disconnect(); } catch { /* ignore */ }
      }
      videoGain.disconnect();
      audioCtx.close().catch(() => {});
    } catch {
      // ignore
    }
    canvasStream.getTracks().forEach((t) => t.stop());
  };

  return await new Promise<ExportJobResult>((resolve, reject) => {
    const finishRecording = () => {
      if (stopped) return;
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      exportVideo.pause();
      for (const n of activeExtraNodes) {
        try { n.stop(); } catch { /* ignore */ }
      }
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };

    recorder.onstop = () => {
      cleanupResources();
      if (signal.aborted) {
        reject(new DOMException('Exportación cancelada', 'AbortError'));
        return;
      }
      onProgress(1, 'Listo para descargar');
      const blob = new Blob(chunks, { type: mimeType });
      resolve({ blob, extension, mimeType });
    };

    recorder.onerror = () => {
      cleanupResources();
      reject(new Error('Ocurrió un error al codificar el video.'));
    };

    signal.addEventListener(
      'abort',
      () => {
        finishRecording();
      },
      { once: true },
    );

    const drawLoop = () => {
      if (stopped) return;
      const t = exportVideo.currentTime;
      const elapsed = Math.max(0, t - clipStart);

      // Apply dynamic fade in / out for original audio
      if (!originalAudio.muted) {
        let g = originalAudio.volume;
        if (originalAudio.fadeInSec > 0 && elapsed < originalAudio.fadeInSec) {
          g *= elapsed / originalAudio.fadeInSec;
        }
        const remaining = clipEnd - t;
        if (originalAudio.fadeOutSec > 0 && remaining < originalAudio.fadeOutSec) {
          g *= Math.max(0, remaining / originalAudio.fadeOutSec);
        }
        videoGain.gain.setTargetAtTime(Math.max(0, g), audioCtx.currentTime, 0.02);
      }

      renderCompositionFrame({
        ctx,
        canvasWidth: width,
        canvasHeight: height,
        video: exportVideo,
        logoImage,
        transform,
        logo,
        textLayers,
        currentTime: t,
        duration: exportVideo.duration,
        showGuides: false,
      });

      const progress = Math.min(0.99, elapsed / clipDuration);
      const pct = Math.round(progress * 100);
      onProgress(progress, `Exportando ${pct}% · ${width}×${height}`);

      if (t >= clipEnd || exportVideo.ended) {
        finishRecording();
        return;
      }
      rafId = requestAnimationFrame(drawLoop);
    };

    const startVideoRecording = () => {
      scheduleAllAudioTracks();
      exportVideo
        .play()
        .then(() => {
          rafId = requestAnimationFrame(drawLoop);
        })
        .catch(() => {
          exportVideo.muted = true;
          exportVideo
            .play()
            .then(() => {
              rafId = requestAnimationFrame(drawLoop);
            })
            .catch((e) => {
              cleanupResources();
              reject(e);
            });
        });
    };

    recorder.start(120);

    // Optionally embed selected cover frame right at the start (~150ms) so social apps show it as thumbnail
    if (cover?.enabled && cover.embedAsFirstFrame && cover.dataUrl) {
      const coverImg = new Image();
      coverImg.onload = () => {
        if (stopped) return;
        ctx.drawImage(coverImg, 0, 0, width, height);
        onProgress(0.02, 'Incrustando carátula inicial…');
        window.setTimeout(() => {
          if (!stopped) startVideoRecording();
        }, 150);
      };
      coverImg.onerror = () => {
        if (!stopped) startVideoRecording();
      };
      coverImg.src = cover.dataUrl;
    } else {
      startVideoRecording();
    }
  });
}

export function exportFrameAsPng(
  video: HTMLVideoElement | null,
  logoImage: HTMLImageElement | null,
  transform: VideoTransform,
  logo: LogoConfig,
  currentTime: number,
  duration: number,
  textLayers: TextLayer[] = [],
): Blob | null {
  const { width, height } = getExportDimensions(transform, '1080p');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  renderCompositionFrame({
    ctx,
    canvasWidth: width,
    canvasHeight: height,
    video,
    logoImage,
    transform,
    logo,
    textLayers,
    currentTime,
    duration,
    showGuides: false,
  });
  const dataUrl = canvas.toDataURL('image/png');
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] || 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function captureFrameDataUrl(
  video: HTMLVideoElement | null,
  logoImage: HTMLImageElement | null,
  transform: VideoTransform,
  logo: LogoConfig,
  currentTime: number,
  duration: number,
  includeLogo: boolean,
  textLayers: TextLayer[] = [],
): string | null {
  const { width, height } = getExportDimensions(transform, '1080p');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  renderCompositionFrame({
    ctx,
    canvasWidth: width,
    canvasHeight: height,
    video,
    logoImage,
    transform,
    logo: includeLogo ? logo : { ...logo, enabled: false },
    textLayers,
    currentTime,
    duration,
    showGuides: false,
  });
  return canvas.toDataURL('image/jpeg', 0.9);
}

export interface ExportImageParams {
  image: HTMLImageElement;
  logoImage: HTMLImageElement | null;
  transform: VideoTransform;
  logo: LogoConfig;
  textLayers: TextLayer[];
  options: ImageExportOptions;
}

export interface ExportImageResult {
  blob: Blob;
  extension: string;
  mimeType: string;
  width: number;
  height: number;
}

export async function exportComposedImage(params: ExportImageParams): Promise<ExportImageResult | null> {
  const { image, logoImage, transform, logo, textLayers, options } = params;
  const preset = getPresetById(transform.aspectRatio);
  const scale = options.scale === 2 ? 2 : 1;
  const width = Math.max(2, Math.round(preset.width * scale));
  const height = Math.max(2, Math.round(preset.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  renderCompositionFrame({
    ctx,
    canvasWidth: width,
    canvasHeight: height,
    video: null,
    image,
    logoImage,
    transform,
    logo,
    textLayers,
    currentTime: 0,
    duration: 0,
    showGuides: false,
  });

  const mimeMap: Record<ImageExportOptions['format'], { mimeType: string; extension: string }> = {
    png: { mimeType: 'image/png', extension: 'png' },
    jpeg: { mimeType: 'image/jpeg', extension: 'jpg' },
    webp: { mimeType: 'image/webp', extension: 'webp' },
  };
  const { mimeType, extension } = mimeMap[options.format] || mimeMap.png;
  const quality = options.format === 'png' ? undefined : Math.max(0.5, Math.min(1, options.quality || 0.92));

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), mimeType, quality);
  });
  if (!blob) return null;

  return { blob, extension, mimeType, width, height };
}

export function captureImageThumbnail(
  image: HTMLImageElement | null,
  logoImage: HTMLImageElement | null,
  transform: VideoTransform,
  logo: LogoConfig,
  textLayers: TextLayer[],
): string | null {
  if (!image || !image.complete || !image.naturalWidth) return null;
  const preset = getPresetById(transform.aspectRatio);
  const maxW = 360;
  const ratio = preset.height / preset.width;
  const width = maxW;
  const height = Math.max(120, Math.round(maxW * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  renderCompositionFrame({
    ctx,
    canvasWidth: width,
    canvasHeight: height,
    video: null,
    image,
    logoImage,
    transform,
    logo,
    textLayers,
    currentTime: 0,
    duration: 0,
    showGuides: false,
  });

  return canvas.toDataURL('image/jpeg', 0.78);
}

