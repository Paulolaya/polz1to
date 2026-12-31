export type ProjectKind = 'video' | 'image';

export type AspectRatioId = '9:16' | '4:5' | '3:4' | '1:1' | '16:9' | '4:3';

export type AutoFrameMode = 'cover' | 'contain' | 'blur';

export type ActivePanelTab = 'format' | 'video' | 'text' | 'logo' | 'audio' | 'cover' | 'export';

export type SelectedLayer = 'video' | 'logo' | { kind: 'text'; id: string } | null;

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
  exposure?: number; // -50..50
  warmth?: number; // -50..50 (cool..warm)
  fade?: number; // 0..100 (lifted matte film fade)
  vignette?: number; // 0..100
  grain?: number; // 0..60 (film grain)
  blur?: number; // 0..20 (px at 1080p ref)
}

export type ColorFilterPresetId =
  | 'original'
  | 'cinema'
  | 'warm'
  | 'cool'
  | 'vivid'
  | 'bw'
  | 'vintage'
  | 'noir'
  | 'sunset'
  | 'matte';

export interface ColorFilterPreset {
  id: ColorFilterPresetId;
  label: string;
  adjustments: VideoAdjustments;
}

export const COLOR_FILTER_PRESETS: ColorFilterPreset[] = [
  { id: 'original', label: 'Original', adjustments: { brightness: 100, contrast: 100, saturation: 100, exposure: 0, warmth: 0, fade: 0, vignette: 0, grain: 0, blur: 0 } },
  { id: 'cinema', label: 'Cine', adjustments: { brightness: 96, contrast: 118, saturation: 86, exposure: -4, warmth: 8, fade: 10, vignette: 35, grain: 14, blur: 0 } },
  { id: 'warm', label: 'Cálido', adjustments: { brightness: 105, contrast: 108, saturation: 118, exposure: 6, warmth: 24, fade: 4, vignette: 14, grain: 0, blur: 0 } },
  { id: 'cool', label: 'Frío', adjustments: { brightness: 100, contrast: 110, saturation: 88, exposure: 2, warmth: -22, fade: 6, vignette: 16, grain: 0, blur: 0 } },
  { id: 'vivid', label: 'Vívido', adjustments: { brightness: 104, contrast: 116, saturation: 142, exposure: 4, warmth: 4, fade: 0, vignette: 10, grain: 0, blur: 0 } },
  { id: 'sunset', label: 'Sunset', adjustments: { brightness: 102, contrast: 112, saturation: 128, exposure: 4, warmth: 36, fade: 12, vignette: 26, grain: 10, blur: 0 } },
  { id: 'vintage', label: 'Vintage', adjustments: { brightness: 102, contrast: 96, saturation: 74, exposure: 2, warmth: 26, fade: 28, vignette: 42, grain: 24, blur: 0 } },
  { id: 'matte', label: 'Matte', adjustments: { brightness: 104, contrast: 92, saturation: 88, exposure: 4, warmth: 4, fade: 34, vignette: 18, grain: 8, blur: 0 } },
  { id: 'noir', label: 'Noir', adjustments: { brightness: 98, contrast: 142, saturation: 0, exposure: -4, warmth: 0, fade: 8, vignette: 52, grain: 22, blur: 0 } },
  { id: 'bw', label: 'B&N', adjustments: { brightness: 102, contrast: 124, saturation: 0, exposure: 0, warmth: 0, fade: 0, vignette: 15, grain: 8, blur: 0 } },
];

export interface FrameBorderConfig {
  enabled: boolean;
  width: number; // 0..48 (at 1080p ref)
  color: string;
  radius: number; // 0..96 (at 1080p ref)
}

export const INITIAL_FRAME_BORDER: FrameBorderConfig = {
  enabled: false,
  width: 14,
  color: '#FFFFFF',
  radius: 28,
};

export type AutoTrackSensitivity = 'smooth' | 'balanced' | 'fast';

export interface AutoTrackKeyframe {
  t: number; // seconds in source video
  x: number; // 0..1 normalized subject center X
  y: number; // 0..1 normalized subject center Y
}

export interface AutoTrackConfig {
  enabled: boolean;
  sensitivity: AutoTrackSensitivity;
  keyframes: AutoTrackKeyframe[];
  analyzedAt?: number;
}

export const INITIAL_AUTO_TRACK: AutoTrackConfig = {
  enabled: false,
  sensitivity: 'balanced',
  keyframes: [],
};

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
  filterPreset?: ColorFilterPresetId;
  playbackSpeed?: number; // 0.5..2
  autoTrack?: AutoTrackConfig;
  frameBorder?: FrameBorderConfig;
  showSafeZones?: boolean;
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

export type TextFontId =
  | 'Plus Jakarta Sans'
  | 'Montserrat'
  | 'Poppins'
  | 'Bebas Neue'
  | 'Anton'
  | 'Oswald'
  | 'Playfair Display'
  | 'Pacifico'
  | 'Bangers'
  | 'IBM Plex Mono';

export interface TextFontOption {
  id: TextFontId;
  label: string;
  category: string;
  defaultWeight: number;
}

export const TEXT_FONTS: TextFontOption[] = [
  { id: 'Montserrat', label: 'Montserrat', category: 'Viral · Reels', defaultWeight: 800 },
  { id: 'Poppins', label: 'Poppins', category: 'Moderna', defaultWeight: 700 },
  { id: 'Bebas Neue', label: 'Bebas Neue', category: 'Titular', defaultWeight: 400 },
  { id: 'Anton', label: 'Anton', category: 'Impacto', defaultWeight: 400 },
  { id: 'Oswald', label: 'Oswald', category: 'Editorial', defaultWeight: 700 },
  { id: 'Playfair Display', label: 'Playfair', category: 'Elegante', defaultWeight: 700 },
  { id: 'Pacifico', label: 'Pacifico', category: 'Script', defaultWeight: 400 },
  { id: 'Bangers', label: 'Bangers', category: 'Dinámica', defaultWeight: 400 },
  { id: 'Plus Jakarta Sans', label: 'Jakarta', category: 'Limpia', defaultWeight: 700 },
  { id: 'IBM Plex Mono', label: 'Plex Mono', category: 'Subtítulo', defaultWeight: 600 },
];

export type TextAnimationId = 'none' | 'fade' | 'pop' | 'slide-up';

export interface TextLayer {
  id: string;
  text: string;
  fontFamily: TextFontId;
  fontSize: number; // 18..180 normalized against 1080px reference width
  fontWeight: number; // 400..900
  italic: boolean;
  uppercase: boolean;
  letterSpacing: number; // -2..16 px
  lineHeight: number; // 0.9..1.8
  align: 'left' | 'center' | 'right';
  color: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number; // 0..16
  shadowEnabled: boolean;
  shadowColor: string;
  bgEnabled: boolean;
  bgColor: string;
  bgOpacity: number; // 0.1..1
  bgPadding: number; // 4..36
  bgRadius: number; // 0..40
  x: number; // 0..1 center X on canvas
  y: number; // 0..1 center Y on canvas
  opacity: number; // 0.1..1
  rotation: number; // degrees
  fullDuration: boolean;
  startSec: number;
  endSec: number;
  animation: TextAnimationId;
}

export interface TextStylePreset {
  id: string;
  label: string;
  sample: string;
  style: Partial<TextLayer>;
}

export const TEXT_STYLE_PRESETS: TextStylePreset[] = [
  {
    id: 'viral-yellow',
    label: 'Viral Amarillo',
    sample: 'HOLA',
    style: {
      fontFamily: 'Montserrat',
      fontWeight: 900,
      fontSize: 74,
      uppercase: true,
      color: '#FACC15',
      strokeEnabled: true,
      strokeColor: '#000000',
      strokeWidth: 9,
      shadowEnabled: true,
      shadowColor: 'rgba(0,0,0,0.65)',
      bgEnabled: false,
      animation: 'pop',
    },
  },
  {
    id: 'tiktok-box',
    label: 'Caja TikTok',
    sample: 'Nuevo',
    style: {
      fontFamily: 'Poppins',
      fontWeight: 700,
      fontSize: 58,
      uppercase: false,
      color: '#0B0C0F',
      strokeEnabled: false,
      strokeWidth: 0,
      shadowEnabled: false,
      bgEnabled: true,
      bgColor: '#FFFFFF',
      bgOpacity: 0.95,
      bgPadding: 18,
      bgRadius: 16,
      animation: 'slide-up',
    },
  },
  {
    id: 'clean-white',
    label: 'Clásico',
    sample: 'Texto',
    style: {
      fontFamily: 'Plus Jakarta Sans',
      fontWeight: 800,
      fontSize: 64,
      uppercase: false,
      color: '#FFFFFF',
      strokeEnabled: true,
      strokeColor: '#000000',
      strokeWidth: 5,
      shadowEnabled: true,
      shadowColor: 'rgba(0,0,0,0.7)',
      bgEnabled: false,
      animation: 'fade',
    },
  },
  {
    id: 'impact-red',
    label: 'Impacto',
    sample: 'MIRA',
    style: {
      fontFamily: 'Anton',
      fontWeight: 400,
      fontSize: 82,
      uppercase: true,
      color: '#FFFFFF',
      strokeEnabled: false,
      strokeWidth: 0,
      shadowEnabled: false,
      bgEnabled: true,
      bgColor: '#EF4444',
      bgOpacity: 0.95,
      bgPadding: 16,
      bgRadius: 10,
      animation: 'pop',
    },
  },
  {
    id: 'neon-cyan',
    label: 'Neón',
    sample: 'LIVE',
    style: {
      fontFamily: 'Bebas Neue',
      fontWeight: 400,
      fontSize: 92,
      uppercase: true,
      letterSpacing: 3,
      color: '#67E8F9',
      strokeEnabled: true,
      strokeColor: '#083344',
      strokeWidth: 6,
      shadowEnabled: true,
      shadowColor: 'rgba(34,211,238,0.85)',
      bgEnabled: false,
      animation: 'fade',
    },
  },
  {
    id: 'elegant-serif',
    label: 'Elegante',
    sample: 'Estilo',
    style: {
      fontFamily: 'Playfair Display',
      fontWeight: 700,
      italic: true,
      fontSize: 70,
      uppercase: false,
      color: '#FFFBEB',
      strokeEnabled: false,
      strokeWidth: 0,
      shadowEnabled: true,
      shadowColor: 'rgba(0,0,0,0.75)',
      bgEnabled: false,
      animation: 'fade',
    },
  },
];

export function createDefaultTextLayer(overrides?: Partial<TextLayer>): TextLayer {
  return {
    id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text: 'Tu título aquí',
    fontFamily: 'Montserrat',
    fontSize: 70,
    fontWeight: 800,
    italic: false,
    uppercase: false,
    letterSpacing: 0,
    lineHeight: 1.15,
    align: 'center',
    color: '#FFFFFF',
    strokeEnabled: true,
    strokeColor: '#000000',
    strokeWidth: 6,
    shadowEnabled: true,
    shadowColor: 'rgba(0,0,0,0.65)',
    bgEnabled: false,
    bgColor: '#000000',
    bgOpacity: 0.72,
    bgPadding: 16,
    bgRadius: 14,
    x: 0.5,
    y: 0.24,
    opacity: 1,
    rotation: 0,
    fullDuration: true,
    startSec: 0,
    endSec: 0,
    animation: 'pop',
    ...overrides,
  };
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
  offsetSec: number;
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
  blob?: Blob | null;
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

export interface ImageSource {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  sourceType: 'upload' | 'frame' | 'sample';
  fileSizeBytes?: number;
  blob?: Blob | null;
}

export type ImageExportFormat = 'png' | 'jpeg' | 'webp';

export interface ImageExportOptions {
  format: ImageExportFormat;
  quality: number; // 0.6..1
  scale: 1 | 2;
}

export const INITIAL_IMAGE_EXPORT_OPTIONS: ImageExportOptions = {
  format: 'png',
  quality: 0.92,
  scale: 1,
};

export interface ExportOptions {
  resolution: '720p' | '1080p';
  fps: 30 | 60;
  bitrateMbps: number;
}

export interface ExportCompleteResult {
  blob: Blob;
  filename: string;
  extension: string;
  mimeType: string;
  durationSec: number;
  resolution: '720p' | '1080p';
  savedToGallery: boolean;
  galleryMessage: string;
  previewUrl: string;
  kind?: ProjectKind;
  width?: number;
  height?: number;
}

export interface SavedProjectSummary {
  id: string;
  kind?: ProjectKind;
  title: string;
  updatedAt: number;
  aspectRatio: AspectRatioId;
  durationSec: number;
  thumbnailDataUrl: string | null;
  hasVideo: boolean;
  hasImage?: boolean;
  textCount: number;
  audioCount: number;
  sourceType?: 'upload' | 'social' | 'sample' | 'frame';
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
  adjustments: {
    brightness: 100,
    contrast: 100,
    saturation: 100,
    exposure: 0,
    warmth: 0,
    fade: 0,
    vignette: 0,
    grain: 0,
    blur: 0,
  },
  filterPreset: 'original',
  playbackSpeed: 1,
  autoTrack: INITIAL_AUTO_TRACK,
  frameBorder: INITIAL_FRAME_BORDER,
  showSafeZones: false,
};

export const INITIAL_ORIGINAL_AUDIO: OriginalAudioConfig = {
  volume: 1,
  muted: false,
  fadeInSec: 0,
  fadeOutSec: 0,
};
