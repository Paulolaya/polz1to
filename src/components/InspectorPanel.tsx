import React, { useRef, useState } from 'react';
import {
  AudioLines,
  BookmarkCheck,
  Camera,
  Check,
  ChevronDown,
  Crop,
  Download,
  Eye,
  EyeOff,
  FileAudio,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Focus,
  Frame,
  Gauge,
  Grid,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Palette,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Unlink2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ActivePanelTab,
  ASPECT_PRESETS,
  AutoFrameMode,
  AutoTrackSensitivity,
  COLOR_FILTER_PRESETS,
  ColorFilterPresetId,
  CoverConfig,
  ExportOptions,
  ExtraAudioTrack,
  getPresetById,
  ImageExportFormat,
  ImageExportOptions,
  INITIAL_AUTO_TRACK,
  INITIAL_FRAME_BORDER,
  INITIAL_IMAGE_EXPORT_OPTIONS,
  LogoConfig,
  OriginalAudioConfig,
  ProjectKind,
  TextLayer,
  VideoTransform,
} from '../types/editor';
import { detectBestRecorderMime } from '../utils/exportVideo';
import { formatTime } from '../utils/audioUtils';
import { PWAInstallButton } from './PWAInstallButton';
import { TextEditorSection } from './TextEditorSection';

interface InspectorPanelProps {
  mode?: ProjectKind;
  activeTab: ActivePanelTab;
  onTabChange: (tab: ActivePanelTab) => void;
  mobileSheetOpen: boolean;
  onMobileSheetToggle: (open: boolean) => void;
  hasVideo: boolean;
  duration: number;
  currentTime: number;
  trimStart: number;
  trimEnd: number;
  thumbnails: string[];
  transform: VideoTransform;
  onTransformChange: (patch: Partial<VideoTransform>) => void;
  onCropChange: (patch: Partial<VideoTransform['crop']>) => void;
  onAdjustmentsChange: (patch: Partial<VideoTransform['adjustments']>) => void;
  onResetTransform: () => void;
  logo: LogoConfig;
  onLogoChange: (patch: Partial<LogoConfig>) => void;
  onUploadLogo: (file: File) => void;
  onRestoreFactoryLogo: () => void;
  originalAudio: OriginalAudioConfig;
  onOriginalAudioChange: (patch: Partial<OriginalAudioConfig>) => void;
  videoHasAudio: boolean;
  audioTracks: ExtraAudioTrack[];
  selectedAudioId: string | null;
  onSelectAudioTrack: (id: string | null) => void;
  isProcessingAudio: boolean;
  audioError: string | null;
  onDetachOriginalAudio: () => void;
  onSplitSelectedAudio: () => void;
  onUploadExtraAudio: (file: File) => void;
  onExtractAudioFromVideoFile: (file: File) => void;
  onAudioTrackChange: (id: string, patch: Partial<ExtraAudioTrack>) => void;
  onRemoveAudioTrack: (id: string) => void;
  onDownloadAudioTrackWav: (id: string) => void;
  cover: CoverConfig;
  onCoverChange: (patch: Partial<CoverConfig>) => void;
  onCaptureCoverAtTime: (timeSec: number, includeLogoOverride?: boolean) => void;
  onDownloadCover: () => void;
  onClearCover: () => void;
  onSeek: (timeSec: number) => void;
  onSaveDefaults: () => void;
  onResetFactoryDefaults: () => void;
  defaultsSavedNotice: string | null;
  exportOptions: ExportOptions;
  onExportOptionsChange: (patch: Partial<ExportOptions>) => void;
  isExporting: boolean;
  exportProgress: number;
  exportStatus: string;
  onStartExport: () => void;
  onCancelExport: () => void;
  onExportFrame: () => void;
  textLayers: TextLayer[];
  selectedTextId: string | null;
  onSelectText: (id: string | null) => void;
  onAddText: (presetStyle?: Partial<TextLayer>) => void;
  onUpdateText: (id: string, patch: Partial<TextLayer>) => void;
  onDuplicateText: (id: string) => void;
  onRemoveText: (id: string) => void;
  isAnalyzingTrack: boolean;
  autoTrackProgress: number;
  onAnalyzeAutoTrack: (sensitivity?: AutoTrackSensitivity) => void;
  onCancelAutoTrack: () => void;
  onToggleAutoTrack: (enabled: boolean) => void;
  imageExportOptions?: ImageExportOptions;
  onImageExportOptionsChange?: (patch: Partial<ImageExportOptions>) => void;
  onExportImage?: () => void;
  onEditFrameAsImage?: () => void;
  onQuickTrim?: (seconds: number | null) => void;
}

const TABS: { id: ActivePanelTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'format', label: 'Formato', icon: Layers },
  { id: 'video', label: 'Encuadre', icon: Crop },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'logo', label: 'Logo', icon: ImageIcon },
  { id: 'audio', label: 'Audio', icon: AudioLines },
  { id: 'cover', label: 'Carátula', icon: Sparkles },
  { id: 'export', label: 'Exportar', icon: Download },
];

const LOGO_ANCHORS = [
  { x: 0.14, y: 0.1, label: 'Sup Izq' },
  { x: 0.5, y: 0.1, label: 'Sup Cen' },
  { x: 0.86, y: 0.1, label: 'Sup Der' },
  { x: 0.14, y: 0.5, label: 'Cen Izq' },
  { x: 0.5, y: 0.5, label: 'Centro' },
  { x: 0.86, y: 0.5, label: 'Cen Der' },
  { x: 0.14, y: 0.89, label: 'Inf Izq' },
  { x: 0.5, y: 0.89, label: 'Inf Cen' },
  { x: 0.86, y: 0.89, label: 'Inf Der' },
];

export function InspectorPanel(props: InspectorPanelProps) {
  const {
    mode = 'video',
    activeTab,
    onTabChange,
    mobileSheetOpen,
    onMobileSheetToggle,
    hasVideo,
    duration,
    currentTime,
    trimStart,
    trimEnd,
    thumbnails,
    transform,
    onTransformChange,
    onCropChange,
    onAdjustmentsChange,
    onResetTransform,
    logo,
    onLogoChange,
    onUploadLogo,
    onRestoreFactoryLogo,
    originalAudio,
    onOriginalAudioChange,
    videoHasAudio,
    audioTracks,
    selectedAudioId,
    onSelectAudioTrack,
    isProcessingAudio,
    audioError,
    onDetachOriginalAudio,
    onSplitSelectedAudio,
    onUploadExtraAudio,
    onExtractAudioFromVideoFile,
    onAudioTrackChange,
    onRemoveAudioTrack,
    onDownloadAudioTrackWav,
    cover,
    onCoverChange,
    onCaptureCoverAtTime,
    onDownloadCover,
    onClearCover,
    onSeek,
    onSaveDefaults,
    onResetFactoryDefaults,
    defaultsSavedNotice,
    exportOptions,
    onExportOptionsChange,
    isExporting,
    exportProgress,
    exportStatus,
    onStartExport,
    onCancelExport,
    onExportFrame,
    textLayers,
    selectedTextId,
    onSelectText,
    onAddText,
    onUpdateText,
    onDuplicateText,
    onRemoveText,
    isAnalyzingTrack,
    autoTrackProgress,
    onAnalyzeAutoTrack,
    onCancelAutoTrack,
    onToggleAutoTrack,
    imageExportOptions = INITIAL_IMAGE_EXPORT_OPTIONS,
    onImageExportOptionsChange,
    onExportImage,
    onEditFrameAsImage,
    onQuickTrim,
  } = props;

  const isImageMode = mode === 'image';
  const visibleTabs = isImageMode ? TABS.filter((t) => t.id !== 'audio' && t.id !== 'cover') : TABS;

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const extractVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [showColorAdjust, setShowColorAdjust] = useState(false);

  const preset = getPresetById(transform.aspectRatio);
  const detectedMime = detectBestRecorderMime();
  const clipLen = Math.max(0, trimEnd - trimStart);
  const selectedTrack = audioTracks.find((t) => t.id === selectedAudioId) || null;
  const canSplitSelected = Boolean(
    selectedTrack &&
      currentTime > selectedTrack.offsetSec + 0.15 &&
      currentTime < selectedTrack.offsetSec + ((selectedTrack.trimEndSec || selectedTrack.duration) - selectedTrack.trimStartSec) - 0.15,
  );

  const activeTabMeta = visibleTabs.find((t) => t.id === activeTab) || visibleTabs[0];

  const handleMobileTabClick = (id: ActivePanelTab) => {
    if (id === activeTab && mobileSheetOpen) {
      onMobileSheetToggle(false);
    } else {
      onTabChange(id);
      onMobileSheetToggle(true);
    }
  };

  const tabContent = (
    <div className="space-y-5">
      {/* ================= FORMATO & AUTOENCUADRE ================= */}
      {activeTab === 'format' && (
        <div className="space-y-5">
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <h2 className="text-xs font-semibold text-slate-200">Tamaño de salida</h2>
              <span className="text-[11px] font-mono-tabular text-slate-400">
                {preset.width}×{preset.height}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {ASPECT_PRESETS.map((p) => {
                const active = transform.aspectRatio === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onTransformChange({ aspectRatio: p.id })}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB]/15 border-[#3B82F6]/70 text-white'
                        : 'bg-[#181B23] border-white/[0.06] text-slate-300 hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold font-mono-tabular">{p.label}</span>
                      <span
                        className={`block border rounded-[2px] ${active ? 'border-[#60A5FA]' : 'border-slate-500'}`}
                        style={{
                          width: p.ratio >= 1 ? 18 : Math.round(18 * p.ratio),
                          height: p.ratio <= 1 ? 18 : Math.round(18 / p.ratio),
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 truncate">{p.sublabel}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.07]">
            <h2 className="text-xs font-semibold text-slate-200 mb-2.5">Autoencuadre</h2>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.06]">
              {(
                [
                  { id: 'cover', label: 'Rellenar' },
                  { id: 'contain', label: 'Ajustar' },
                  { id: 'blur', label: 'Fondo blur' },
                ] as { id: AutoFrameMode; label: string }[]
              ).map((mode) => {
                const active = transform.autoFrameMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onTransformChange({ autoFrameMode: mode.id, panX: 0, panY: 0, zoom: 1 })}
                    className={`py-2 px-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>

            {transform.autoFrameMode === 'blur' && (
              <div className="mt-4 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Desenfoque del fondo</span>
                  <span className="font-mono-tabular text-slate-200">{transform.blurStrength}px</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={44}
                  step={1}
                  value={transform.blurStrength}
                  onChange={(e) => onTransformChange({ blurStrength: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
            )}

            {transform.autoFrameMode === 'contain' && (
              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs text-slate-400">Color de fondo</span>
                <div className="flex items-center gap-2">
                  {['#000000', '#111827', '#FFFFFF', '#0F172A'].map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onTransformChange({ bgColor: color })}
                      aria-label={`Color ${color}`}
                      className={`w-6 h-6 rounded-md border transition-transform cursor-pointer ${
                        transform.bgColor.toLowerCase() === color.toLowerCase()
                          ? 'border-[#3B82F6] scale-110'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                  <input
                    type="color"
                    value={transform.bgColor}
                    onChange={(e) => onTransformChange({ bgColor: e.target.value })}
                    className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                    aria-label="Color personalizado"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
            <div className="sm:hidden">
              <PWAInstallButton />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Guarda este formato, autoencuadre y logo PNG como predeterminados para la próxima vez.
            </p>
            <button
              type="button"
              onClick={onSaveDefaults}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {defaultsSavedNotice ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  {defaultsSavedNotice}
                </>
              ) : (
                <>
                  <BookmarkCheck className="w-4 h-4 text-[#60A5FA]" />
                  Guardar como predeterminado
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onResetFactoryDefaults}
              className="w-full text-[11px] text-slate-500 hover:text-slate-300 transition-colors py-1 cursor-pointer"
            >
              Restablecer valores de fábrica
            </button>
          </div>
        </div>
      )}

      {/* ================= ENCUADRE, VOLTEO & RECORTE ================= */}
      {activeTab === 'video' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-200">Posición y zoom</h2>
            <button
              type="button"
              onClick={onResetTransform}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
              Centrar
            </button>
          </div>

          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Zoom</span>
                <span className="font-mono-tabular text-slate-200">{Math.round(transform.zoom * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={3}
                step={0.01}
                value={transform.zoom}
                onChange={(e) => onTransformChange({ zoom: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Desplazar horizontal</span>
                <span className="font-mono-tabular text-slate-200">{Math.round(transform.panX * 100)}%</span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.01}
                value={transform.panX}
                onChange={(e) => onTransformChange({ panX: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Desplazar vertical</span>
                <span className="font-mono-tabular text-slate-200">{Math.round(transform.panY * 100)}%</span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.01}
                value={transform.panY}
                onChange={(e) => onTransformChange({ panY: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <h2 className="text-xs font-semibold text-slate-200">Voltear y rotar</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onTransformChange({ flipH: !transform.flipH })}
                className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  transform.flipH
                    ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                    : 'bg-[#181B23] border-white/[0.07] text-slate-300 hover:border-white/[0.16]'
                }`}
              >
                <FlipHorizontal2 className="w-4 h-4" />
                Voltear H
              </button>
              <button
                type="button"
                onClick={() => onTransformChange({ flipV: !transform.flipV })}
                className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  transform.flipV
                    ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                    : 'bg-[#181B23] border-white/[0.07] text-slate-300 hover:border-white/[0.16]'
                }`}
              >
                <FlipVertical2 className="w-4 h-4" />
                Voltear V
              </button>
              <button
                type="button"
                onClick={() => onTransformChange({ rotation: (transform.rotation - 90 + 360) % 360 })}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border border-white/[0.07] bg-[#181B23] hover:border-white/[0.16] text-slate-300 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                -90°
              </button>
              <button
                type="button"
                onClick={() => onTransformChange({ rotation: (transform.rotation + 90) % 360 })}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border border-white/[0.07] bg-[#181B23] hover:border-white/[0.16] text-slate-300 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                +90°
              </button>
            </div>
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Ángulo exacto</span>
                <span className="font-mono-tabular text-slate-200">{transform.rotation}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={1}
                value={transform.rotation}
                onChange={(e) => onTransformChange({ rotation: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-200">Recortar bordes</h2>
              <button
                type="button"
                onClick={() => onCropChange({ top: 0, bottom: 0, left: 0, right: 0 })}
                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                Reiniciar
              </button>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {(
                [
                  { key: 'top', label: 'Arriba' },
                  { key: 'bottom', label: 'Abajo' },
                  { key: 'left', label: 'Izquierda' },
                  { key: 'right', label: 'Derecha' },
                ] as const
              ).map(({ key, label }) => (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">{label}</span>
                    <span className="font-mono-tabular text-slate-200">{transform.crop[key]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={1}
                    value={transform.crop[key]}
                    onChange={(e) => onCropChange({ [key]: Number(e.target.value) })}
                    className="studio-slider"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Quick Trim & Frame-to-Image (Video only) */}
          {!isImageMode && (
            <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-[#60A5FA]" />
                  <h2 className="text-xs font-semibold text-slate-200">Recorte rápido</h2>
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-400">{formatTime(clipLen)}</span>
              </div>
              {onQuickTrim && (
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.06]">
                  {[
                    { label: '15s', val: 15 },
                    { label: '30s', val: 30 },
                    { label: '60s', val: 60 },
                    { label: 'Todo', val: null },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={!hasVideo}
                      onClick={() => onQuickTrim(item.val)}
                      className="py-1.5 text-[11px] font-medium rounded-md text-slate-300 hover:bg-white/[0.08] hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
              {onEditFrameAsImage && (
                <button
                  type="button"
                  disabled={!hasVideo}
                  onClick={onEditFrameAsImage}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Editar fotograma como imagen
                </button>
              )}
            </div>
          )}

          {/* Smart Auto-Tracking (Video only) */}
          {!isImageMode && (
            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Focus className="w-3.5 h-3.5 text-[#60A5FA]" />
                  <h2 className="text-xs font-semibold text-slate-200">Auto-seguimiento</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleAutoTrack(!(transform.autoTrack?.enabled))}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    transform.autoTrack?.enabled
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-white/[0.07] text-slate-400 hover:text-white'
                  }`}
                >
                  {transform.autoTrack?.enabled ? 'Activo' : 'Desactivado'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Mueve el encuadre automáticamente para seguir la acción principal manteniendo todo el video sin bordes negros.
              </p>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.06]">
                {(
                  [
                    { id: 'smooth', label: 'Suave' },
                    { id: 'balanced', label: 'Equilibrado' },
                    { id: 'fast', label: 'Rápido' },
                  ] as { id: AutoTrackSensitivity; label: string }[]
                ).map((opt) => {
                  const currentSens = transform.autoTrack?.sensitivity || 'balanced';
                  const active = currentSens === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const prevTrack = transform.autoTrack || INITIAL_AUTO_TRACK;
                        onTransformChange({ autoTrack: { ...prevTrack, sensitivity: opt.id } });
                      }}
                      className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                        active ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {isAnalyzingTrack ? (
                <div className="space-y-2">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-blue-300 flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Analizando movimiento…
                    </span>
                    <span className="font-mono-tabular text-white">{Math.round(autoTrackProgress * 100)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] transition-[width] duration-150"
                      style={{ width: `${Math.max(4, autoTrackProgress * 100)}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={onCancelAutoTrack}
                    className="w-full py-1.5 text-[11px] text-red-300 bg-red-500/10 hover:bg-red-500/20 rounded-md cursor-pointer"
                  >
                    Cancelar análisis
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!hasVideo}
                  onClick={() => onAnalyzeAutoTrack(transform.autoTrack?.sensitivity || 'balanced')}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                >
                  <Focus className="w-3.5 h-3.5 text-[#60A5FA]" />
                  {transform.autoTrack?.keyframes?.length
                    ? `Reanalizar (${transform.autoTrack.keyframes.length} puntos)`
                    : 'Analizar video'}
                </button>
              )}
            </div>
          )}

          {/* Playback Speed (Video only) */}
          {!isImageMode && (
            <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#60A5FA]" />
                  <h2 className="text-xs font-semibold text-slate-200">Velocidad del video</h2>
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-300">
                  {(transform.playbackSpeed || 1).toFixed(2).replace(/\.00$/, '')}×
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.06]">
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((spd) => {
                  const active = Math.abs((transform.playbackSpeed || 1) - spd) < 0.01;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onTransformChange({ playbackSpeed: spd })}
                      className={`py-1.5 text-[11px] font-mono-tabular font-medium rounded-md transition-colors cursor-pointer ${
                        active ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {spd}×
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rounded Frame / Border & Safe-Zone Guide */}
          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Frame className="w-3.5 h-3.5 text-[#60A5FA]" />
                <h2 className="text-xs font-semibold text-slate-200">Marco y bordes</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  const cur = transform.frameBorder || INITIAL_FRAME_BORDER;
                  onTransformChange({ frameBorder: { ...cur, enabled: !cur.enabled } });
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  transform.frameBorder?.enabled
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white/[0.07] text-slate-400 hover:text-white'
                }`}
              >
                {transform.frameBorder?.enabled ? 'Activo' : 'Inactivo'}
              </button>
            </div>
            {transform.frameBorder?.enabled && (
              <div className="space-y-3 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Grosor del marco</span>
                    <span className="font-mono-tabular text-slate-200">{transform.frameBorder.width}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    value={transform.frameBorder.width}
                    onChange={(e) =>
                      onTransformChange({
                        frameBorder: { ...(transform.frameBorder || INITIAL_FRAME_BORDER), width: Number(e.target.value) },
                      })
                    }
                    className="studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Esquinas redondeadas</span>
                    <span className="font-mono-tabular text-slate-200">{transform.frameBorder.radius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={96}
                    value={transform.frameBorder.radius}
                    onChange={(e) =>
                      onTransformChange({
                        frameBorder: { ...(transform.frameBorder || INITIAL_FRAME_BORDER), radius: Number(e.target.value) },
                      })
                    }
                    className="studio-slider"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">Color</span>
                  <div className="flex items-center gap-1.5">
                    {['#FFFFFF', '#0B0C0F', '#2563EB', '#FACC15', '#EF4444'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          onTransformChange({
                            frameBorder: { ...(transform.frameBorder || INITIAL_FRAME_BORDER), color: c },
                          })
                        }
                        className={`w-5 h-5 rounded-md border cursor-pointer ${
                          transform.frameBorder?.color.toLowerCase() === c.toLowerCase()
                            ? 'border-[#3B82F6] scale-110'
                            : 'border-white/25'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Color marco ${c}`}
                      />
                    ))}
                    <input
                      type="color"
                      value={transform.frameBorder.color}
                      onChange={(e) =>
                        onTransformChange({
                          frameBorder: { ...(transform.frameBorder || INITIAL_FRAME_BORDER), color: e.target.value },
                        })
                      }
                      className="w-6 h-5 rounded bg-transparent border border-white/15 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => onTransformChange({ showSafeZones: !transform.showSafeZones })}
              className={`w-full inline-flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                transform.showSafeZones
                  ? 'bg-[#2563EB]/15 border-[#3B82F6]/60 text-white'
                  : 'bg-[#181B23] border-white/[0.06] text-slate-300 hover:border-white/[0.16]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Grid className="w-3.5 h-3.5 text-[#60A5FA]" />
                Guías seguras (TikTok · Reels)
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                {transform.showSafeZones ? 'Visible' : 'Oculta'}
              </span>
            </button>
          </div>

          {/* Quick Color Filters */}
          <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-[#60A5FA]" />
              <h2 className="text-xs font-semibold text-slate-200">Filtros de color</h2>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {COLOR_FILTER_PRESETS.map((preset) => {
                const currentId: ColorFilterPresetId = transform.filterPreset || 'original';
                const active = currentId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onTransformChange({
                        filterPreset: preset.id,
                        adjustments: { ...preset.adjustments },
                      })
                    }
                    className={`py-2 px-0.5 text-[10px] font-medium rounded-lg border transition-colors truncate cursor-pointer ${
                      active
                        ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                        : 'bg-[#181B23] border-white/[0.06] text-slate-300 hover:border-white/[0.16]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <button
              type="button"
              onClick={() => setShowColorAdjust((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
            >
              <span>Ajustes avanzados de color</span>
              <span className="text-[11px] font-normal text-slate-400">
                {showColorAdjust ? 'Ocultar' : 'Mostrar'}
              </span>
            </button>
            {showColorAdjust && (
              <div className="space-y-3 pt-1">
                {([
                  { key: 'brightness', label: 'Brillo', min: 50, max: 150, suffix: '%', val: transform.adjustments.brightness },
                  { key: 'exposure', label: 'Exposición', min: -50, max: 50, suffix: '', val: transform.adjustments.exposure || 0 },
                  { key: 'contrast', label: 'Contraste', min: 50, max: 150, suffix: '%', val: transform.adjustments.contrast },
                  { key: 'saturation', label: 'Saturación', min: 0, max: 200, suffix: '%', val: transform.adjustments.saturation },
                  { key: 'warmth', label: 'Temperatura', min: -50, max: 50, suffix: '', val: transform.adjustments.warmth || 0 },
                  { key: 'fade', label: 'Desvanecimiento', min: 0, max: 100, suffix: '%', val: transform.adjustments.fade || 0 },
                  { key: 'vignette', label: 'Viñeta', min: 0, max: 100, suffix: '%', val: transform.adjustments.vignette || 0 },
                  { key: 'grain', label: 'Grano de cine', min: 0, max: 60, suffix: '', val: transform.adjustments.grain || 0 },
                  { key: 'blur', label: 'Desenfoque', min: 0, max: 20, suffix: 'px', val: transform.adjustments.blur || 0 },
                ] as const).map((ctl) => (
                  <div key={ctl.key} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">{ctl.label}</span>
                      <span className="font-mono-tabular text-slate-200">{ctl.val}{ctl.suffix}</span>
                    </div>
                    <input
                      type="range"
                      min={ctl.min}
                      max={ctl.max}
                      value={ctl.val}
                      onChange={(e) => onAdjustmentsChange({ [ctl.key]: Number(e.target.value) })}
                      className="studio-slider"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onTransformChange({ filterPreset: 'original' });
                    onAdjustmentsChange({
                      brightness: 100,
                      contrast: 100,
                      saturation: 100,
                      exposure: 0,
                      warmth: 0,
                      fade: 0,
                      vignette: 0,
                      grain: 0,
                      blur: 0,
                    });
                  }}
                  className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                >
                  Restablecer color
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TEXTO CON ESTILOS Y FUENTES MODERNAS ================= */}
      {activeTab === 'text' && (
        <TextEditorSection
          textLayers={textLayers}
          selectedTextId={selectedTextId}
          duration={duration}
          currentTime={currentTime}
          onSelectText={onSelectText}
          onAddText={onAddText}
          onUpdateText={onUpdateText}
          onDuplicateText={onDuplicateText}
          onRemoveText={onRemoveText}
        />
      )}

      {/* ================= LOGO PNG TRANSPARENTE ================= */}
      {activeTab === 'logo' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-200">Logo PNG transparente</h2>
            <button
              type="button"
              onClick={() => onLogoChange({ enabled: !logo.enabled })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                logo.enabled ? 'bg-[#2563EB]/20 text-blue-300' : 'bg-white/[0.06] text-slate-400 hover:text-white'
              }`}
            >
              {logo.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {logo.enabled ? 'Visible' : 'Oculto'}
            </button>
          </div>

          <div className="checkerboard-bg rounded-lg border border-white/[0.1] h-24 flex items-center justify-center p-4 overflow-hidden">
            {logo.dataUrl ? (
              <img
                src={logo.dataUrl}
                alt={logo.name}
                className="max-h-full max-w-full object-contain"
                style={{ opacity: logo.enabled ? logo.opacity : 0.35 }}
              />
            ) : (
              <span className="text-xs text-slate-500">Sin logo</span>
            )}
          </div>

          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadLogo(file);
              e.target.value = '';
            }}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Cambiar PNG
            </button>
            <button
              type="button"
              onClick={onRestoreFactoryLogo}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-300 bg-[#181B23] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Predeterminado
            </button>
          </div>

          <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">Posición rápida</h3>
              <span className="text-[11px] text-slate-500">o arrastra en el video</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {LOGO_ANCHORS.map((anchor) => {
                const isNear = Math.abs(logo.x - anchor.x) < 0.04 && Math.abs(logo.y - anchor.y) < 0.04;
                return (
                  <button
                    key={anchor.label}
                    type="button"
                    onClick={() => onLogoChange({ x: anchor.x, y: anchor.y })}
                    className={`py-2 px-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      isNear
                        ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                        : 'bg-[#181B23] border-white/[0.06] text-slate-400 hover:text-white hover:border-white/[0.16]'
                    }`}
                  >
                    {anchor.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Tamaño</span>
                <span className="font-mono-tabular text-slate-200">{Math.round(logo.scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.85}
                step={0.01}
                value={logo.scale}
                onChange={(e) => onLogoChange({ scale: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Opacidad</span>
                <span className="font-mono-tabular text-slate-200">{Math.round(logo.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.01}
                value={logo.opacity}
                onChange={(e) => onLogoChange({ opacity: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Rotación</span>
                <span className="font-mono-tabular text-slate-200">{logo.rotation}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={logo.rotation}
                onChange={(e) => onLogoChange({ rotation: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onSaveDefaults}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {defaultsSavedNotice ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                {defaultsSavedNotice}
              </>
            ) : (
              <>
                <BookmarkCheck className="w-4 h-4 text-[#60A5FA]" />
                Guardar logo predeterminado
              </>
            )}
          </button>
        </div>
      )}

      {/* ================= AUDIO MULTIPISTA, SEPARAR Y RECORTAR ================= */}
      {activeTab === 'audio' && (
        <div className="space-y-5">
          {/* Original Video Audio */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-200">Audio original del video</h2>
              <button
                type="button"
                onClick={() => onOriginalAudioChange({ muted: !originalAudio.muted })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  originalAudio.muted ? 'bg-red-500/20 text-red-300' : 'bg-white/[0.06] text-slate-300 hover:text-white'
                }`}
              >
                {originalAudio.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                {originalAudio.muted ? 'Silenciado' : 'Activo'}
              </button>
            </div>

            {hasVideo && (
              <button
                type="button"
                disabled={!videoHasAudio || isProcessingAudio}
                onClick={onDetachOriginalAudio}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-500/30 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
              >
                <Unlink2 className="w-4 h-4" />
                Separar audio a pista independiente
              </button>
            )}

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Volumen original</span>
                <span className="font-mono-tabular text-slate-200">
                  {originalAudio.muted ? '0%' : `${Math.round(originalAudio.volume * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.01}
                value={originalAudio.volume}
                onChange={(e) => onOriginalAudioChange({ volume: Number(e.target.value), muted: false })}
                className="studio-slider"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400 block">Fade entrada (s)</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={originalAudio.fadeInSec}
                  onChange={(e) => onOriginalAudioChange({ fadeInSec: Math.max(0, Number(e.target.value)) })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400 block">Fade salida (s)</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={originalAudio.fadeOutSec}
                  onChange={(e) => onOriginalAudioChange({ fadeOutSec: Math.max(0, Number(e.target.value)) })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
            </div>
          </div>

          {/* Add multiple extra audio tracks */}
          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-200">
                Pistas de audio abajo ({audioTracks.length})
              </h2>
            </div>

            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadExtraAudio(file);
                e.target.value = '';
              }}
            />
            <input
              ref={extractVideoInputRef}
              type="file"
              accept="video/*,.mp4,.webm,.mov,.mkv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onExtractAudioFromVideoFile(file);
                e.target.value = '';
              }}
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isProcessingAudio}
                onClick={() => audioInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 text-xs font-medium text-white bg-[#181B23] hover:bg-white/[0.1] border border-white/[0.09] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                <FileAudio className="w-3.5 h-3.5 text-[#60A5FA]" />
                Añadir audio
              </button>
              <button
                type="button"
                disabled={isProcessingAudio}
                onClick={() => extractVideoInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 text-xs font-medium text-white bg-[#181B23] hover:bg-white/[0.1] border border-white/[0.09] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                <Film className="w-3.5 h-3.5 text-emerald-400" />
                Extraer de video
              </button>
            </div>

            {isProcessingAudio && (
              <div className="flex items-center gap-2 text-xs text-blue-300 py-1">
                <Loader2 className="w-4 h-4 animate-spin" />
                Procesando pista de audio…
              </div>
            )}

            {audioError && (
              <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg p-2.5">
                {audioError}
              </p>
            )}

            {/* Track list */}
            {audioTracks.length > 0 && (
              <div className="space-y-1.5">
                {audioTracks.map((track, idx) => {
                  const isSel = track.id === selectedAudioId;
                  return (
                    <div
                      key={track.id}
                      onClick={() => onSelectAudioTrack(track.id)}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#2563EB]/15 border-[#3B82F6]/60'
                          : 'bg-[#181B23] border-white/[0.06] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          {idx + 1}. {track.name}
                        </p>
                        <p className="text-[10px] font-mono-tabular text-slate-400">
                          {formatTime(track.offsetSec)} · {formatTime(Math.max(0.1, (track.trimEndSec || track.duration) - track.trimStartSec))} · {track.muted ? '0%' : `${Math.round(track.volume * 100)}%`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAudioTrackChange(track.id, { muted: !track.muted });
                          }}
                          className={`p-1.5 rounded-md cursor-pointer ${track.muted ? 'text-red-400 bg-red-500/15' : 'text-slate-300 hover:bg-white/[0.08]'}`}
                          title="Silenciar"
                        >
                          {track.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveAudioTrack(track.id);
                          }}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-400 hover:bg-white/[0.08] cursor-pointer"
                          title="Eliminar pista"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Detailed Mixer for Selected Audio Track */}
            {selectedTrack && (
              <div className="pt-3 border-t border-white/[0.06] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-blue-300 truncate">
                    Editando: {selectedTrack.name}
                  </span>
                  <button
                    type="button"
                    disabled={!canSplitSelected}
                    onClick={onSplitSelectedAudio}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                    title="Dividir pista en la posición actual del cabezal"
                  >
                    <Scissors className="w-3 h-3" />
                    Dividir aquí
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Volumen pista</span>
                    <span className="font-mono-tabular text-slate-200">
                      {selectedTrack.muted ? '0%' : `${Math.round(selectedTrack.volume * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.01}
                    value={selectedTrack.volume}
                    onChange={(e) => onAudioTrackChange(selectedTrack.id, { volume: Number(e.target.value), muted: false })}
                    className="studio-slider"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Inicio en video (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(duration, 120)}
                      step={0.1}
                      value={Number(selectedTrack.offsetSec.toFixed(1))}
                      onChange={(e) => onAudioTrackChange(selectedTrack.id, { offsetSec: Math.max(0, Number(e.target.value)) })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => onAudioTrackChange(selectedTrack.id, { loop: !selectedTrack.loop })}
                      className={`w-full py-1.5 px-2.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                        selectedTrack.loop
                          ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                          : 'bg-[#0D0F14] border-white/[0.1] text-slate-400 hover:text-white'
                      }`}
                    >
                      Repetir: {selectedTrack.loop ? 'Sí' : 'No'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Recorte inicio (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, selectedTrack.trimEndSec - 0.15)}
                      step={0.1}
                      value={Number(selectedTrack.trimStartSec.toFixed(1))}
                      onChange={(e) =>
                        onAudioTrackChange(selectedTrack.id, {
                          trimStartSec: Math.max(0, Math.min(selectedTrack.trimEndSec - 0.15, Number(e.target.value))),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Recorte fin (s)</span>
                    <input
                      type="number"
                      min={selectedTrack.trimStartSec + 0.15}
                      max={selectedTrack.duration}
                      step={0.1}
                      value={Number(selectedTrack.trimEndSec.toFixed(1))}
                      onChange={(e) =>
                        onAudioTrackChange(selectedTrack.id, {
                          trimEndSec: Math.min(selectedTrack.duration, Math.max(selectedTrack.trimStartSec + 0.15, Number(e.target.value))),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Fade entrada (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={selectedTrack.fadeInSec}
                      onChange={(e) => onAudioTrackChange(selectedTrack.id, { fadeInSec: Math.max(0, Number(e.target.value)) })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Fade salida (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={selectedTrack.fadeOutSec}
                      onChange={(e) => onAudioTrackChange(selectedTrack.id, { fadeOutSec: Math.max(0, Number(e.target.value)) })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => onDownloadAudioTrackWav(selectedTrack.id)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar esta pista (WAV)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= CARÁTULA / PORTADA ================= */}
      {activeTab === 'cover' && (
        <div className="space-y-5">
          <div className="space-y-1">
            <h2 className="text-xs font-semibold text-slate-200">Carátula del video</h2>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Elige cualquier fotograma del video como portada. Puedes descargarla aparte o incrustarla al inicio del video exportado.
            </p>
          </div>

          {!hasVideo ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Sube un video primero para seleccionar la carátula.
            </p>
          ) : (
            <>
              {/* Live selected cover preview */}
              <div className="rounded-lg bg-[#0D0F14] border border-white/[0.1] p-3 flex flex-col items-center gap-2">
                {cover.enabled && cover.dataUrl ? (
                  <>
                    <img
                      src={cover.dataUrl}
                      alt="Carátula seleccionada"
                      className="max-h-44 rounded-md border border-white/10 object-contain"
                    />
                    <span className="text-[11px] font-mono-tabular text-amber-300">
                      Fotograma en {formatTime(cover.timeSec)}
                    </span>
                  </>
                ) : (
                  <div className="h-28 flex flex-col items-center justify-center text-xs text-slate-500 gap-1.5">
                    <Sparkles className="w-5 h-5 opacity-50" />
                    <span>Ninguna carátula fijada</span>
                  </div>
                )}
              </div>

              {/* Scrubber slider to browse exact frame */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Buscar fotograma</span>
                  <span className="font-mono-tabular text-slate-200">{formatTime(currentTime)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, duration)}
                  step={0.05}
                  value={currentTime}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>

              {/* Quick thumbnail filmstrip selector */}
              {thumbnails.length > 0 && (
                <div className="grid grid-cols-4 gap-1.5">
                  {thumbnails.slice(0, 8).map((src, i) => {
                    const thumbTime = Math.min(duration - 0.05, Math.max(0.05, (duration * (i + 0.5)) / thumbnails.length));
                    const isPicked = cover.enabled && Math.abs(cover.timeSec - thumbTime) < duration / (thumbnails.length * 1.6);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onCaptureCoverAtTime(thumbTime)}
                        className={`relative rounded overflow-hidden border-2 transition-transform cursor-pointer ${
                          isPicked ? 'border-amber-400 scale-[1.03]' : 'border-transparent hover:border-white/40'
                        }`}
                        title={`Usar ${formatTime(thumbTime)}`}
                      >
                        <img src={src} alt="" className="w-full h-11 object-cover" />
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => onCaptureCoverAtTime(currentTime)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Usar fotograma actual ({formatTime(currentTime)})
              </button>

              <div className="space-y-2.5 pt-2 border-t border-white/[0.07]">
                <label className="flex items-center justify-between gap-3 text-xs text-slate-300 cursor-pointer">
                  <span>Incluir logo PNG en la carátula</span>
                  <input
                    type="checkbox"
                    checked={cover.includeLogo}
                    onChange={(e) => {
                      const next = e.target.checked;
                      onCoverChange({ includeLogo: next });
                      if (cover.enabled) onCaptureCoverAtTime(cover.timeSec, next);
                    }}
                    className="w-4 h-4 accent-[#2563EB] rounded cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs text-slate-300 cursor-pointer">
                  <span>Incrustar al inicio al exportar</span>
                  <input
                    type="checkbox"
                    checked={cover.embedAsFirstFrame}
                    onChange={(e) => onCoverChange({ embedAsFirstFrame: e.target.checked })}
                    className="w-4 h-4 accent-[#2563EB] rounded cursor-pointer"
                  />
                </label>
              </div>

              {cover.enabled && cover.dataUrl && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onDownloadCover}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/25 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar JPG
                  </button>
                  <button
                    type="button"
                    onClick={onClearCover}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-[#181B23] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Quitar
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ================= EXPORTAR ================= */}
      {activeTab === 'export' && isImageMode && (
        <div className="space-y-5">
          <div className="space-y-1.5 text-xs text-slate-400 pb-4 border-b border-white/[0.07]">
            <div className="flex justify-between">
              <span>Formato</span>
              <span className="font-mono-tabular text-slate-200">
                {preset.id} · {preset.width * imageExportOptions.scale}×{preset.height * imageExportOptions.scale}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Archivo</span>
              <span className="font-mono-tabular text-slate-200 uppercase">
                {imageExportOptions.format}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Capas de texto</span>
              <span className="font-mono-tabular text-slate-200">{textLayers.length}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-200 mb-2">Formato de imagen</h3>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.06]">
                {(['png', 'jpeg', 'webp'] as ImageExportFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onImageExportOptionsChange?.({ format: fmt })}
                    className={`py-2 text-xs font-semibold uppercase rounded-md transition-colors cursor-pointer ${
                      imageExportOptions.format === fmt ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {fmt === 'jpeg' ? 'JPG' : fmt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-200 mb-2">Escala de resolución</h3>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.06]">
                {([1, 2] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => onImageExportOptionsChange?.({ scale: sc })}
                    className={`py-2 text-xs font-semibold font-mono-tabular rounded-md transition-colors cursor-pointer ${
                      imageExportOptions.scale === sc ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sc}× ({preset.width * sc}×{preset.height * sc})
                  </button>
                ))}
              </div>
            </div>

            {imageExportOptions.format !== 'png' && (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Calidad</span>
                  <span className="font-mono-tabular text-slate-200">{Math.round(imageExportOptions.quality * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1}
                  step={0.02}
                  value={imageExportOptions.quality}
                  onChange={(e) => onImageExportOptionsChange?.({ quality: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!hasVideo}
            onClick={onExportImage}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar imagen
          </button>

          <div className="sm:hidden pt-1">
            <PWAInstallButton />
          </div>
        </div>
      )}

      {activeTab === 'export' && !isImageMode && (
        <div className="space-y-5">
          <div className="space-y-1.5 text-xs text-slate-400 pb-4 border-b border-white/[0.07]">
            <div className="flex justify-between">
              <span>Formato</span>
              <span className="font-mono-tabular text-slate-200">
                {preset.id} ·{' '}
                {exportOptions.resolution === '720p'
                  ? `${Math.round((preset.width * 720) / 1080 / 2) * 2}×${Math.round((preset.height * 720) / 1080 / 2) * 2}`
                  : `${preset.width}×${preset.height}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Duración recortada</span>
              <span className="font-mono-tabular text-slate-200">{formatTime(clipLen)}</span>
            </div>
            <div className="flex justify-between">
              <span>Contenedor</span>
              <span className="font-mono-tabular text-slate-200">{detectedMime.label}</span>
            </div>
            <div className="flex justify-between">
              <span>Audio</span>
              <span className="text-slate-200">
                {audioTracks.filter((t) => !t.muted).length > 0
                  ? `${originalAudio.muted ? '' : 'Original + '}${audioTracks.filter((t) => !t.muted).length} pista(s)`
                  : originalAudio.muted
                    ? 'Silenciado'
                    : 'Original'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Carátula inicial</span>
              <span className="text-slate-200">
                {cover.enabled && cover.embedAsFirstFrame ? `Sí (${formatTime(cover.timeSec)})` : 'No'}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-200 mb-2">Resolución</h3>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.06]">
                {(['720p', '1080p'] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => onExportOptionsChange({ resolution: res })}
                    className={`py-2 text-xs font-semibold font-mono-tabular rounded-md transition-colors cursor-pointer ${
                      exportOptions.resolution === res ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-200 mb-2">Cuadros por segundo</h3>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.06]">
                {([30, 60] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => onExportOptionsChange({ fps })}
                    className={`py-2 text-xs font-semibold font-mono-tabular rounded-md transition-colors cursor-pointer ${
                      exportOptions.fps === fps ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {fps} fps
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Calidad (bitrate)</span>
                <span className="font-mono-tabular text-slate-200">{exportOptions.bitrateMbps} Mbps</span>
              </div>
              <input
                type="range"
                min={4}
                max={14}
                step={1}
                value={exportOptions.bitrateMbps}
                onChange={(e) => onExportOptionsChange({ bitrateMbps: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>
          </div>

          {isExporting ? (
            <div className="space-y-3 pt-2">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-blue-300 font-medium">{exportStatus}</span>
                  <span className="font-mono-tabular text-white">{Math.round(exportProgress * 100)}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] transition-[width] duration-150"
                    style={{ width: `${Math.max(2, exportProgress * 100)}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={onCancelExport}
                className="w-full py-2 text-xs font-medium text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 rounded-lg cursor-pointer"
              >
                Cancelar exportación
              </button>
            </div>
          ) : (
            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={!hasVideo}
                onClick={onStartExport}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Exportar video
              </button>
              <button
                type="button"
                disabled={!hasVideo}
                onClick={onExportFrame}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-300 bg-[#181B23] hover:bg-white/[0.1] border border-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Guardar fotograma (PNG)
              </button>
            </div>
          )}

          <div className="sm:hidden pt-1">
            <PWAInstallButton />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-[356px] shrink-0 flex-col bg-[#12141A] border-l border-white/[0.08] min-h-0">
        <div className="flex items-center border-b border-white/[0.08] px-1.5 pt-1.5 gap-0.5 overflow-x-auto">
          {visibleTabs.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                className={`relative flex-1 min-w-fit flex flex-col items-center gap-1 px-1.5 py-2 text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#3B82F6]' : ''}`} />
                <span>{label}</span>
                {isActive && <span className="absolute bottom-0 left-1.5 right-1.5 h-0.5 bg-[#3B82F6] rounded-full" />}
              </button>
            );
          })}
        </div>
        <div className="flex-1 overflow-y-auto studio-scroll p-4">{tabContent}</div>
      </aside>

      {/* Mobile Android Bottom Sheet Drawer */}
      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-x-0 bottom-[60px] z-30 max-h-[52dvh] flex flex-col bg-[#12141A] border-t border-white/[0.12] rounded-t-2xl shadow-2xl">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07] shrink-0">
            <span className="text-xs font-semibold text-white">{activeTabMeta.label}</span>
            <button
              type="button"
              onClick={() => onMobileSheetToggle(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              aria-label="Ocultar panel"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto studio-scroll p-4">{tabContent}</div>
        </div>
      )}

      {/* Mobile Android Fixed Bottom Navigation Rail (scrollable for tools) */}
      <nav
        aria-label="Herramientas del editor"
        className="lg:hidden shrink-0 h-[60px] bg-[#101217] border-t border-white/[0.08] flex items-center gap-0.5 overflow-x-auto px-1 z-40 pb-[env(safe-area-inset-bottom)]"
      >
        {visibleTabs.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id && mobileSheetOpen;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleMobileTabClick(id)}
              className={`flex-1 min-w-[56px] h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer shrink-0 ${
                isActive ? 'text-[#60A5FA]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
