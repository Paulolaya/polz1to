import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link2, Loader2, PlaySquare, Upload } from 'lucide-react';
import { getPresetById, LogoConfig, SelectedLayer, TextLayer, VideoTransform } from '../types/editor';
import { getLogoBoundingBox, getTextBoundingBox, renderCompositionFrame } from '../utils/canvasRenderer';

interface CanvasPreviewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  logoImage: HTMLImageElement | null;
  hasVideo: boolean;
  isLoadingSample: boolean;
  transform: VideoTransform;
  logo: LogoConfig;
  textLayers: TextLayer[];
  currentTime: number;
  duration: number;
  selectedLayer: SelectedLayer;
  onSelectLayer: (layer: SelectedLayer) => void;
  onTransformChange: (patch: Partial<VideoTransform>) => void;
  onLogoChange: (patch: Partial<LogoConfig>) => void;
  onUpdateText: (id: string, patch: Partial<TextLayer>) => void;
  onUploadFile: (file: File) => void;
  onOpenUpload: () => void;
  onOpenSocialImport: () => void;
  onLoadSample: () => void;
}

type DragMode = 'video-pan' | 'logo-move' | 'logo-resize' | 'text-move' | 'text-resize' | null;

export function CanvasPreview({
  videoRef,
  logoImage,
  hasVideo,
  isLoadingSample,
  transform,
  logo,
  textLayers,
  currentTime,
  duration,
  selectedLayer,
  onSelectLayer,
  onTransformChange,
  onLogoChange,
  onUpdateText,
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
    textId?: string;
    textX?: number;
    textY?: number;
    textFontSize?: number;
    textCenterClientDist?: number;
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
      textLayers,
      currentTime,
      duration,
      showGuides: hasVideo,
      selectedLayer: hasVideo ? selectedLayer : null,
      isDragging: Boolean(dragMode),
    });
  }, [stageSize, hasVideo, videoRef, logoImage, transform, logo, textLayers, currentTime, duration, selectedLayer, dragMode]);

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

  // Redraw immediately once Google Fonts finish loading so custom typography renders crisply
  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let active = true;
    document.fonts.ready.then(() => {
      if (active) renderNow();
    });
    return () => {
      active = false;
    };
  }, [textLayers, renderNow]);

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

  const hitTestText = (px: number, py: number, cw: number, ch: number): { id: string; part: 'corner' | 'body' } | null => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || textLayers.length === 0) return null;

    const selectedTextId = selectedLayer && typeof selectedLayer === 'object' && selectedLayer.kind === 'text'
      ? selectedLayer.id
      : null;

    // Reverse order so topmost text layer wins hit-testing
    for (let i = textLayers.length - 1; i >= 0; i--) {
      const layer = textLayers[i];
      if (!layer.text.trim()) continue;
      const visible =
        layer.fullDuration || (currentTime >= layer.startSec && currentTime <= (layer.endSec > 0 ? layer.endSec : duration || Infinity));
      if (!visible) continue;

      const box = getTextBoundingBox(ctx, cw, ch, layer);
      const pad = 10;
      const cx = layer.x * cw;
      const cy = layer.y * ch;
      const rad = (-layer.rotation * Math.PI) / 180;
      const dx = px - cx;
      const dy = py - cy;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      const halfW = box.w / 2 + pad;
      const halfH = box.h / 2 + pad;

      if (selectedTextId === layer.id) {
        const handleRadius = 15;
        const corners = [
          [-halfW, -halfH],
          [halfW, -halfH],
          [-halfW, halfH],
          [halfW, halfH],
        ];
        for (const [hx, hy] of corners) {
          if (Math.hypot(lx - hx, ly - hy) <= handleRadius) {
            return { id: layer.id, part: 'corner' };
          }
        }
      }

      if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) {
        return { id: layer.id, part: 'body' };
      }
    }

    return null;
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
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!canvasRect) return;

    const textHit = hitTestText(px, py, cw, ch);
    const logoHit = textHit ? null : hitTestLogo(px, py, cw, ch);

    e.currentTarget.setPointerCapture(e.pointerId);

    if (textHit) {
      const target = textLayers.find((t) => t.id === textHit.id);
      if (target) {
        onSelectLayer({ kind: 'text', id: target.id });
        if (textHit.part === 'corner') {
          const cx = canvasRect.left + target.x * cw;
          const cy = canvasRect.top + target.y * ch;
          setDragMode('text-resize');
          dragStartRef.current = {
            clientX: e.clientX,
            clientY: e.clientY,
            panX: transform.panX,
            panY: transform.panY,
            logoX: logo.x,
            logoY: logo.y,
            logoScale: logo.scale,
            logoCenterClientDist: 1,
            textId: target.id,
            textX: target.x,
            textY: target.y,
            textFontSize: target.fontSize,
            textCenterClientDist: Math.max(16, Math.hypot(e.clientX - cx, e.clientY - cy)),
          };
        } else {
          setDragMode('text-move');
          dragStartRef.current = {
            clientX: e.clientX,
            clientY: e.clientY,
            panX: transform.panX,
            panY: transform.panY,
            logoX: logo.x,
            logoY: logo.y,
            logoScale: logo.scale,
            logoCenterClientDist: 1,
            textId: target.id,
            textX: target.x,
            textY: target.y,
            textFontSize: target.fontSize,
            textCenterClientDist: 1,
          };
        }
        return;
      }
    }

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
      if (Math.abs(nextPanX) < 0.025) nextPanX = 0;
      if (Math.abs(nextPanY) < 0.025) nextPanY = 0;
      onTransformChange({
        panX: Math.max(-1.2, Math.min(1.2, nextPanX)),
        panY: Math.max(-1.2, Math.min(1.2, nextPanY)),
      });
    } else if (dragMode === 'logo-move') {
      let nextX = dragStartRef.current.logoX + dx / rect.width;
      let nextY = dragStartRef.current.logoY + dy / rect.height;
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
    } else if (dragMode === 'text-move' && dragStartRef.current.textId) {
      let nextX = (dragStartRef.current.textX ?? 0.5) + dx / rect.width;
      let nextY = (dragStartRef.current.textY ?? 0.25) + dy / rect.height;
      if (Math.abs(nextX - 0.5) < 0.022) nextX = 0.5;
      if (Math.abs(nextY - 0.5) < 0.022) nextY = 0.5;
      onUpdateText(dragStartRef.current.textId, {
        x: Math.max(0.05, Math.min(0.95, nextX)),
        y: Math.max(0.05, Math.min(0.95, nextY)),
      });
    } else if (dragMode === 'text-resize' && dragStartRef.current.textId) {
      const target = textLayers.find((t) => t.id === dragStartRef.current?.textId);
      if (target) {
        const cx = rect.left + target.x * rect.width;
        const cy = rect.top + target.y * rect.height;
        const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
        const factor = dist / (dragStartRef.current.textCenterClientDist || 1);
        const nextFontSize = Math.round(
          Math.max(20, Math.min(160, (dragStartRef.current.textFontSize ?? 68) * factor)),
        );
        onUpdateText(target.id, { fontSize: nextFontSize });
      }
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
          Arrastra el texto, logo o video · Esquinas para redimensionar · Rueda para zoom
        </div>
      )}
    </div>
  );
}
