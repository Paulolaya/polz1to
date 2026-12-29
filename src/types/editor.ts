export type AspectRatioId = '9:16' | '4:5' | '3:4' | '1:1' | '16:9' | '4:3';

export type AutoFrameMode = 'cover' | 'contain' | 'blur';

export type ActivePanelTab = 'format' | 'video' | 'logo' | 'audio' | 'cover' | 'export';

export type SelectedLayer = 'video' | 'logo' | null;

export interface AspectPreset {
  id: AspectRatioId;
  label: string;
  sublabel: string;
  width: number;
  height: number;
  ratio: number;
}

export const ASPECT_PRESETS: AspectPreset[] = [
  { id: '9:16', label: '9:16', sublabel: 'TikTok · Reels · Shorts', width: 1080, height: 1920, ratio: 9 / 16 },
  { id: '4:5', label: '4:5', sublabel: 'Feed Instagram', width: 1080, height: 1350, ratio: 4 / 5 },
  { id: '3:4', label: '3:4', sublabel: 'Retrato · Social', width: 1080, height: 1440, ratio: 3 / 4 },
  { id: '1:1', label: '1:1', sublabel: 'Cuadrado', width: 1080, height: 1080, ratio: 1 },
  { id: '16:9', label: '16:9', sublabel: 'YouTube · Horizontal', width: 1920, height: 1080, ratio: 16 / 9 },
  { id: '4:3', label: '4:3', sublabel: 'Clásico', width: 1440, height: 1080, ratio: 4 / 3 },
];

export interface CropRect {
  top: number; // 0..45 (%)
  bottom: number; // 0..45 (%)
  left: number; // 0..45 (%)
  right: number; // 0..45 (%)
}

export interface VideoAdjustments {
  brightness: number; // 50..150 (%)
  contrast: number; // 50..150 (%)
  saturation: number; // 0..200 (%)
}

export interface VideoTransform {
  aspectRatio: AspectRatioId;
  autoFrameMode: AutoFrameMode;
  bgColor: string;
  blurStrength: number; // 8..40
  zoom: number; // 0.5..3
  panX: number; // -1..1 normalized shift
  panY: number; // -1..1 normalized shift
  flipH: boolean;
  flipV: boolean;
  rotation: number; // degrees
  crop: CropRect;
  adjustments: VideoAdjustments;
}

export interface LogoConfig {
  enabled: boolean;
  dataUrl: string;
  name: string;
  x: number; // 0..1 center X on canvas
  y: number; // 0..1 center Y on canvas
  scale: number; // 0.05..0.85 width fraction of canvas
  opacity: number; // 0..1
  rotation: number; // degrees
  fullDuration: boolean;
  startSec: number;
  endSec: number;
  isDefault: boolean;
}

export interface OriginalAudioConfig {
  volume: number; // 0..2 (200%)
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
}

export interface ExtraAudioTrack {
  id: string;
  name: string;
  sourceType: 'upload' | 'extracted' | 'detached' | 'social';
  objectUrl: string;
  duration: number;
  buffer: AudioBuffer;
  peaks: number[];
  volume: number; // 0..2
  muted: boolean;
  loop: boolean;
  offsetSec: number; // where it starts on the main timeline (relative to 0)
  trimStartSec: number;
  trimEndSec: number;
  fadeInSec: number;
  fadeOutSec: number;
}

export interface VideoSource {
  id: string;
  name: string;
  url: string;
  sourceType: 'upload' | 'social' | 'sample';
  platform?: string;
  author?: string;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  audioBuffer?: AudioBuffer | null;
  peaks: number[];
  thumbnails: string[];
  fileSizeBytes?: number;
}

export interface CoverConfig {
  enabled: boolean;
  timeSec: number;
  dataUrl: string | null;
  includeLogo: boolean;
  embedAsFirstFrame: boolean;
}

export const INITIAL_COVER_CONFIG: CoverConfig = {
  enabled: false,
  timeSec: 0,
  dataUrl: null,
  includeLogo: true,
  embedAsFirstFrame: true,
};

export interface DefaultPreferences {
  aspectRatio: AspectRatioId;
  autoFrameMode: AutoFrameMode;
  bgColor: string;
  blurStrength: number;
  logo: Omit<LogoConfig, 'startSec' | 'endSec' | 'fullDuration'>;
}

export interface ExportOptions {
  resolution: '720p' | '1080p';
  fps: 30 | 60;
  bitrateMbps: number;
}

export interface SocialExtractResponse {
  ok: boolean;
  platform: string;
  title?: string;
  author?: string;
  thumbnailUrl?: string;
  videoProxyUrl?: string;
  audioProxyUrl?: string;
  durationSec?: number;
  sourceUrl?: string;
  cobaltConfigured?: boolean;
  message?: string;
}

export function getPresetById(id: AspectRatioId): AspectPreset {
  return ASPECT_PRESETS.find((p) => p.id === id) || ASPECT_PRESETS[0];
}

export const INITIAL_VIDEO_TRANSFORM: VideoTransform = {
  aspectRatio: '9:16',
  autoFrameMode: 'cover',
  bgColor: '#000000',
  blurStrength: 22,
  zoom: 1,
  panX: 0,
  panY: 0,
  flipH: false,
  flipV: false,
  rotation: 0,
  crop: { top: 0, bottom: 0, left: 0, right: 0 },
  adjustments: { brightness: 100, contrast: 100, saturation: 100 },
};

export const INITIAL_ORIGINAL_AUDIO: OriginalAudioConfig = {
  volume: 1,
  muted: false,
  fadeInSec: 0,
  fadeOutSec: 0,
};
