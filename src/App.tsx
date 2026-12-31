import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import {
  ActivePanelTab,
  AutoTrackSensitivity,
  CoverConfig,
  createDefaultTextLayer,
  ExportCompleteResult,
  ExportOptions,
  ExtraAudioTrack,
  ImageExportOptions,
  ImageSource,
  INITIAL_AUTO_TRACK,
  INITIAL_COVER_CONFIG,
  INITIAL_FRAME_BORDER,
  INITIAL_IMAGE_EXPORT_OPTIONS,
  INITIAL_ORIGINAL_AUDIO,
  INITIAL_VIDEO_TRANSFORM,
  LogoConfig,
  OriginalAudioConfig,
  ProjectKind,
  SavedProjectSummary,
  SelectedLayer,
  SocialExtractResponse,
  TextLayer,
  VideoSource,
  VideoTransform,
} from './types/editor';
import {
  clearDefaultPreferences,
  getFactoryDefaultPreferences,
  loadDefaultPreferences,
  preferencesToLogoConfig,
  saveDefaultPreferences,
} from './utils/defaultLogo';
import {
  audioBufferToWav,
  decodeAudioFromArrayBuffer,
  generateVideoThumbnails,
  triggerBlobDownload,
  tryDecodeAudioFromUrl,
} from './utils/audioUtils';
import {
  captureFrameDataUrl,
  captureImageThumbnail,
  exportComposedImage,
  exportComposedVideo,
  exportFrameAsPng,
} from './utils/exportVideo';
import { generateSampleVideoFile } from './utils/sampleVideo';
import { generateSampleImage } from './utils/sampleImage';
import {
  configureAndroidSystemBars,
  listenForSharedLink,
  saveExportToGalleryAuto,
  shareExportedBlob,
} from './utils/nativeAndroid';
import { analyzeVideoAutoTrack } from './utils/autoTrack';
import {
  deleteProjectRecord,
  duplicateProjectRecord,
  listSavedProjects,
  loadProjectRecord,
  renameProjectRecord,
  saveProjectRecord,
  serializeAudioTrack,
} from './utils/projectStore';
import { TopBar } from './components/TopBar';
import { CanvasPreview } from './components/CanvasPreview';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelinePanel } from './components/TimelinePanel';
import { SocialImportModal } from './components/SocialImportModal';
import { ProjectsModal } from './components/ProjectsModal';
import { ExportCompleteModal } from './components/ExportCompleteModal';
import { UpdateModal } from './components/UpdateModal';
import { HomeHub } from './components/HomeHub';
import {
  downloadUpdateApk,
  fetchLatestRelease,
  getAutoDownloadPref,
  getInstalledAppInfo,
  InstalledAppInfo,
  installDownloadedApk,
  openDeviceDownloads,
  openExternalUrl,
  RemoteReleaseInfo,
  setAutoDownloadPref,
  UpdateStatus,
} from './utils/appUpdater';

interface ToastMessage {
  kind: 'success' | 'info' | 'error';
  text: string;
}

interface EditorSnapshot {
  transform: VideoTransform;
  logo: LogoConfig;
  textLayers: TextLayer[];
}

function createProjectId(): string {
  return `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const initialDefaultsRef = useRef(loadDefaultPreferences());

  const [appView, setAppView] = useState<'home' | 'editor'>(() =>
    typeof window !== 'undefined' && window.__CORTERAPIDO_SHARED_URL__ ? 'editor' : 'home',
  );
  const [editorMode, setEditorMode] = useState<ProjectKind>('video');
  const [activeTab, setActiveTab] = useState<ActivePanelTab>('format');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [selectedLayer, setSelectedLayer] = useState<SelectedLayer>('logo');
  const [isSocialModalOpen, setIsSocialModalOpen] = useState(false);
  const [sharedSocialUrl, setSharedSocialUrl] = useState('');

  // Project auto-save & history
  const [projectId, setProjectId] = useState<string>(() => createProjectId());
  const [projectTitle, setProjectTitle] = useState<string>('');
  const [projectsList, setProjectsList] = useState<SavedProjectSummary[]>([]);
  const [isProjectsModalOpen, setIsProjectsModalOpen] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const isRestoringRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const saveNowRef = useRef<() => Promise<void>>(async () => {});

  const [videoSource, setVideoSource] = useState<VideoSource | null>(null);
  const [imageSource, setImageSource] = useState<ImageSource | null>(null);
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [imageExportOptions, setImageExportOptions] = useState<ImageExportOptions>(
    INITIAL_IMAGE_EXPORT_OPTIONS,
  );
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  const [transform, setTransform] = useState<VideoTransform>(() => ({
    ...INITIAL_VIDEO_TRANSFORM,
    aspectRatio: initialDefaultsRef.current.aspectRatio,
    autoFrameMode: initialDefaultsRef.current.autoFrameMode,
    bgColor: initialDefaultsRef.current.bgColor,
    blurStrength: initialDefaultsRef.current.blurStrength,
  }));

  const [logo, setLogo] = useState<LogoConfig>(() =>
    preferencesToLogoConfig(initialDefaultsRef.current),
  );
  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null);

  const [textLayers, setTextLayers] = useState<TextLayer[]>([]);
  const selectedTextId =
    selectedLayer && typeof selectedLayer === 'object' && selectedLayer.kind === 'text'
      ? selectedLayer.id
      : null;

  const [originalAudio, setOriginalAudio] = useState<OriginalAudioConfig>(INITIAL_ORIGINAL_AUDIO);
  const [audioTracks, setAudioTracks] = useState<ExtraAudioTrack[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const [cover, setCover] = useState<CoverConfig>(INITIAL_COVER_CONFIG);

  const [currentTime, setCurrentTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopPreview, setLoopPreview] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);

  const [isAnalyzingTrack, setIsAnalyzingTrack] = useState(false);
  const [autoTrackProgress, setAutoTrackProgress] = useState(0);
  const autoTrackAbortRef = useRef<AbortController | null>(null);

  const [defaultsSavedNotice, setDefaultsSavedNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    resolution: '1080p',
    fps: 30,
    bitrateMbps: 8,
  });
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [exportResult, setExportResult] = useState<ExportCompleteResult | null>(null);
  const [isSharingExport, setIsSharingExport] = useState(false);
  const exportAbortRef = useRef<AbortController | null>(null);

  // Undo / Redo history stack for transform, logo, and text layers
  const undoStackRef = useRef<EditorSnapshot[]>([]);
  const redoStackRef = useRef<EditorSnapshot[]>([]);
  const lastHistoryPushRef = useRef<number>(0);
  const [historyMeta, setHistoryMeta] = useState<{ canUndo: boolean; canRedo: boolean }>({
    canUndo: false,
    canRedo: false,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const videoGainRef = useRef<GainNode | null>(null);
  const videoSourceConnectedRef = useRef(false);
  const activeTrackNodesRef = useRef<Map<string, { src: AudioBufferSourceNode; gain: GainNode }>>(new Map());
  const toastTimerRef = useRef<number | null>(null);

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: undoStackRef.current.length > 0,
      canRedo: redoStackRef.current.length > 0,
    });
  }, []);

  const recordHistorySnapshot = useCallback(
    (force = false) => {
      const now = Date.now();
      if (!force && now - lastHistoryPushRef.current < 450) return;
      lastHistoryPushRef.current = now;
      undoStackRef.current.push({
        transform: structuredClone(transform),
        logo: { ...logo },
        textLayers: textLayers.map((t) => ({ ...t })),
      });
      if (undoStackRef.current.length > 35) {
        undoStackRef.current.shift();
      }
      redoStackRef.current = [];
      syncHistoryMeta();
    },
    [transform, logo, textLayers, syncHistoryMeta],
  );

  const clearHistory = useCallback(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const showToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    setToast({ kind, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    if (!logo.dataUrl) {
      setLogoImage(null);
      return;
    }
    const img = new Image();
    img.onload = () => setLogoImage(img);
    img.onerror = () => setLogoImage(null);
    img.src = logo.dataUrl;
  }, [logo.dataUrl]);

  // Load recent saved projects on app launch (displayed directly on HomeHub)
  useEffect(() => {
    let alive = true;
    listSavedProjects().then((items) => {
      if (!alive) return;
      setProjectsList(items);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Load HTMLImageElement whenever imageSource changes
  useEffect(() => {
    if (!imageSource?.url) {
      setImageElement(null);
      return;
    }
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (alive) setImageElement(img);
    };
    img.onerror = () => {
      if (alive) setImageElement(null);
    };
    img.src = imageSource.url;
    return () => {
      alive = false;
    };
  }, [imageSource?.url]);

  useEffect(() => {
    void configureAndroidSystemBars();
    return listenForSharedLink((sharedUrl) => {
      setAppView('editor');
      setEditorMode('video');
      setIsProjectsModalOpen(false);
      setSharedSocialUrl(sharedUrl);
      setIsSocialModalOpen(true);
      showToast('info', 'Enlace recibido desde Android. Pulsa «Extraer y editar».');
    });
  }, [showToast]);

  // In-app Android auto-updater state (checks GitHub Releases automatically on launch)
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [appInfo, setAppInfo] = useState<InstalledAppInfo | null>(null);
  const [latestRelease, setLatestRelease] = useState<RemoteReleaseInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>('idle');
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateReceivedBytes, setUpdateReceivedBytes] = useState(0);
  const [updateTotalBytes, setUpdateTotalBytes] = useState(0);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [downloadedApkPath, setDownloadedApkPath] = useState<string | null>(null);
  const [downloadedApkInfo, setDownloadedApkInfo] = useState<string | null>(null);
  const [autoDownloadUpdates, setAutoDownloadUpdates] = useState<boolean>(() => getAutoDownloadPref());

  const runApkDownload = useCallback(
    async (release: RemoteReleaseInfo, silent = false) => {
      setUpdateStatus('downloading');
      setUpdateProgress(0);
      setUpdateReceivedBytes(0);
      setUpdateTotalBytes(release.sizeBytes || 0);
      setUpdateError(null);
      setDownloadedApkInfo(null);
      try {
        const res = await downloadUpdateApk(release, (p, recv, total) => {
          setUpdateProgress(p);
          setUpdateReceivedBytes(recv);
          if (total > 0) setUpdateTotalBytes(total);
        });
        setDownloadedApkPath(res.path);
        const savedInfo =
          res.downloadsMessage ||
          (res.savedToDownloads
            ? `Guardado en Descargas/${res.downloadsFilename || `CorteRapido-v${release.versionName}.apk`}`
            : null);
        setDownloadedApkInfo(savedInfo);
        setUpdateStatus('ready');
        showToast(
          'success',
          savedInfo
            ? `v${release.versionName} lista. ${savedInfo}`
            : `Actualización v${release.versionName} lista para instalar.`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al descargar la actualización.';
        setUpdateError(msg);
        setUpdateStatus('available');
        if (!silent) showToast('error', msg);
      }
    },
    [showToast],
  );

  const checkForUpdates = useCallback(
    async (silent = false) => {
      setUpdateStatus('checking');
      setUpdateError(null);
      try {
        const info = await getInstalledAppInfo();
        setAppInfo(info);
        const remote = await fetchLatestRelease(info.repo);
        setLatestRelease(remote);
        const hasNewer = remote.versionCode > info.versionCode;
        if (hasNewer) {
          if (info.isNative && getAutoDownloadPref()) {
            void runApkDownload(remote, silent);
          } else {
            setUpdateStatus('available');
            if (!silent) {
              showToast('info', `Nueva versión v${remote.versionName} disponible.`);
            }
          }
        } else {
          setUpdateStatus('up-to-date');
          if (!silent) showToast('success', 'Ya tienes la última versión.');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo comprobar actualizaciones.';
        setUpdateError(msg);
        setUpdateStatus('error');
        if (!silent) showToast('error', msg);
      }
    },
    [runApkDownload, showToast],
  );

  const handleInstallUpdate = useCallback(async () => {
    if (!downloadedApkPath) return;
    try {
      const res = await installDownloadedApk(downloadedApkPath);
      if (res.needsPermission) {
        setUpdateStatus('needs-permission');
        showToast('info', 'Permite instalar desde esta fuente y vuelve a pulsar Instalar.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo abrir el instalador.';
      setUpdateError(msg);
      showToast('error', msg);
    }
  }, [downloadedApkPath, showToast]);

  // Automatically check on launch inside Android APK (delayed slightly so startup stays instant)
  const startupUpdateCheckedRef = useRef(false);
  useEffect(() => {
    if (startupUpdateCheckedRef.current) return;
    startupUpdateCheckedRef.current = true;
    let active = true;
    let timerId: number | null = null;
    getInstalledAppInfo().then((info) => {
      if (!active) return;
      setAppInfo(info);
      if (!info.isNative) return;
      timerId = window.setTimeout(() => {
        if (active) void checkForUpdates(true);
      }, 2400);
    });
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [checkForUpdates]);

  const prevVideoUrlRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevVideoUrlRef.current;
    if (prev && prev !== videoSource?.url && prev.startsWith('blob:')) {
      URL.revokeObjectURL(prev);
    }
    prevVideoUrlRef.current = videoSource?.url || null;
  }, [videoSource?.url]);

  const prevImageUrlRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevImageUrlRef.current;
    if (prev && prev !== imageSource?.url && prev.startsWith('blob:')) {
      URL.revokeObjectURL(prev);
    }
    prevImageUrlRef.current = imageSource?.url || null;
  }, [imageSource?.url]);

  const prevExportPreviewRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevExportPreviewRef.current;
    if (prev && prev !== exportResult?.previewUrl && prev.startsWith('blob:')) {
      URL.revokeObjectURL(prev);
    }
    prevExportPreviewRef.current = exportResult?.previewUrl || null;
  }, [exportResult?.previewUrl]);

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    const ctx = audioCtxRef.current;
    if (videoRef.current && !videoSourceConnectedRef.current) {
      try {
        const src = ctx.createMediaElementSource(videoRef.current);
        const gain = ctx.createGain();
        gain.gain.value = originalAudio.muted ? 0 : originalAudio.volume;
        src.connect(gain);
        gain.connect(ctx.destination);
        videoGainRef.current = gain;
        videoSourceConnectedRef.current = true;
      } catch {
        // fallback directly on element volume
      }
    }
    return ctx;
  }, [originalAudio.muted, originalAudio.volume]);

  const stopAllExtraAudio = useCallback(() => {
    activeTrackNodesRef.current.forEach(({ src, gain }) => {
      try { src.stop(); } catch { /* ignore */ }
      try { src.disconnect(); } catch { /* ignore */ }
      try { gain.disconnect(); } catch { /* ignore */ }
    });
    activeTrackNodesRef.current.clear();
  }, []);

  const startAllExtraAudio = useCallback(
    (timelineTime: number, tracksOverride?: ExtraAudioTrack[]) => {
      stopAllExtraAudio();
      const tracks = tracksOverride ?? audioTracks;
      if (tracks.length === 0 || !videoSource) return;

      const ctx = ensureAudioContext();
      for (const track of tracks) {
        if (track.muted) continue;
        const src = ctx.createBufferSource();
        src.buffer = track.buffer;
        src.playbackRate.value = playbackRate;

        const trimS = Math.max(0, track.trimStartSec);
        const trimE = Math.min(track.buffer.duration, track.trimEndSec || track.buffer.duration);
        const playableDur = Math.max(0.05, trimE - trimS);
        const rel = timelineTime - track.offsetSec;

        const gain = ctx.createGain();
        gain.gain.value = track.volume;
        src.connect(gain);
        gain.connect(ctx.destination);

        if (rel >= 0) {
          if (track.loop) {
            src.loop = true;
            src.loopStart = trimS;
            src.loopEnd = trimE;
            src.start(ctx.currentTime, trimS + (rel % playableDur));
          } else {
            if (rel >= playableDur) continue;
            src.start(ctx.currentTime, trimS + rel, playableDur - rel);
          }
        } else {
          const delaySec = Math.max(0, -rel / playbackRate);
          if (track.loop) {
            src.loop = true;
            src.loopStart = trimS;
            src.loopEnd = trimE;
            src.start(ctx.currentTime + delaySec, trimS);
          } else {
            src.start(ctx.currentTime + delaySec, trimS, playableDur);
          }
        }

        activeTrackNodesRef.current.set(track.id, { src, gain });
      }
    },
    [audioTracks, videoSource, ensureAudioContext, playbackRate, stopAllExtraAudio],
  );

  // Sync original audio gain
  useEffect(() => {
    const target = originalAudio.muted ? 0 : originalAudio.volume;
    if (videoGainRef.current && audioCtxRef.current) {
      videoGainRef.current.gain.setTargetAtTime(target, audioCtxRef.current.currentTime, 0.02);
    } else if (videoRef.current) {
      videoRef.current.muted = originalAudio.muted;
      videoRef.current.volume = Math.min(1, Math.max(0, originalAudio.volume));
    }
  }, [originalAudio.muted, originalAudio.volume]);

  // Sync live volume/mute for every playing audio track
  useEffect(() => {
    if (!audioCtxRef.current) return;
    for (const track of audioTracks) {
      const node = activeTrackNodesRef.current.get(track.id);
      if (node) {
        node.gain.gain.setTargetAtTime(track.muted ? 0 : track.volume, audioCtxRef.current.currentTime, 0.02);
      }
    }
  }, [audioTracks]);

  // Sync playback rate
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
    activeTrackNodesRef.current.forEach(({ src }) => {
      src.playbackRate.value = playbackRate;
    });
  }, [playbackRate]);

  // Track video playhead & trim boundaries
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoSource) return;

    const onTimeUpdate = () => {
      const t = video.currentTime;
      setCurrentTime(t);

      if (videoGainRef.current && audioCtxRef.current && !originalAudio.muted && !video.paused) {
        let g = originalAudio.volume;
        const elapsed = Math.max(0, t - trimStart);
        const remaining = Math.max(0, trimEnd - t);
        if (originalAudio.fadeInSec > 0 && elapsed < originalAudio.fadeInSec) {
          g *= elapsed / originalAudio.fadeInSec;
        }
        if (originalAudio.fadeOutSec > 0 && remaining < originalAudio.fadeOutSec) {
          g *= remaining / originalAudio.fadeOutSec;
        }
        videoGainRef.current.gain.setTargetAtTime(Math.max(0, g), audioCtxRef.current.currentTime, 0.02);
      }

      if (t >= trimEnd && trimEnd > trimStart) {
        if (loopPreview) {
          video.currentTime = trimStart;
          setCurrentTime(trimStart);
          if (!video.paused) {
            startAllExtraAudio(trimStart);
          }
        } else {
          video.pause();
          stopAllExtraAudio();
          setIsPlaying(false);
        }
      }
    };

    const onEnded = () => {
      if (loopPreview) {
        video.currentTime = trimStart;
        video.play().catch(() => {});
        startAllExtraAudio(trimStart);
      } else {
        stopAllExtraAudio();
        setIsPlaying(false);
      }
    };

    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      setIsPlaying(false);
      stopAllExtraAudio();
    };

    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnded);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
    };
  }, [videoSource, trimStart, trimEnd, loopPreview, originalAudio, startAllExtraAudio, stopAllExtraAudio]);

  const loadVideoIntoEditor = useCallback(
    async (
      url: string,
      meta: {
        name: string;
        sourceType: VideoSource['sourceType'];
        platform?: string;
        author?: string;
        fileSizeBytes?: number;
        file?: File;
      },
    ) => {
      stopAllExtraAudio();
      setIsPlaying(false);

      const probe = document.createElement('video');
      probe.crossOrigin = 'anonymous';
      probe.preload = 'metadata';
      probe.src = url;

      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('Tiempo de espera agotado al leer el video.')), 15000);
        probe.onloadedmetadata = () => {
          window.clearTimeout(timer);
          resolve();
        };
        probe.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('No se pudo cargar este formato de video.'));
        };
      });

      const duration = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 10;
      const width = probe.videoWidth || 1080;
      const height = probe.videoHeight || 1920;
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      setTransform((prev) => ({
        ...prev,
        panX: 0,
        panY: 0,
        zoom: 1,
        flipH: false,
        flipV: false,
        rotation: 0,
        crop: { top: 0, bottom: 0, left: 0, right: 0 },
        autoTrack: INITIAL_AUTO_TRACK,
        playbackSpeed: 1,
        filterPreset: 'original',
        adjustments: { brightness: 100, contrast: 100, saturation: 100 },
      }));
      setPlaybackRate(1);

      const nextProjectId = createProjectId();
      setProjectId(nextProjectId);
      setProjectTitle(meta.name.replace(/\.[^/.]+$/, ''));
      setEditorMode('video');
      setAppView('editor');
      setTextLayers([]);
      clearHistory();

      setLogo((prev) => ({ ...prev, endSec: duration }));
      setOriginalAudio(INITIAL_ORIGINAL_AUDIO);
      setAudioTracks([]);
      setSelectedAudioId(null);
      setCover(INITIAL_COVER_CONFIG);

      setVideoSource({
        id,
        name: meta.name,
        url,
        sourceType: meta.sourceType,
        platform: meta.platform,
        author: meta.author,
        duration,
        width,
        height,
        hasAudio: true,
        audioBuffer: null,
        peaks: [],
        thumbnails: [],
        fileSizeBytes: meta.fileSizeBytes,
        blob: meta.file || null,
      });

      setCurrentTime(0);
      setTrimStart(0);
      setTrimEnd(duration);
      setSelectedLayer('video');
      setMobileSheetOpen(false);

      if (videoRef.current) {
        videoRef.current.src = url;
        videoRef.current.playbackRate = 1;
        videoRef.current.load();
      }

      generateVideoThumbnails(url, duration, 12).then((thumbs) => {
        if (thumbs.length > 0) {
          setVideoSource((curr) => (curr && curr.id === id ? { ...curr, thumbnails: thumbs } : curr));
        }
      });

      const decodePromise = meta.file
        ? meta.file.arrayBuffer().then(decodeAudioFromArrayBuffer).catch(() => null)
        : tryDecodeAudioFromUrl(url);

      decodePromise.then((decoded) => {
        if (!decoded) {
          setVideoSource((curr) => (curr && curr.id === id ? { ...curr, hasAudio: false } : curr));
        } else {
          setVideoSource((curr) =>
            curr && curr.id === id
              ? { ...curr, hasAudio: true, audioBuffer: decoded.buffer, peaks: decoded.peaks }
              : curr,
          );
        }
      });
    },
    [stopAllExtraAudio, clearHistory],
  );

  const handleUploadVideoFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('video/')) {
        showToast('error', 'Selecciona un archivo de video válido (MP4, WebM, MOV o MKV).');
        return;
      }
      try {
        const objectUrl = URL.createObjectURL(file);
        await loadVideoIntoEditor(objectUrl, {
          name: file.name,
          sourceType: 'upload',
          fileSizeBytes: file.size,
          file,
        });
        showToast('success', `Video cargado y autoencuadrado a ${transform.aspectRatio}.`);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'No se pudo cargar el video.');
      }
    },
    [loadVideoIntoEditor, showToast, transform.aspectRatio],
  );

  const loadImageIntoEditor = useCallback(
    (source: ImageSource) => {
      stopAllExtraAudio();
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
      setIsPlaying(false);
      setProjectId(createProjectId());
      setProjectTitle(source.name.replace(/\.[^/.]+$/, ''));
      setEditorMode('image');
      setAppView('editor');
      setImageSource(source);
      setVideoSource(null);
      setAudioTracks([]);
      setTextLayers([]);
      setCover(INITIAL_COVER_CONFIG);
      setTransform((prev) => ({
        ...prev,
        panX: 0,
        panY: 0,
        zoom: 1,
        flipH: false,
        flipV: false,
        rotation: 0,
        crop: { top: 0, bottom: 0, left: 0, right: 0 },
        autoTrack: INITIAL_AUTO_TRACK,
        playbackSpeed: 1,
        filterPreset: 'original',
        adjustments: { ...INITIAL_VIDEO_TRANSFORM.adjustments },
        frameBorder: INITIAL_FRAME_BORDER,
      }));
      setActiveTab((cur) => (cur === 'audio' || cur === 'cover' ? 'format' : cur));
      setSelectedLayer('video');
      setMobileSheetOpen(false);
      clearHistory();
    },
    [stopAllExtraAudio, clearHistory],
  );

  const handleUploadImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('error', 'Selecciona una imagen válida (PNG, JPG o WebP).');
        return;
      }
      try {
        const url = URL.createObjectURL(file);
        const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const probe = new Image();
          probe.onload = () => resolve({ w: probe.naturalWidth || 1080, h: probe.naturalHeight || 1080 });
          probe.onerror = () => reject(new Error('No se pudo leer la imagen.'));
          probe.src = url;
        });
        loadImageIntoEditor({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          url,
          width: dims.w,
          height: dims.h,
          sourceType: 'upload',
          fileSizeBytes: file.size,
          blob: file,
        });
        showToast('success', 'Imagen lista para editar.');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
      }
    },
    [loadImageIntoEditor, showToast],
  );

  const handleLoadSampleImage = useCallback(async () => {
    setIsLoadingSample(true);
    try {
      const sample = await generateSampleImage();
      loadImageIntoEditor(sample);
      showToast('success', 'Lienzo editorial listo para diseñar.');
    } catch {
      showToast('error', 'No se pudo crear el lienzo de prueba.');
    } finally {
      setIsLoadingSample(false);
    }
  }, [loadImageIntoEditor, showToast]);

  const handleEditCurrentFrameAsImage = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !videoSource) return;
    try {
      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = video.videoWidth || 1080;
      rawCanvas.height = video.videoHeight || 1920;
      const rctx = rawCanvas.getContext('2d');
      if (!rctx) return;
      rctx.drawImage(video, 0, 0, rawCanvas.width, rawCanvas.height);
      const blob = await new Promise<Blob | null>((resolve) => rawCanvas.toBlob(resolve, 'image/png'));
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const baseName = (projectTitle || videoSource.name).replace(/\.[^/.]+$/, '');
      stopAllExtraAudio();
      video.pause();
      setIsPlaying(false);
      setProjectId(createProjectId());
      setProjectTitle(`${baseName} (fotograma)`);
      setEditorMode('image');
      setImageSource({
        id: `img_frame_${Date.now()}`,
        name: `${baseName}_fotograma.png`,
        url,
        width: rawCanvas.width,
        height: rawCanvas.height,
        sourceType: 'frame',
        fileSizeBytes: blob.size,
        blob,
      });
      setVideoSource(null);
      setAudioTracks([]);
      setActiveTab((cur) => (cur === 'audio' || cur === 'cover' ? 'format' : cur));
      showToast('success', 'Fotograma abierto en el editor de imagen. Tus textos y logo siguen editables.');
    } catch {
      showToast('error', 'No se pudo capturar el fotograma.');
    }
  }, [videoSource, projectTitle, stopAllExtraAudio, showToast]);

  const handleLoadSampleVideo = useCallback(async () => {
    setIsLoadingSample(true);
    try {
      const sampleFile = await generateSampleVideoFile(5.5);
      await handleUploadVideoFile(sampleFile);
    } catch {
      showToast('error', 'No se pudo generar el clip de demostración.');
    } finally {
      setIsLoadingSample(false);
    }
  }, [handleUploadVideoFile, showToast]);

  const handleSocialExtracted = useCallback(
    async (result: SocialExtractResponse) => {
      if (!result.videoProxyUrl) return;
      try {
        await loadVideoIntoEditor(result.videoProxyUrl, {
          name: result.title || `video-${result.platform}.mp4`,
          sourceType: 'social',
          platform: result.platform,
          author: result.author,
        });
        showToast('success', `Video extraído de ${result.platform} y listo para editar.`);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'No se pudo reproducir el enlace extraído.');
      }
    },
    [loadVideoIntoEditor, showToast],
  );

  const handleUploadLogo = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('error', 'Sube una imagen PNG, WebP o SVG con fondo transparente.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setLogo((prev) => ({
            ...prev,
            enabled: true,
            dataUrl: reader.result as string,
            name: file.name,
            isDefault: false,
          }));
          setSelectedLayer('logo');
          showToast('success', 'Logo PNG actualizado.');
        }
      };
      reader.readAsDataURL(file);
    },
    [showToast],
  );

  const handleRestoreFactoryLogo = useCallback(() => {
    const factory = getFactoryDefaultPreferences();
    setLogo((prev) => ({ ...prev, ...factory.logo, enabled: true }));
    showToast('info', 'Logo predeterminado restaurado.');
  }, [showToast]);

  const handleSaveDefaults = useCallback(() => {
    const res = saveDefaultPreferences({
      aspectRatio: transform.aspectRatio,
      autoFrameMode: transform.autoFrameMode,
      bgColor: transform.bgColor,
      blurStrength: transform.blurStrength,
      logo: {
        enabled: logo.enabled,
        dataUrl: logo.dataUrl,
        name: logo.name,
        x: logo.x,
        y: logo.y,
        scale: logo.scale,
        opacity: logo.opacity,
        rotation: logo.rotation,
        isDefault: logo.isDefault,
      },
    });
    if (res.ok) {
      setDefaultsSavedNotice('Guardado');
      window.setTimeout(() => setDefaultsSavedNotice(null), 2600);
      showToast('success', 'Formato y logo PNG guardados como predeterminados.');
    } else {
      showToast('error', res.error || 'No se pudo guardar.');
    }
  }, [transform, logo, showToast]);

  const handleResetFactoryDefaults = useCallback(() => {
    const factory = clearDefaultPreferences();
    setTransform((prev) => ({
      ...prev,
      aspectRatio: factory.aspectRatio,
      autoFrameMode: factory.autoFrameMode,
      bgColor: factory.bgColor,
      blurStrength: factory.blurStrength,
    }));
    setLogo((prev) => ({ ...prev, ...factory.logo }));
    showToast('info', 'Valores predeterminados restablecidos.');
  }, [showToast]);

  const createTrackFromBuffer = (
    name: string,
    buffer: AudioBuffer,
    peaks: number[],
    sourceType: ExtraAudioTrack['sourceType'],
  ): ExtraAudioTrack => {
    const wavBlob = audioBufferToWav(buffer);
    const objectUrl = URL.createObjectURL(wavBlob);
    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      sourceType,
      objectUrl,
      duration: buffer.duration,
      buffer,
      peaks,
      volume: 1,
      muted: false,
      loop: false,
      offsetSec: 0,
      trimStartSec: 0,
      trimEndSec: buffer.duration,
      fadeInSec: 0,
      fadeOutSec: 0,
    };
  };

  // Detach original video audio straight into its own editable track below!
  const handleDetachOriginalAudio = useCallback(async () => {
    if (!videoSource) return;
    setIsProcessingAudio(true);
    setAudioError(null);
    try {
      let buffer = videoSource.audioBuffer || null;
      let peaks = videoSource.peaks;
      if (!buffer) {
        const decoded = await tryDecodeAudioFromUrl(videoSource.url);
        if (!decoded) {
          setAudioError('No se pudo separar el audio de este video.');
          return;
        }
        buffer = decoded.buffer;
        peaks = decoded.peaks;
      }
      const cleanName = `${videoSource.name.replace(/\.[^/.]+$/, '')} (separado).wav`;
      const newTrack = createTrackFromBuffer(cleanName, buffer, peaks, 'detached');
      setAudioTracks((prev) => [...prev, newTrack]);
      setSelectedAudioId(newTrack.id);
      setOriginalAudio((prev) => ({ ...prev, muted: true }));
      setActiveTab('audio');
      showToast('success', 'Audio separado en una pista independiente. Ya puedes recortarlo o dividirlo.');
    } catch {
      setAudioError('No se pudo separar el audio.');
    } finally {
      setIsProcessingAudio(false);
    }
  }, [videoSource, showToast]);

  // Split selected audio clip right at current playhead!
  const handleSplitSelectedAudio = useCallback(() => {
    if (!selectedAudioId) return;
    const target = audioTracks.find((t) => t.id === selectedAudioId);
    if (!target) return;

    const trimS = Math.max(0, target.trimStartSec);
    const trimE = Math.min(target.duration, target.trimEndSec || target.duration);
    const clipEndTimeline = target.offsetSec + (trimE - trimS);

    if (currentTime <= target.offsetSec + 0.15 || currentTime >= clipEndTimeline - 0.15) {
      showToast('info', 'Coloca el cabezal dentro de la pista de audio para dividirla.');
      return;
    }

    const splitPointInBuffer = trimS + (currentTime - target.offsetSec);
    const leftPart: ExtraAudioTrack = {
      ...target,
      trimEndSec: splitPointInBuffer,
    };
    const rightPart: ExtraAudioTrack = {
      ...target,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${target.name.replace(/\.wav$/i, '')} (2)`,
      offsetSec: currentTime,
      trimStartSec: splitPointInBuffer,
      trimEndSec: trimE,
    };

    setAudioTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === target.id);
      if (idx === -1) return prev;
      const next = [...prev];
      next.splice(idx, 1, leftPart, rightPart);
      return next;
    });
    setSelectedAudioId(rightPart.id);
    if (isPlaying && videoRef.current) {
      startAllExtraAudio(videoRef.current.currentTime);
    }
    showToast('success', 'Pista de audio dividida en dos partes independientes.');
  }, [selectedAudioId, audioTracks, currentTime, isPlaying, startAllExtraAudio, showToast]);

  const handleUploadExtraAudio = useCallback(
    async (file: File) => {
      setIsProcessingAudio(true);
      setAudioError(null);
      try {
        const ab = await file.arrayBuffer();
        const { buffer, peaks } = await decodeAudioFromArrayBuffer(ab);
        const newTrack = createTrackFromBuffer(file.name, buffer, peaks, 'upload');
        setAudioTracks((prev) => [...prev, newTrack]);
        setSelectedAudioId(newTrack.id);
        showToast('success', 'Audio añadido abajo en la línea de tiempo.');
      } catch {
        setAudioError('No se pudo decodificar este archivo de audio. Prueba con MP3, WAV o M4A.');
      } finally {
        setIsProcessingAudio(false);
      }
    },
    [showToast],
  );

  const handleExtractAudioFromVideoFile = useCallback(
    async (file: File) => {
      setIsProcessingAudio(true);
      setAudioError(null);
      try {
        const ab = await file.arrayBuffer();
        const { buffer, peaks } = await decodeAudioFromArrayBuffer(ab);
        const cleanName = file.name.replace(/\.[^/.]+$/, '') + ' (extraído).wav';
        const newTrack = createTrackFromBuffer(cleanName, buffer, peaks, 'extracted');
        setAudioTracks((prev) => [...prev, newTrack]);
        setSelectedAudioId(newTrack.id);
        showToast('success', 'Audio extraído del video y añadido como nueva pista.');
      } catch {
        setAudioError('No se pudo extraer audio de ese video.');
      } finally {
        setIsProcessingAudio(false);
      }
    },
    [showToast],
  );

  const handleAudioTrackChange = useCallback((id: string, patch: Partial<ExtraAudioTrack>) => {
    setAudioTracks((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, ...patch } : t));
      return next;
    });
  }, []);

  const handleRemoveAudioTrack = useCallback(
    (id: string) => {
      stopAllExtraAudio();
      setAudioTracks((prev) => {
        const removed = prev.find((t) => t.id === id);
        if (removed?.objectUrl && removed.objectUrl.startsWith('blob:')) {
          const sharedByAnother = prev.some((t) => t.id !== id && t.objectUrl === removed.objectUrl);
          if (!sharedByAnother) URL.revokeObjectURL(removed.objectUrl);
        }
        const next = prev.filter((t) => t.id !== id);
        if (selectedAudioId === id) {
          setSelectedAudioId(next[0]?.id || null);
        }
        return next;
      });
    },
    [selectedAudioId, stopAllExtraAudio],
  );

  const handleDownloadAudioTrackWav = useCallback(
    (id: string) => {
      const track = audioTracks.find((t) => t.id === id);
      if (!track) return;
      const blob = audioBufferToWav(track.buffer, track.trimStartSec, track.trimEndSec);
      const fname = track.name.toLowerCase().endsWith('.wav')
        ? track.name
        : `${track.name.replace(/\.[^/.]+$/, '')}.wav`;
      triggerBlobDownload(blob, fname);
      showToast('success', 'Descargando pista en formato WAV.');
    },
    [audioTracks, showToast],
  );

  // Video Cover Frame Picker
  const handleCaptureCoverAtTime = useCallback(
    (timeSec: number, includeLogoOverride?: boolean) => {
      const video = videoRef.current;
      if (!video || !videoSource) return;
      const clamped = Math.max(0, Math.min(videoSource.duration, timeSec));
      const useLogo = includeLogoOverride ?? cover.includeLogo;

      const doCapture = () => {
        const dataUrl = captureFrameDataUrl(
          video,
          logoImage,
          transform,
          logo,
          clamped,
          videoSource.duration,
          useLogo,
          textLayers,
        );
        if (dataUrl) {
          setCover((prev) => ({
            ...prev,
            enabled: true,
            timeSec: clamped,
            dataUrl,
            includeLogo: useLogo,
          }));
          showToast('success', `Carátula fijada en ${clamped.toFixed(1)}s.`);
        }
      };

      if (Math.abs(video.currentTime - clamped) < 0.04) {
        doCapture();
      } else {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          setCurrentTime(clamped);
          doCapture();
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = clamped;
      }
    },
    [videoSource, cover.includeLogo, logoImage, transform, logo, textLayers, showToast],
  );

  const handleDownloadCover = useCallback(() => {
    if (!cover.dataUrl || !videoSource) return;
    const [header, base64] = cover.dataUrl.split(',');
    const mime = header.match(/:(.*?);/)?.[1] || 'image/jpeg';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: mime });
    const baseName = videoSource.name.replace(/\.[^/.]+$/, '');
    triggerBlobDownload(blob, `${baseName}_caratula.jpg`);
    showToast('success', 'Carátula descargada (JPG).');
  }, [cover.dataUrl, videoSource, showToast]);

  const handleTogglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !videoSource) return;
    ensureAudioContext();

    if (video.paused) {
      let startAt = video.currentTime;
      if (startAt >= trimEnd - 0.05 || startAt < trimStart) {
        startAt = trimStart;
        video.currentTime = startAt;
        setCurrentTime(startAt);
      }
      video.play().then(() => startAllExtraAudio(startAt)).catch(() => {});
    } else {
      video.pause();
      stopAllExtraAudio();
    }
  }, [videoSource, ensureAudioContext, trimStart, trimEnd, startAllExtraAudio, stopAllExtraAudio]);

  const handleSeek = useCallback(
    (time: number) => {
      const video = videoRef.current;
      if (!video || !videoSource) return;
      const clamped = Math.max(0, Math.min(videoSource.duration, time));
      video.currentTime = clamped;
      setCurrentTime(clamped);
      if (!video.paused) {
        startAllExtraAudio(clamped);
      }
    },
    [videoSource, startAllExtraAudio],
  );

  const handleResetProject = useCallback(() => {
    stopAllExtraAudio();
    autoTrackAbortRef.current?.abort();
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    setProjectId(createProjectId());
    setProjectTitle('');
    setVideoSource(null);
    setImageSource(null);
    setCurrentTime(0);
    setTrimStart(0);
    setTrimEnd(0);
    setIsPlaying(false);
    setAudioTracks([]);
    setSelectedAudioId(null);
    setTextLayers([]);
    setCover(INITIAL_COVER_CONFIG);
    setOriginalAudio(INITIAL_ORIGINAL_AUDIO);
    setTransform((prev) => ({
      ...prev,
      panX: 0,
      panY: 0,
      zoom: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      crop: { top: 0, bottom: 0, left: 0, right: 0 },
      filterPreset: 'original',
      playbackSpeed: 1,
      autoTrack: INITIAL_AUTO_TRACK,
      frameBorder: INITIAL_FRAME_BORDER,
      adjustments: { ...INITIAL_VIDEO_TRANSFORM.adjustments },
    }));
    setPlaybackRate(1);
    setAutoSaveState('idle');
    clearHistory();
    showToast('info', 'Espacio limpio. Tus valores predeterminados se mantienen activos.');
  }, [stopAllExtraAudio, clearHistory, showToast]);

  // History-aware setters for transform, logo, and text layers
  const updateTransformWithHistory = useCallback(
    (patch: Partial<VideoTransform>) => {
      recordHistorySnapshot(false);
      if (typeof patch.playbackSpeed === 'number') {
        setPlaybackRate(patch.playbackSpeed);
      }
      setTransform((prev) => ({ ...prev, ...patch }));
    },
    [recordHistorySnapshot],
  );

  const updateLogoWithHistory = useCallback(
    (patch: Partial<LogoConfig>) => {
      recordHistorySnapshot(false);
      setLogo((prev) => ({ ...prev, ...patch }));
    },
    [recordHistorySnapshot],
  );

  const handleAddText = useCallback(
    (presetStyle?: Partial<TextLayer>) => {
      recordHistorySnapshot(true);
      const offsetY = Math.min(0.82, 0.22 + (textLayers.length % 4) * 0.14);
      const newLayer = createDefaultTextLayer({
        y: offsetY,
        endSec: videoSource?.duration || 0,
        ...presetStyle,
      });
      setTextLayers((prev) => [...prev, newLayer]);
      setSelectedLayer({ kind: 'text', id: newLayer.id });
      setActiveTab('text');
      setMobileSheetOpen(true);
    },
    [recordHistorySnapshot, textLayers.length, videoSource?.duration],
  );

  const handleUpdateText = useCallback(
    (id: string, patch: Partial<TextLayer>) => {
      recordHistorySnapshot(false);
      setTextLayers((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    [recordHistorySnapshot],
  );

  const handleDuplicateText = useCallback(
    (id: string) => {
      recordHistorySnapshot(true);
      setTextLayers((prev) => {
        const src = prev.find((t) => t.id === id);
        if (!src) return prev;
        const copy: TextLayer = {
          ...src,
          id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x: Math.min(0.9, src.x + 0.04),
          y: Math.min(0.9, src.y + 0.06),
        };
        setSelectedLayer({ kind: 'text', id: copy.id });
        return [...prev, copy];
      });
    },
    [recordHistorySnapshot],
  );

  const handleRemoveText = useCallback(
    (id: string) => {
      recordHistorySnapshot(true);
      setTextLayers((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (selectedTextId === id) {
          setSelectedLayer(next[0] ? { kind: 'text', id: next[0].id } : 'video');
        }
        return next;
      });
    },
    [recordHistorySnapshot, selectedTextId],
  );

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push({
      transform: structuredClone(transform),
      logo: { ...logo },
      textLayers: textLayers.map((t) => ({ ...t })),
    });
    setTransform(prev.transform);
    setPlaybackRate(prev.transform.playbackSpeed || 1);
    setLogo(prev.logo);
    setTextLayers(prev.textLayers);
    syncHistoryMeta();
  }, [transform, logo, textLayers, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push({
      transform: structuredClone(transform),
      logo: { ...logo },
      textLayers: textLayers.map((t) => ({ ...t })),
    });
    setTransform(next.transform);
    setPlaybackRate(next.transform.playbackSpeed || 1);
    setLogo(next.logo);
    setTextLayers(next.textLayers);
    syncHistoryMeta();
  }, [transform, logo, textLayers, syncHistoryMeta]);

  // Smart Auto-Tracking handlers
  const handleAnalyzeAutoTrack = useCallback(
    async (sensitivity: AutoTrackSensitivity = transform.autoTrack?.sensitivity || 'balanced') => {
      if (!videoSource) return;
      autoTrackAbortRef.current?.abort();
      const controller = new AbortController();
      autoTrackAbortRef.current = controller;
      setIsAnalyzingTrack(true);
      setAutoTrackProgress(0);
      try {
        const keyframes = await analyzeVideoAutoTrack(
          videoSource.url,
          videoSource.duration,
          sensitivity,
          (p) => setAutoTrackProgress(p),
          controller.signal,
        );
        recordHistorySnapshot(true);
        setTransform((prev) => ({
          ...prev,
          autoFrameMode: 'cover',
          panX: 0,
          panY: 0,
          autoTrack: {
            enabled: true,
            sensitivity,
            keyframes,
            analyzedAt: Date.now(),
          },
        }));
        showToast('success', `Auto-seguimiento activo (${keyframes.length} puntos analizados).`);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          showToast('info', 'Análisis de seguimiento cancelado.');
        } else {
          showToast('error', err instanceof Error ? err.message : 'No se pudo analizar el video.');
        }
      } finally {
        setIsAnalyzingTrack(false);
        setAutoTrackProgress(0);
        autoTrackAbortRef.current = null;
      }
    },
    [videoSource, transform.autoTrack?.sensitivity, recordHistorySnapshot, showToast],
  );

  const handleToggleAutoTrack = useCallback(
    (enabled: boolean) => {
      const existing = transform.autoTrack || INITIAL_AUTO_TRACK;
      if (enabled && existing.keyframes.length === 0 && videoSource) {
        void handleAnalyzeAutoTrack(existing.sensitivity);
        return;
      }
      recordHistorySnapshot(true);
      setTransform((prev) => ({
        ...prev,
        autoFrameMode: enabled ? 'cover' : prev.autoFrameMode,
        autoTrack: {
          ...(prev.autoTrack || INITIAL_AUTO_TRACK),
          enabled,
        },
      }));
      showToast('info', enabled ? 'Auto-seguimiento activado.' : 'Auto-seguimiento desactivado.');
    },
    [transform.autoTrack, videoSource, handleAnalyzeAutoTrack, recordHistorySnapshot, showToast],
  );

  // Continuous IndexedDB auto-save (supports both Video and Image projects)
  const persistCurrentProject = useCallback(async () => {
    if (isRestoringRef.current) return;
    if (editorMode === 'video' && !videoSource) return;
    if (editorMode === 'image' && !imageSource) return;

    setAutoSaveState('saving');
    try {
      const storedAudio = editorMode === 'video' ? audioTracks.map((t) => serializeAudioTrack(t)) : [];
      const thumb =
        editorMode === 'image'
          ? captureImageThumbnail(imageElement, logoImage, transform, logo, textLayers)
          : cover.dataUrl || videoSource?.thumbnails[0] || null;
      const fallbackTitle =
        editorMode === 'image'
          ? imageSource?.name.replace(/\.[^/.]+$/, '') || 'Imagen sin título'
          : videoSource?.name.replace(/\.[^/.]+$/, '') || 'Video sin título';

      const ok = await saveProjectRecord({
        id: projectId,
        kind: editorMode,
        title: projectTitle || fallbackTitle,
        updatedAt: Date.now(),
        thumbnailDataUrl: thumb,
        video:
          editorMode === 'video' && videoSource
            ? {
                id: videoSource.id,
                name: videoSource.name,
                sourceType: videoSource.sourceType,
                platform: videoSource.platform,
                author: videoSource.author,
                duration: videoSource.duration,
                width: videoSource.width,
                height: videoSource.height,
                hasAudio: videoSource.hasAudio,
                peaks: videoSource.peaks,
                thumbnails: videoSource.thumbnails,
                fileSizeBytes: videoSource.fileSizeBytes,
                blob: videoSource.blob || null,
                remoteUrl: videoSource.sourceType === 'social' ? videoSource.url : undefined,
              }
            : null,
        image:
          editorMode === 'image' && imageSource
            ? {
                id: imageSource.id,
                name: imageSource.name,
                sourceType: imageSource.sourceType,
                width: imageSource.width,
                height: imageSource.height,
                fileSizeBytes: imageSource.fileSizeBytes,
                blob: imageSource.blob || null,
              }
            : null,
        transform,
        logo,
        textLayers,
        originalAudio,
        audioTracks: storedAudio,
        cover,
        trimStart,
        trimEnd,
        exportOptions,
        imageExportOptions,
      });
      setAutoSaveState(ok ? 'saved' : 'idle');
      if (ok) {
        const list = await listSavedProjects();
        setProjectsList(list);
      }
    } catch {
      setAutoSaveState('idle');
    }
  }, [
    editorMode,
    videoSource,
    imageSource,
    imageElement,
    logoImage,
    projectId,
    projectTitle,
    transform,
    logo,
    textLayers,
    originalAudio,
    audioTracks,
    cover,
    trimStart,
    trimEnd,
    exportOptions,
    imageExportOptions,
  ]);

  useEffect(() => {
    saveNowRef.current = persistCurrentProject;
  }, [persistCurrentProject]);

  useEffect(() => {
    if (isRestoringRef.current) return;
    if (editorMode === 'video' && !videoSource) return;
    if (editorMode === 'image' && !imageSource) return;
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = window.setTimeout(() => {
      void persistCurrentProject();
    }, 1400);
    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, [
    editorMode,
    videoSource,
    imageSource,
    transform,
    logo,
    textLayers,
    originalAudio,
    audioTracks,
    cover,
    trimStart,
    trimEnd,
    exportOptions,
    imageExportOptions,
    persistCurrentProject,
  ]);

  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden') {
        void saveNowRef.current();
      }
    };
    const onPageHide = () => {
      void saveNowRef.current();
    };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  const handleOpenProject = useCallback(
    async (id: string) => {
      const record = await loadProjectRecord(id);
      if (!record) {
        showToast('error', 'No se pudo abrir este proyecto.');
        return;
      }
      stopAllExtraAudio();
      isRestoringRef.current = true;
      try {
        const recordKind: ProjectKind = record.kind || (record.image && !record.video ? 'image' : 'video');
        let nextVideo: VideoSource | null = null;
        let nextImage: ImageSource | null = null;

        if (recordKind === 'image') {
          if (!record.image?.blob) {
            showToast('error', 'La imagen original no está disponible localmente.');
            return;
          }
          nextImage = {
            id: record.image.id,
            name: record.image.name,
            url: URL.createObjectURL(record.image.blob),
            width: record.image.width,
            height: record.image.height,
            sourceType: record.image.sourceType,
            fileSizeBytes: record.image.fileSizeBytes,
            blob: record.image.blob,
          };
        } else if (record.video) {
          const url = record.video.blob
            ? URL.createObjectURL(record.video.blob)
            : record.video.remoteUrl || '';
          if (!url) {
            showToast('error', 'El archivo de video original no está disponible localmente.');
            return;
          }
          nextVideo = {
            id: record.video.id,
            name: record.video.name,
            url,
            sourceType: record.video.sourceType,
            platform: record.video.platform,
            author: record.video.author,
            duration: record.video.duration,
            width: record.video.width,
            height: record.video.height,
            hasAudio: record.video.hasAudio,
            peaks: record.video.peaks || [],
            thumbnails: record.video.thumbnails || [],
            fileSizeBytes: record.video.fileSizeBytes,
            blob: record.video.blob || null,
          };
        }

        const restoredTracks: ExtraAudioTrack[] = [];
        if (recordKind === 'video') {
          for (const t of record.audioTracks || []) {
            try {
              const ab = await t.wavBlob.arrayBuffer();
              const { buffer, peaks } = await decodeAudioFromArrayBuffer(ab);
              restoredTracks.push({
                id: t.id,
                name: t.name,
                sourceType: t.sourceType,
                objectUrl: URL.createObjectURL(t.wavBlob),
                duration: buffer.duration,
                buffer,
                peaks: t.peaks?.length ? t.peaks : peaks,
                volume: t.volume,
                muted: t.muted,
                loop: t.loop,
                offsetSec: t.offsetSec,
                trimStartSec: t.trimStartSec,
                trimEndSec: t.trimEndSec,
                fadeInSec: t.fadeInSec,
                fadeOutSec: t.fadeOutSec,
              });
            } catch {
              // Skip unreadable track
            }
          }
        }

        const mergedTransform: VideoTransform = {
          ...INITIAL_VIDEO_TRANSFORM,
          ...record.transform,
          crop: { ...INITIAL_VIDEO_TRANSFORM.crop, ...(record.transform?.crop || {}) },
          adjustments: { ...INITIAL_VIDEO_TRANSFORM.adjustments, ...(record.transform?.adjustments || {}) },
          autoTrack: { ...INITIAL_AUTO_TRACK, ...(record.transform?.autoTrack || {}) },
          frameBorder: { ...INITIAL_FRAME_BORDER, ...(record.transform?.frameBorder || {}) },
        };

        setProjectId(record.id);
        setProjectTitle(record.title);
        setEditorMode(recordKind);
        setAppView('editor');
        setVideoSource(nextVideo);
        setImageSource(nextImage);
        setTransform(mergedTransform);
        setPlaybackRate(mergedTransform.playbackSpeed || 1);
        setLogo(record.logo || preferencesToLogoConfig(initialDefaultsRef.current));
        setTextLayers(record.textLayers || []);
        setOriginalAudio(record.originalAudio || INITIAL_ORIGINAL_AUDIO);
        setAudioTracks(restoredTracks);
        setSelectedAudioId(restoredTracks[0]?.id || null);
        setCover(record.cover || INITIAL_COVER_CONFIG);
        setTrimStart(record.trimStart || 0);
        setTrimEnd(record.trimEnd || nextVideo?.duration || 0);
        setCurrentTime(record.trimStart || 0);
        setExportOptions(record.exportOptions || { resolution: '1080p', fps: 30, bitrateMbps: 8 });
        setImageExportOptions(record.imageExportOptions || INITIAL_IMAGE_EXPORT_OPTIONS);
        setActiveTab((cur) => (recordKind === 'image' && (cur === 'audio' || cur === 'cover') ? 'format' : cur));
        setSelectedLayer('video');
        clearHistory();
        setAutoSaveState('saved');

        if (videoRef.current && nextVideo) {
          videoRef.current.src = nextVideo.url;
          videoRef.current.playbackRate = mergedTransform.playbackSpeed || 1;
          videoRef.current.load();
          if (nextVideo.blob) {
            const vidId = nextVideo.id;
            nextVideo.blob
              .arrayBuffer()
              .then(decodeAudioFromArrayBuffer)
              .then((decoded) => {
                setVideoSource((curr) =>
                  curr && curr.id === vidId
                    ? { ...curr, audioBuffer: decoded.buffer, peaks: decoded.peaks }
                    : curr,
                );
              })
              .catch(() => {});
          }
        }
        showToast('success', `Proyecto «${record.title}» restaurado.`);
      } finally {
        window.setTimeout(() => {
          isRestoringRef.current = false;
        }, 300);
      }
    },
    [stopAllExtraAudio, clearHistory, showToast],
  );

  const handleRenameProject = useCallback(async (id: string, title: string) => {
    const ok = await renameProjectRecord(id, title);
    if (ok) {
      if (id === projectId) setProjectTitle(title);
      setProjectsList(await listSavedProjects());
    }
  }, [projectId]);

  const handleDuplicateProject = useCallback(async (id: string) => {
    const copy = await duplicateProjectRecord(id);
    if (copy) {
      setProjectsList(await listSavedProjects());
      showToast('success', 'Proyecto duplicado.');
    }
  }, [showToast]);

  const handleDeleteProject = useCallback(async (id: string) => {
    const ok = await deleteProjectRecord(id);
    if (ok) {
      const next = await listSavedProjects();
      setProjectsList(next);
      if (id === projectId) {
        setProjectId(createProjectId());
      }
      showToast('info', 'Proyecto eliminado.');
    }
  }, [projectId, showToast]);

  const handleStartExport = useCallback(async () => {
    if (!videoSource) return;
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      stopAllExtraAudio();
    }
    setActiveTab('export');
    setMobileSheetOpen(true);
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus('Iniciando…');

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportComposedVideo({
        videoUrl: videoSource.url,
        videoDuration: videoSource.duration,
        trimStart,
        trimEnd,
        transform,
        logo,
        logoImage,
        textLayers,
        originalAudio,
        audioTracks,
        cover,
        options: exportOptions,
        signal: controller.signal,
        onProgress: (p, label) => {
          setExportProgress(p);
          setExportStatus(label);
        },
      });
      const baseName = videoSource.name.replace(/\.[^/.]+$/, '');
      const aspectTag = transform.aspectRatio.replace(':', 'x');
      const filename = `${baseName}_${aspectTag}.${result.extension}`;

      setExportStatus('Guardando en galería…');
      const galleryOutcome = await saveExportToGalleryAuto(result.blob, filename);
      const previewUrl = URL.createObjectURL(result.blob);
      const speed = Math.max(0.5, Math.min(2, transform.playbackSpeed || 1));

      setExportResult({
        blob: result.blob,
        filename,
        extension: result.extension,
        mimeType: result.mimeType,
        durationSec: Math.max(0.1, (trimEnd - trimStart) / speed),
        resolution: exportOptions.resolution,
        savedToGallery: galleryOutcome.savedToGallery,
        galleryMessage: galleryOutcome.message,
        previewUrl,
      });
      showToast('success', galleryOutcome.message);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        showToast('info', 'Exportación cancelada.');
      } else {
        showToast('error', err instanceof Error ? err.message : 'No se pudo exportar el video.');
      }
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  }, [
    videoSource,
    trimStart,
    trimEnd,
    transform,
    logo,
    logoImage,
    textLayers,
    originalAudio,
    audioTracks,
    cover,
    exportOptions,
    stopAllExtraAudio,
    showToast,
  ]);

  const handleShareExportResult = useCallback(async () => {
    if (!exportResult) return;
    setIsSharingExport(true);
    try {
      await shareExportedBlob(exportResult.blob, exportResult.filename);
    } finally {
      setIsSharingExport(false);
    }
  }, [exportResult]);

  const handleSaveExportAgain = useCallback(async () => {
    if (!exportResult) return;
    const outcome = await saveExportToGalleryAuto(exportResult.blob, exportResult.filename);
    showToast('success', outcome.message);
  }, [exportResult, showToast]);

  const handleExportImage = useCallback(async () => {
    if (!imageElement || !imageSource) return;
    try {
      const result = await exportComposedImage({
        image: imageElement,
        logoImage,
        transform,
        logo,
        textLayers,
        options: imageExportOptions,
      });
      if (!result) {
        showToast('error', 'No se pudo exportar la imagen.');
        return;
      }
      const baseName = (projectTitle || imageSource.name).replace(/\.[^/.]+$/, '');
      const aspectTag = transform.aspectRatio.replace(':', 'x');
      const filename = `${baseName}_${aspectTag}.${result.extension}`;
      const galleryOutcome = await saveExportToGalleryAuto(result.blob, filename);
      const previewUrl = URL.createObjectURL(result.blob);
      setExportResult({
        kind: 'image',
        blob: result.blob,
        filename,
        extension: result.extension,
        mimeType: result.mimeType,
        durationSec: 0,
        resolution: '1080p',
        width: result.width,
        height: result.height,
        savedToGallery: galleryOutcome.savedToGallery,
        galleryMessage: galleryOutcome.message,
        previewUrl,
      });
      showToast('success', galleryOutcome.message);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'No se pudo exportar la imagen.');
    }
  }, [imageElement, imageSource, logoImage, transform, logo, textLayers, imageExportOptions, projectTitle, showToast]);

  const handleGoHome = useCallback(async () => {
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      stopAllExtraAudio();
    }
    await saveNowRef.current();
    setProjectsList(await listSavedProjects());
    setAppView('home');
  }, [stopAllExtraAudio]);

  const handleQuickTrim = useCallback(
    (seconds: number | null) => {
      if (!videoSource) return;
      if (seconds === null) {
        setTrimStart(0);
        setTrimEnd(videoSource.duration);
        showToast('info', 'Recorte restablecido a todo el video.');
      } else {
        const end = Math.min(videoSource.duration, currentTime + seconds);
        const start = Math.max(0, end - seconds);
        setTrimStart(start);
        setTrimEnd(end);
        showToast('success', `Clip recortado a ${Math.round(end - start)} s.`);
      }
    },
    [videoSource, currentTime, showToast],
  );

  const handleExportFrame = useCallback(() => {
    if (!videoSource) return;
    const blob = exportFrameAsPng(
      videoRef.current,
      logoImage,
      transform,
      logo,
      currentTime,
      videoSource.duration,
      textLayers,
    );
    if (!blob) {
      showToast('error', 'No se pudo capturar el fotograma.');
      return;
    }
    const baseName = videoSource.name.replace(/\.[^/.]+$/, '');
    triggerBlobDownload(blob, `${baseName}_fotograma.png`);
    showToast('success', 'Fotograma PNG guardado.');
  }, [videoSource, logoImage, transform, logo, currentTime, textLayers, showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (isSocialModalOpen || isProjectsModalOpen || exportResult) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (!videoSource) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'i' || e.key === 'I') {
        setTrimStart(Math.min(currentTime, trimEnd - 0.2));
      } else if (e.key === 'o' || e.key === 'O') {
        setTrimEnd(Math.max(currentTime, trimStart + 0.2));
      } else if (e.key === 'm' || e.key === 'M') {
        setOriginalAudio((prev) => ({ ...prev, muted: !prev.muted }));
      } else if (e.key === 'h' || e.key === 'H') {
        updateTransformWithHistory({ flipH: !transform.flipH });
      } else if (e.key === 't' || e.key === 'T') {
        handleAddText();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    videoSource,
    isSocialModalOpen,
    isProjectsModalOpen,
    exportResult,
    handleTogglePlay,
    handleUndo,
    handleRedo,
    handleAddText,
    updateTransformWithHistory,
    transform.flipH,
    currentTime,
    trimStart,
    trimEnd,
  ]);

  const hasActiveMedia = editorMode === 'image' ? Boolean(imageSource) : Boolean(videoSource);
  const activeMediaName =
    projectTitle || (editorMode === 'image' ? imageSource?.name : videoSource?.name) || '';

  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-[#0B0C0F] text-[#F1F3F5] overflow-hidden">
      <video ref={videoRef} crossOrigin="anonymous" playsInline preload="auto" className="hidden" />

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.mkv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleUploadVideoFile(file);
          e.target.value = '';
        }}
      />

      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleUploadImageFile(file);
          e.target.value = '';
        }}
      />

      {appView === 'home' ? (
        <div className="flex-1 overflow-y-auto studio-scroll">
          <HomeHub
            projects={projectsList}
            currentProjectId={hasActiveMedia ? projectId : null}
            updateState={
              updateStatus === 'downloading'
                ? 'downloading'
                : updateStatus === 'ready' || updateStatus === 'needs-permission'
                  ? 'ready'
                  : updateStatus === 'available'
                    ? 'available'
                    : updateStatus === 'checking'
                      ? 'checking'
                      : 'idle'
            }
            onStartVideoUpload={() => fileInputRef.current?.click()}
            onStartImageUpload={() => imageInputRef.current?.click()}
            onOpenSocialImport={() => {
              setEditorMode('video');
              setIsSocialModalOpen(true);
            }}
            onTryDemoVideo={() => void handleLoadSampleVideo()}
            onTryDemoImage={() => void handleLoadSampleImage()}
            onOpenProject={(id) => void handleOpenProject(id)}
            onRenameProject={(id, title) => void handleRenameProject(id, title)}
            onDuplicateProject={(id) => void handleDuplicateProject(id)}
            onDeleteProject={(id) => void handleDeleteProject(id)}
            onOpenUpdater={() => {
              setIsUpdateModalOpen(true);
              if (updateStatus === 'idle') {
                void checkForUpdates(true);
              }
            }}
            hasActiveSession={hasActiveMedia}
            activeSessionKind={editorMode}
            onReturnToEditor={() => setAppView('editor')}
          />
        </div>
      ) : (
        <>
          <TopBar
            mode={editorMode}
            hasVideo={hasActiveMedia}
            videoName={activeMediaName}
            aspectRatio={transform.aspectRatio}
            projectCount={projectsList.length}
            autoSaveState={autoSaveState}
            canUndo={historyMeta.canUndo}
            canRedo={historyMeta.canRedo}
            updateState={
              updateStatus === 'downloading'
                ? 'downloading'
                : updateStatus === 'ready' || updateStatus === 'needs-permission'
                  ? 'ready'
                  : updateStatus === 'available'
                    ? 'available'
                    : 'none'
            }
            onGoHome={() => void handleGoHome()}
            onOpenUpdates={() => {
              setIsUpdateModalOpen(true);
              if (updateStatus === 'idle') {
                void checkForUpdates(true);
              }
            }}
            onOpenProjects={() => {
              listSavedProjects().then(setProjectsList);
              setIsProjectsModalOpen(true);
            }}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onOpenUpload={() =>
              editorMode === 'image' ? imageInputRef.current?.click() : fileInputRef.current?.click()
            }
            onOpenSocialImport={() => setIsSocialModalOpen(true)}
            onResetProject={handleResetProject}
            onOpenExport={() => {
              setActiveTab('export');
              setMobileSheetOpen(true);
            }}
            isExporting={isExporting}
          />

          {/* Non-intrusive ready-to-install banner inside Android APK */}
          {(updateStatus === 'ready' || updateStatus === 'needs-permission') &&
            latestRelease &&
            !isUpdateModalOpen && (
              <div className="shrink-0 px-3 sm:px-5 py-2 bg-emerald-500/15 border-b border-emerald-500/30 flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-emerald-200 truncate">
                  {downloadedApkInfo
                    ? `v${latestRelease.versionName} guardada en Descargas`
                    : `Actualización v${latestRelease.versionName} descargada y lista`}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleInstallUpdate}
                    className="px-3 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Instalar
                  </button>
                  <button
                    type="button"
                    onClick={() => void openDeviceDownloads()}
                    className="text-xs text-blue-200 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    Descargas
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsUpdateModalOpen(true)}
                    className="text-xs text-emerald-200/80 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    Ver
                  </button>
                </div>
              </div>
            )}

          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            <main className="flex-1 min-w-0 min-h-0 flex flex-col">
              <CanvasPreview
                mode={editorMode}
                videoRef={videoRef}
                imageElement={imageElement}
                logoImage={logoImage}
                hasVideo={Boolean(videoSource)}
                isLoadingSample={isLoadingSample}
                transform={transform}
                logo={logo}
                textLayers={textLayers}
                currentTime={currentTime}
                duration={videoSource?.duration || 0}
                selectedLayer={selectedLayer}
                onSelectLayer={setSelectedLayer}
                onTransformChange={updateTransformWithHistory}
                onLogoChange={updateLogoWithHistory}
                onUpdateText={handleUpdateText}
                onUploadFile={handleUploadVideoFile}
                onUploadImageFile={handleUploadImageFile}
                onOpenUpload={() =>
                  editorMode === 'image' ? imageInputRef.current?.click() : fileInputRef.current?.click()
                }
                onOpenSocialImport={() => setIsSocialModalOpen(true)}
                onLoadSample={handleLoadSampleVideo}
                onLoadSampleImage={handleLoadSampleImage}
              />

              {editorMode === 'video' && (
                <TimelinePanel
                  hasVideo={Boolean(videoSource)}
                  duration={videoSource?.duration || 0}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  loopPreview={loopPreview}
                  playbackRate={playbackRate}
                  trimStart={trimStart}
                  trimEnd={trimEnd}
                  thumbnails={videoSource?.thumbnails || []}
                  originalPeaks={videoSource?.peaks || []}
                  originalAudio={originalAudio}
                  videoHasAudio={videoSource?.hasAudio ?? true}
                  audioTracks={audioTracks}
                  selectedAudioId={selectedAudioId}
                  logo={logo}
                  cover={cover}
                  onSeek={handleSeek}
                  onTogglePlay={handleTogglePlay}
                  onToggleLoop={() => setLoopPreview((v) => !v)}
                  onPlaybackRateChange={(spd) => {
                    setPlaybackRate(spd);
                    setTransform((prev) => ({ ...prev, playbackSpeed: spd }));
                  }}
                  onTrimChange={(s, e) => {
                    setTrimStart(s);
                    setTrimEnd(e);
                  }}
                  onSelectAudioTrack={setSelectedAudioId}
                  onDetachOriginalAudio={handleDetachOriginalAudio}
                  onSplitSelectedAudio={handleSplitSelectedAudio}
                  onAudioTrackChange={handleAudioTrackChange}
                  onToggleMuteOriginal={() => setOriginalAudio((prev) => ({ ...prev, muted: !prev.muted }))}
                  onToggleMuteTrack={(id) => {
                    const target = audioTracks.find((t) => t.id === id);
                    if (target) handleAudioTrackChange(id, { muted: !target.muted });
                  }}
                />
              )}
            </main>

            <InspectorPanel
              mode={editorMode}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              mobileSheetOpen={mobileSheetOpen}
              onMobileSheetToggle={setMobileSheetOpen}
              hasVideo={hasActiveMedia}
              duration={videoSource?.duration || 0}
              currentTime={currentTime}
              trimStart={trimStart}
              trimEnd={trimEnd}
              thumbnails={videoSource?.thumbnails || []}
              transform={transform}
              onTransformChange={updateTransformWithHistory}
              onCropChange={(patch) => {
                recordHistorySnapshot(false);
                setTransform((prev) => ({ ...prev, crop: { ...prev.crop, ...patch } }));
              }}
              onAdjustmentsChange={(patch) => {
                recordHistorySnapshot(false);
                setTransform((prev) => ({ ...prev, adjustments: { ...prev.adjustments, ...patch } }));
              }}
              onResetTransform={() => {
                recordHistorySnapshot(true);
                setTransform((prev) => ({
                  ...prev,
                  zoom: 1,
                  panX: 0,
                  panY: 0,
                  rotation: 0,
                  flipH: false,
                  flipV: false,
                  crop: { top: 0, bottom: 0, left: 0, right: 0 },
                }));
              }}
              logo={logo}
              onLogoChange={updateLogoWithHistory}
              onUploadLogo={handleUploadLogo}
              onRestoreFactoryLogo={handleRestoreFactoryLogo}
              originalAudio={originalAudio}
              onOriginalAudioChange={(patch) => setOriginalAudio((prev) => ({ ...prev, ...patch }))}
              videoHasAudio={videoSource?.hasAudio ?? true}
              audioTracks={audioTracks}
              selectedAudioId={selectedAudioId}
              onSelectAudioTrack={setSelectedAudioId}
              isProcessingAudio={isProcessingAudio}
              audioError={audioError}
              onDetachOriginalAudio={handleDetachOriginalAudio}
              onSplitSelectedAudio={handleSplitSelectedAudio}
              onUploadExtraAudio={handleUploadExtraAudio}
              onExtractAudioFromVideoFile={handleExtractAudioFromVideoFile}
              onAudioTrackChange={handleAudioTrackChange}
              onRemoveAudioTrack={handleRemoveAudioTrack}
              onDownloadAudioTrackWav={handleDownloadAudioTrackWav}
              cover={cover}
              onCoverChange={(patch) => setCover((prev) => ({ ...prev, ...patch }))}
              onCaptureCoverAtTime={handleCaptureCoverAtTime}
              onDownloadCover={handleDownloadCover}
              onClearCover={() => setCover(INITIAL_COVER_CONFIG)}
              onSeek={handleSeek}
              onSaveDefaults={handleSaveDefaults}
              onResetFactoryDefaults={handleResetFactoryDefaults}
              defaultsSavedNotice={defaultsSavedNotice}
              exportOptions={exportOptions}
              onExportOptionsChange={(patch) => setExportOptions((prev) => ({ ...prev, ...patch }))}
              isExporting={isExporting}
              exportProgress={exportProgress}
              exportStatus={exportStatus}
              onStartExport={handleStartExport}
              onCancelExport={() => exportAbortRef.current?.abort()}
              onExportFrame={handleExportFrame}
              textLayers={textLayers}
              selectedTextId={selectedTextId}
              onSelectText={(id) => setSelectedLayer(id ? { kind: 'text', id } : 'video')}
              onAddText={handleAddText}
              onUpdateText={handleUpdateText}
              onDuplicateText={handleDuplicateText}
              onRemoveText={handleRemoveText}
              isAnalyzingTrack={isAnalyzingTrack}
              autoTrackProgress={autoTrackProgress}
              onAnalyzeAutoTrack={handleAnalyzeAutoTrack}
              onCancelAutoTrack={() => autoTrackAbortRef.current?.abort()}
              onToggleAutoTrack={handleToggleAutoTrack}
              imageExportOptions={imageExportOptions}
              onImageExportOptionsChange={(patch) =>
                setImageExportOptions((prev) => ({ ...prev, ...patch }))
              }
              onExportImage={() => void handleExportImage()}
              onEditFrameAsImage={() => void handleEditCurrentFrameAsImage()}
              onQuickTrim={handleQuickTrim}
            />
          </div>
        </>
      )}

      {toast && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] flex items-center gap-2 px-3.5 py-2.5 rounded-lg border shadow-xl text-xs font-medium backdrop-blur-sm ${
            toast.kind === 'error'
              ? 'bg-[#2A1418]/95 border-red-500/35 text-red-200'
              : toast.kind === 'success'
                ? 'bg-[#0F241D]/95 border-emerald-500/35 text-emerald-200'
                : 'bg-[#181B23]/95 border-white/15 text-slate-100'
          }`}
          role="status"
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-blue-400 shrink-0" />
          )}
          <span className="truncate">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <SocialImportModal
        isOpen={isSocialModalOpen}
        initialUrl={sharedSocialUrl}
        onClose={() => {
          setIsSocialModalOpen(false);
          setSharedSocialUrl('');
        }}
        onExtracted={handleSocialExtracted}
        onFallbackUpload={() => fileInputRef.current?.click()}
      />

      <ProjectsModal
        isOpen={isProjectsModalOpen}
        projects={projectsList}
        activeProjectId={hasActiveMedia ? projectId : null}
        onClose={() => setIsProjectsModalOpen(false)}
        onNewProject={handleResetProject}
        onOpenProject={handleOpenProject}
        onRenameProject={handleRenameProject}
        onDuplicateProject={handleDuplicateProject}
        onDeleteProject={handleDeleteProject}
      />

      <ExportCompleteModal
        result={exportResult}
        isSharing={isSharingExport}
        onShare={handleShareExportResult}
        onSaveAgain={handleSaveExportAgain}
        onClose={() => setExportResult(null)}
      />

      <UpdateModal
        isOpen={isUpdateModalOpen}
        appInfo={appInfo}
        release={latestRelease}
        status={updateStatus}
        progress={updateProgress}
        receivedBytes={updateReceivedBytes}
        totalBytes={updateTotalBytes}
        errorMessage={updateError}
        savedDownloadsMessage={downloadedApkInfo}
        autoDownload={autoDownloadUpdates}
        onToggleAutoDownload={(next) => {
          setAutoDownloadUpdates(next);
          setAutoDownloadPref(next);
        }}
        onCheckNow={() => void checkForUpdates(false)}
        onDownload={() => {
          if (latestRelease) void runApkDownload(latestRelease, false);
        }}
        onInstall={() => void handleInstallUpdate()}
        onOpenDownloads={() => {
          void openDeviceDownloads().then((opened) => {
            if (!opened) {
              showToast('info', 'Abre la app Archivos > Descargas para instalar el APK manualmente.');
            }
          });
        }}
        onOpenReleasePage={() => {
          if (latestRelease?.releaseUrl) void openExternalUrl(latestRelease.releaseUrl);
        }}
        onClose={() => setIsUpdateModalOpen(false)}
      />
    </div>
  );
}
