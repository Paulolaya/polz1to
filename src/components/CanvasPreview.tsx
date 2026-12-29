import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link2, Loader2, PlaySquare, Upload } from 'lucide-react';
import { getPresetById, LogoConfig, SelectedLayer, VideoTransform } from '../types/editor';
import { getLogoBoundingBox, renderCompositionFrame } from '../utils/canvasRenderer';

interface CanvasPreviewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  logoImage: HTMLImageElement | null;
  hasVideo: boolean;
  isLoadingSample: boolean;
  transform: VideoTransform;
  logo: LogoConfig;
  currentTime: number;
  duration: number;
  selectedLayer: SelectedLayer;
  onSelectLayer: (layer: SelectedLayer) => void;
  onTransformChange: (patch: Partial<VideoTransform>) => void;
  onLogoChange: (patch: Partial<LogoConfig>) => void;
  onUploadFile: (file: File) => void;
  onOpenUpload: () => void;
  onOpenSocialImport: () => void;
  onLoadSample: () => void;
}

type DragMode = 'video-pan' | 'logo-move' | 'logo-resize' | null;

export function CanvasPreview({
  videoRef,
  logoImage,
  hasVideo,
  isLoadingSample,
  transform,
  logo,
  currentTime,
  duration,
  selectedLayer,
  onSelectLayer,
  onTransformChange,
  onLogoChange,
  onUploadFile,
  onOpenUpload,
  onOpenSocialImport,
  onLoadSample,
}: CanvasPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 400, h: 711 });
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [dragMode, setDragMode] = useState<DragMode>(null);

  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
    logoX: number;
    logoY: number;
    logoScale: number;
    logoCenterClientDist: number;
  } | null>(null);

  const preset = getPresetById(transform.aspectRatio);

  // Measure available viewport area and fit canvas cleanly with exact aspect ratio
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const pad = rect.width < 640 ? 10 : 28;
      const availW = Math.max(160, rect.width - pad * 2);
      const availH = Math.max(160, rect.height - pad * 2);
      const targetRatio = preset.ratio;

      let w = availW;
      let h = w / targetRatio;
      if (h > availH) {
        h = availH;
        w = h * targetRatio;
      }
      setStageSize({ w: Math.round(w), h: Math.round(h) });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [preset.ratio]);

  // Draw frame on canvas (runs on animation loop while playing + whenever state changes)
  const renderNow = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(2, Math.round(stageSize.w * dpr));
    const ch = Math.max(2, Math.round(stageSize.h * dpr));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderCompositionFrame({
      ctx,
      canvasWidth: cw,
      canvasHeight: ch,
      video: hasVideo ? videoRef.current : null,
      logoImage,
      transform,
      logo,
      currentTime,
      duration,
      showGuides: hasVideo,
      selectedLayer: hasVideo ? selectedLayer : null,
      isDragging: Boolean(dragMode),
    });
  }, [stageSize, hasVideo, videoRef, logoImage, transform, logo, currentTime, duration, selectedLayer, dragMode]);

  useEffect(() => {
    if (!hasVideo) {
      renderNow();
      return;
    }
    let rafId = 0;
    const tick = () => {
      renderNow();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hasVideo, renderNow]);

  const getPointerCanvasNorm = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { nx: 0.5, ny: 0.5, px: 0, py: 0, cw: 1, ch: 1 };
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return {
      nx: px / rect.width,
      ny: py / rect.height,
      px,
      py,
      cw: rect.width,
      ch: rect.height,
    };
  };

  const hitTestLogo = (px: number, py: number, cw: number, ch: number): 'corner' | 'body' | null => {
    if (!logo.enabled || !logoImage) return null;
    const box = getLogoBoundingBox(cw, ch, logoImage, logo);
    if (!box) return null;
    const pad = 8;
    const isLogoInTimeRange =
      logo.fullDuration || (currentTime >= logo.startSec && currentTime <= (logo.endSec > 0 ? logo.endSec : duration || Infinity));
    if (!isLogoInTimeRange) return null;

    // Transform pointer into logo local coords to handle rotation
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const rad = (-logo.rotation * Math.PI) / 180;
    const dx = px - cx;
    const dy = py - cy;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    const halfW = box.w / 2 + pad;
    const halfH = box.h / 2 + pad;

    // Check corner handles first when selected
    if (selectedLayer === 'logo') {
      const handleRadius = 14;
      const corners = [
        [-halfW, -halfH],
        [halfW, -halfH],
        [-halfW, halfH],
        [halfW, halfH],
      ];
      for (const [hx, hy] of corners) {
        if (Math.hypot(lx - hx, ly - hy) <= handleRadius) {
          return 'corner';
        }
      }
    }

    if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) {
      return 'body';
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!hasVideo) return;
    const { px, py, cw, ch } = getPointerCanvasNorm(e.clientX, e.clientY);
    const logoHit = hitTestLogo(px, py, cw, ch);
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!canvasRect) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    if (logoHit === 'corner') {
      onSelectLayer('logo');
      const cx = canvasRect.left + logo.x * cw;
      const cy = canvasRect.top + logo.y * ch;
      setDragMode('logo-resize');
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: transform.panX,
        panY: transform.panY,
        logoX: logo.x,
        logoY: logo.y,
        logoScale: logo.scale,
        logoCenterClientDist: Math.max(12, Math.hypot(e.clientX - cx, e.clientY - cy)),
      };
    } else if (logoHit === 'body') {
      onSelectLayer('logo');
      setDragMode('logo-move');
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: transform.panX,
        panY: transform.panY,
        logoX: logo.x,
        logoY: logo.y,
        logoScale: logo.scale,
        logoCenterClientDist: 1,
      };
    } else {
      onSelectLayer('video');
      setDragMode('video-pan');
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: transform.panX,
        panY: transform.panY,
        logoX: logo.x,
        logoY: logo.y,
        logoScale: logo.scale,
        logoCenterClientDist: 1,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragMode || !dragStartRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;

    if (dragMode === 'video-pan') {
      let nextPanX = dragStartRef.current.panX + dx / (rect.width * 0.65);
      let nextPanY = dragStartRef.current.panY + dy / (rect.height * 0.65);
      // Gentle center snap
      if (Math.abs(nextPanX) < 0.025) nextPanX = 0;
      if (Math.abs(nextPanY) < 0.025) nextPanY = 0;
      onTransformChange({
        panX: Math.max(-1.2, Math.min(1.2, nextPanX)),
        panY: Math.max(-1.2, Math.min(1.2, nextPanY)),
      });
    } else if (dragMode === 'logo-move') {
      let nextX = dragStartRef.current.logoX + dx / rect.width;
      let nextY = dragStartRef.current.logoY + dy / rect.height;
      // Snap to horizontal / vertical center
      if (Math.abs(nextX - 0.5) < 0.02) nextX = 0.5;
      if (Math.abs(nextY - 0.5) < 0.02) nextY = 0.5;
      onLogoChange({
        x: Math.max(0.02, Math.min(0.98, nextX)),
        y: Math.max(0.02, Math.min(0.98, nextY)),
      });
    } else if (dragMode === 'logo-resize') {
      const cx = rect.left + logo.x * rect.width;
      const cy = rect.top + logo.y * rect.height;
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
      const factor = dist / dragStartRef.current.logoCenterClientDist;
      const nextScale = Math.max(0.06, Math.min(0.9, dragStartRef.current.logoScale * factor));
      onLogoChange({ scale: nextScale });
    }
  };

  const handlePointerUp = () => {
    setDragMode(null);
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!hasVideo) return;
    e.preventDefault();
    const delta = -e.deltaY * 0.0012;
    const nextZoom = Math.max(0.5, Math.min(3, Number((transform.zoom + delta).toFixed(3))));
    onTransformChange({ zoom: nextZoom });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsFileDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onUploadFile(file);
    }
  };

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => {
        e.preventDefault();
        setIsFileDragOver(true);
      }}
      onDragLeave={() => setIsFileDragOver(false)}
      onDrop={handleDrop}
      className={`relative flex-1 min-h-0 flex items-center justify-center bg-[#0B0C0F] overflow-hidden transition-colors ${
        isFileDragOver ? 'ring-2 ring-inset ring-[#3B82F6] bg-[#2563EB]/5' : ''
      }`}
    >
      {/* Active aspect frame container */}
      <div
        className="relative rounded-md overflow-hidden shadow-2xl ring-1 ring-white/[0.12] bg-black transition-transform duration-150"
        style={{ width: stageSize.w, height: stageSize.h }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`block w-full h-full touch-none ${
            hasVideo ? (dragMode ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
          }`}
        />

        {/* Clean empty state sitting inside the real default-format frame with live default PNG logo */}
        {!hasVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-black/30 via-black/65 to-black/80">
            <div className="max-w-[260px] space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-mono-tabular text-blue-400">
                  Formato {preset.id} · {preset.width}×{preset.height}
                </p>
                <h1 className="text-lg font-semibold text-white leading-snug text-balance">
                  Sube tu video y edita al instante
                </h1>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Se autoencuadra al formato seleccionado con tu logo PNG transparente predeterminado listo.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Subir video
                </button>
                <button
                  type="button"
                  onClick={onOpenSocialImport}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-white/[0.08] hover:bg-white/[0.14] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Importar desde enlace
                </button>
                <button
                  type="button"
                  onClick={onLoadSample}
                  disabled={isLoadingSample}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {isLoadingSample ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Generando clip de prueba…
                    </>
                  ) : (
                    <>
                      <PlaySquare className="w-3.5 h-3.5" />
                      Probar con clip de demostración
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Subtle drag overlay hint */}
      {isFileDragOver && (
        <div className="absolute inset-4 rounded-xl border-2 border-dashed border-[#3B82F6] bg-[#0B0C0F]/85 flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-8 h-8 text-[#3B82F6]" />
          <p className="text-sm font-semibold text-white">Suelta tu video aquí para editarlo</p>
        </div>
      )}

      {/* Subtle canvas interaction hint */}
      {hasVideo && (
        <div className="hidden sm:block absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none text-[11px] text-slate-400 bg-black/55 backdrop-blur-xs px-3 py-1 rounded-md border border-white/[0.08] whitespace-nowrap">
          Arrastra el video o el logo para encuadrar · Rueda para zoom
        </div>
      )}
    </div>
  );
}
