import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import {
  ActivePanelTab,
  CoverConfig,
  ExportOptions,
  ExtraAudioTrack,
  INITIAL_COVER_CONFIG,
  INITIAL_ORIGINAL_AUDIO,
  INITIAL_VIDEO_TRANSFORM,
  LogoConfig,
  OriginalAudioConfig,
  SelectedLayer,
  SocialExtractResponse,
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
import { captureFrameDataUrl, exportComposedVideo, exportFrameAsPng } from './utils/exportVideo';
import { generateSampleVideoFile } from './utils/sampleVideo';
import { configureAndroidSystemBars, listenForSharedLink } from './utils/nativeAndroid';
import { TopBar } from './components/TopBar';
import { CanvasPreview } from './components/CanvasPreview';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelinePanel } from './components/TimelinePanel';
import { SocialImportModal } from './components/SocialImportModal';

interface ToastMessage {
  kind: 'success' | 'info' | 'error';
  text: string;
}

export default function App() {
  const initialDefaultsRef = useRef(loadDefaultPreferences());

  const [activeTab, setActiveTab] = useState<ActivePanelTab>('format');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [selectedLayer, setSelectedLayer] = useState<SelectedLayer>('logo');
  const [isSocialModalOpen, setIsSocialModalOpen] = useState(false);
  const [sharedSocialUrl, setSharedSocialUrl] = useState('');

  const [videoSource, setVideoSource] = useState<VideoSource | null>(null);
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
  const exportAbortRef = useRef<AbortController | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const videoGainRef = useRef<GainNode | null>(null);
  const videoSourceConnectedRef = useRef(false);
  const activeTrackNodesRef = useRef<Map<string, { src: AudioBufferSourceNode; gain: GainNode }>>(new Map());
  const toastTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    void configureAndroidSystemBars();
    return listenForSharedLink((sharedUrl) => {
      setSharedSocialUrl(sharedUrl);
      setIsSocialModalOpen(true);
      showToast('info', 'Enlace recibido desde Android. Pulsa «Extraer y editar».');
    });
  }, [showToast]);

  const prevVideoUrlRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevVideoUrlRef.current;
    if (prev && prev !== videoSource?.url && prev.startsWith('blob:')) {
      URL.revokeObjectURL(prev);
    }
    prevVideoUrlRef.current = videoSource?.url || null;
  }, [videoSource?.url]);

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
      }));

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
      });

      setCurrentTime(0);
      setTrimStart(0);
      setTrimEnd(duration);
      setSelectedLayer('video');
      setMobileSheetOpen(false);

      if (videoRef.current) {
        videoRef.current.src = url;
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
    [stopAllExtraAudio],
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
    [videoSource, cover.includeLogo, logoImage, transform, logo, showToast],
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
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    setVideoSource(null);
    setCurrentTime(0);
    setTrimStart(0);
    setTrimEnd(0);
    setIsPlaying(false);
    setAudioTracks([]);
    setSelectedAudioId(null);
    setCover(INITIAL_COVER_CONFIG);
    setOriginalAudio(INITIAL_ORIGINAL_AUDIO);
    showToast('info', 'Espacio limpio. Tus valores predeterminados se mantienen activos.');
  }, [stopAllExtraAudio, showToast]);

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
      triggerBlobDownload(result.blob, `${baseName}_${aspectTag}.${result.extension}`);
      showToast('success', `Video exportado correctamente (${result.extension.toUpperCase()}).`);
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
    originalAudio,
    audioTracks,
    cover,
    exportOptions,
    stopAllExtraAudio,
    showToast,
  ]);

  const handleExportFrame = useCallback(() => {
    if (!videoSource) return;
    const blob = exportFrameAsPng(videoRef.current, logoImage, transform, logo, currentTime, videoSource.duration);
    if (!blob) {
      showToast('error', 'No se pudo capturar el fotograma.');
      return;
    }
    const baseName = videoSource.name.replace(/\.[^/.]+$/, '');
    triggerBlobDownload(blob, `${baseName}_fotograma.png`);
    showToast('success', 'Fotograma PNG guardado.');
  }, [videoSource, logoImage, transform, logo, currentTime, showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!videoSource || isSocialModalOpen) return;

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
        setTransform((prev) => ({ ...prev, flipH: !prev.flipH }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [videoSource, isSocialModalOpen, handleTogglePlay, currentTime, trimStart, trimEnd]);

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

      <TopBar
        hasVideo={Boolean(videoSource)}
        videoName={videoSource?.name || ''}
        aspectRatio={transform.aspectRatio}
        onOpenUpload={() => fileInputRef.current?.click()}
        onOpenSocialImport={() => setIsSocialModalOpen(true)}
        onResetProject={handleResetProject}
        onOpenExport={() => {
          setActiveTab('export');
          setMobileSheetOpen(true);
        }}
        isExporting={isExporting}
      />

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

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <main className="flex-1 min-w-0 min-h-0 flex flex-col">
          <CanvasPreview
            videoRef={videoRef}
            logoImage={logoImage}
            hasVideo={Boolean(videoSource)}
            isLoadingSample={isLoadingSample}
            transform={transform}
            logo={logo}
            currentTime={currentTime}
            duration={videoSource?.duration || 0}
            selectedLayer={selectedLayer}
            onSelectLayer={setSelectedLayer}
            onTransformChange={(patch) => setTransform((prev) => ({ ...prev, ...patch }))}
            onLogoChange={(patch) => setLogo((prev) => ({ ...prev, ...patch }))}
            onUploadFile={handleUploadVideoFile}
            onOpenUpload={() => fileInputRef.current?.click()}
            onOpenSocialImport={() => setIsSocialModalOpen(true)}
            onLoadSample={handleLoadSampleVideo}
          />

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
            onPlaybackRateChange={setPlaybackRate}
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
        </main>

        <InspectorPanel
          activeTab={activeTab}
          onTabChange={setActiveTab}
          mobileSheetOpen={mobileSheetOpen}
          onMobileSheetToggle={setMobileSheetOpen}
          hasVideo={Boolean(videoSource)}
          duration={videoSource?.duration || 0}
          currentTime={currentTime}
          trimStart={trimStart}
          trimEnd={trimEnd}
          thumbnails={videoSource?.thumbnails || []}
          transform={transform}
          onTransformChange={(patch) => setTransform((prev) => ({ ...prev, ...patch }))}
          onCropChange={(patch) => setTransform((prev) => ({ ...prev, crop: { ...prev.crop, ...patch } }))}
          onAdjustmentsChange={(patch) =>
            setTransform((prev) => ({ ...prev, adjustments: { ...prev.adjustments, ...patch } }))
          }
          onResetTransform={() =>
            setTransform((prev) => ({
              ...prev,
              zoom: 1,
              panX: 0,
              panY: 0,
              rotation: 0,
              flipH: false,
              flipV: false,
              crop: { top: 0, bottom: 0, left: 0, right: 0 },
            }))
          }
          logo={logo}
          onLogoChange={(patch) => setLogo((prev) => ({ ...prev, ...patch }))}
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
        />
      </div>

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
    </div>
  );
}
