import { LogoConfig, SelectedLayer, TextLayer, VideoTransform } from '../types/editor';
import { computeAutoTrackPixelOffset } from './autoTrack';

export interface LogoBoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextBoundingBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  canvasWidth: number;
  canvasHeight: number;
  video: HTMLVideoElement | null;
  logoImage: HTMLImageElement | null;
  transform: VideoTransform;
  logo: LogoConfig;
  textLayers?: TextLayer[];
  currentTime: number;
  duration: number;
  showGuides?: boolean;
  selectedLayer?: SelectedLayer;
  isDragging?: boolean;
}

export function getLogoBoundingBox(
  canvasWidth: number,
  canvasHeight: number,
  logoImage: HTMLImageElement | null,
  logo: LogoConfig,
): LogoBoundingBox | null {
  if (!logo.enabled || !logoImage || !logoImage.naturalWidth || !logoImage.naturalHeight) {
    return null;
  }
  const aspect = logoImage.naturalHeight / logoImage.naturalWidth;
  const w = canvasWidth * logo.scale;
  const h = w * aspect;
  return {
    x: logo.x * canvasWidth - w / 2,
    y: logo.y * canvasHeight - h / 2,
    w,
    h,
  };
}

function getFontSpec(layer: TextLayer, scaledPx: number): string {
  const style = layer.italic ? 'italic ' : '';
  return `${style}${layer.fontWeight} ${scaledPx}px "${layer.fontFamily}", "Plus Jakarta Sans", sans-serif`;
}

function measureTextLineWithSpacing(
  ctx: CanvasRenderingContext2D,
  line: string,
  letterSpacingPx: number,
): number {
  if (!letterSpacingPx || line.length <= 1) {
    return ctx.measureText(line).width;
  }
  let width = 0;
  for (let i = 0; i < line.length; i++) {
    width += ctx.measureText(line[i]).width;
    if (i < line.length - 1) width += letterSpacingPx;
  }
  return width;
}

function drawTextLineWithSpacing(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  letterSpacingPx: number,
  mode: 'fill' | 'stroke',
) {
  if (!letterSpacingPx || line.length <= 1) {
    if (mode === 'stroke') ctx.strokeText(line, x, y);
    else ctx.fillText(line, x, y);
    return;
  }
  let cursorX = x;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (mode === 'stroke') ctx.strokeText(ch, cursorX, y);
    else ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + letterSpacingPx;
  }
  ctx.textAlign = prevAlign;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function isLayerVisibleAtTime(
  fullDuration: boolean,
  startSec: number,
  endSec: number,
  currentTime: number,
  duration: number,
): boolean {
  if (fullDuration) return true;
  const effectiveEnd = endSec > 0 ? endSec : duration || Infinity;
  return currentTime >= startSec && currentTime <= effectiveEnd;
}

export function getTextBoundingBox(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  layer: TextLayer,
): TextBoundingBox {
  const scaleFactor = canvasWidth / 1080;
  const fontPx = Math.max(10, layer.fontSize * scaleFactor);
  const letterSpacingPx = layer.letterSpacing * scaleFactor;
  const lineH = fontPx * layer.lineHeight;
  const raw = layer.uppercase ? layer.text.toUpperCase() : layer.text;
  const lines = (raw || ' ').split('\n');

  ctx.save();
  ctx.font = getFontSpec(layer, fontPx);
  let maxW = 24 * scaleFactor;
  for (const line of lines) {
    maxW = Math.max(maxW, measureTextLineWithSpacing(ctx, line, letterSpacingPx));
  }
  ctx.restore();

  const pad = layer.bgEnabled ? layer.bgPadding * scaleFactor : 8 * scaleFactor;
  const w = maxW + pad * 2;
  const h = lines.length * lineH + pad * 1.3;

  return {
    id: layer.id,
    x: layer.x * canvasWidth - w / 2,
    y: layer.y * canvasHeight - h / 2,
    w,
    h,
  };
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  layer: TextLayer,
  currentTime: number,
  duration: number,
  showGuides: boolean,
  isSelected: boolean,
): TextBoundingBox | null {
  if (!layer.text.trim()) return null;
  if (!isLayerVisibleAtTime(layer.fullDuration, layer.startSec, layer.endSec, currentTime, duration)) {
    return null;
  }

  const scaleFactor = cw / 1080;
  const fontPx = Math.max(10, layer.fontSize * scaleFactor);
  const letterSpacingPx = layer.letterSpacing * scaleFactor;
  const lineH = fontPx * layer.lineHeight;
  const raw = layer.uppercase ? layer.text.toUpperCase() : layer.text;
  const lines = raw.split('\n');

  // Entrance animation calculation
  const startT = layer.fullDuration ? 0 : layer.startSec;
  const elapsed = Math.max(0, currentTime - startT);
  const animDur = 0.32;
  const t = Math.min(1, elapsed / animDur);
  const easeOut = 1 - Math.pow(1 - t, 3);

  let animAlpha = 1;
  let animScale = 1;
  let animOffsetY = 0;
  if (layer.animation === 'fade') {
    animAlpha = easeOut;
  } else if (layer.animation === 'pop') {
    animAlpha = Math.min(1, t * 1.6);
    animScale = 0.72 + 0.28 * easeOut;
  } else if (layer.animation === 'slide-up') {
    animAlpha = easeOut;
    animOffsetY = (1 - easeOut) * 34 * scaleFactor;
  }

  ctx.save();
  ctx.font = getFontSpec(layer, fontPx);
  let maxW = 0;
  for (const line of lines) {
    maxW = Math.max(maxW, measureTextLineWithSpacing(ctx, line, letterSpacingPx));
  }

  const padX = layer.bgEnabled ? layer.bgPadding * scaleFactor : 8 * scaleFactor;
  const padY = layer.bgEnabled ? layer.bgPadding * 0.62 * scaleFactor : 6 * scaleFactor;
  const boxW = Math.max(24 * scaleFactor, maxW + padX * 2);
  const boxH = lines.length * lineH + padY * 2;
  const cx = layer.x * cw;
  const cy = layer.y * ch;

  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * animAlpha));
  ctx.translate(cx, cy + animOffsetY);
  if (layer.rotation !== 0) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }
  if (animScale !== 1) {
    ctx.scale(animScale, animScale);
  }

  // Optional background pill/box
  if (layer.bgEnabled) {
    ctx.save();
    ctx.globalAlpha *= Math.max(0.05, Math.min(1, layer.bgOpacity));
    ctx.fillStyle = layer.bgColor || '#000000';
    drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, layer.bgRadius * scaleFactor);
    ctx.fill();
    ctx.restore();
  }

  ctx.font = getFontSpec(layer, fontPx);
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const firstLineY = -((lines.length - 1) * lineH) / 2;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineW = measureTextLineWithSpacing(ctx, line, letterSpacingPx);
    let drawX = 0;
    if (layer.align === 'left') {
      drawX = -boxW / 2 + padX;
    } else if (layer.align === 'right') {
      drawX = boxW / 2 - padX - lineW;
    } else {
      drawX = -lineW / 2;
    }
    const drawY = firstLineY + i * lineH;

    if (layer.shadowEnabled) {
      ctx.save();
      ctx.shadowColor = layer.shadowColor || 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = Math.max(4, 14 * scaleFactor);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.max(1, 3 * scaleFactor);
      if (layer.strokeEnabled && layer.strokeWidth > 0) {
        ctx.strokeStyle = layer.strokeColor || '#000000';
        ctx.lineWidth = layer.strokeWidth * scaleFactor;
        drawTextLineWithSpacing(ctx, line, drawX, drawY, letterSpacingPx, 'stroke');
      }
      ctx.fillStyle = layer.color || '#FFFFFF';
      drawTextLineWithSpacing(ctx, line, drawX, drawY, letterSpacingPx, 'fill');
      ctx.restore();
    } else {
      if (layer.strokeEnabled && layer.strokeWidth > 0) {
        ctx.strokeStyle = layer.strokeColor || '#000000';
        ctx.lineWidth = layer.strokeWidth * scaleFactor;
        drawTextLineWithSpacing(ctx, line, drawX, drawY, letterSpacingPx, 'stroke');
      }
      ctx.fillStyle = layer.color || '#FFFFFF';
      drawTextLineWithSpacing(ctx, line, drawX, drawY, letterSpacingPx, 'fill');
    }
  }

  // Interactive selection outline in preview mode
  if (showGuides && isSelected) {
    const pad = Math.max(4, cw * 0.008);
    const lw = Math.max(1.5, cw / 420);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = lw;
    ctx.strokeRect(-boxW / 2 - pad, -boxH / 2 - pad, boxW + pad * 2, boxH + pad * 2);

    const handleSize = Math.max(8, cw * 0.018);
    const corners = [
      [-boxW / 2 - pad, -boxH / 2 - pad],
      [boxW / 2 + pad, -boxH / 2 - pad],
      [-boxW / 2 - pad, boxH / 2 + pad],
      [boxW / 2 + pad, boxH / 2 + pad],
    ];
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#2563EB';
    for (const [hx, hy] of corners) {
      ctx.beginPath();
      ctx.rect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();

  return {
    id: layer.id,
    x: cx - boxW / 2,
    y: cy - boxH / 2,
    w: boxW,
    h: boxH,
  };
}

/**
 * Renders one video frame with auto-framing, smart auto-tracking pan, blur background,
 * crop, pan, zoom, flip, rotation, color adjustments, transparent PNG logo, and styled text layers.
 * Used identically for live preview and final export.
 */
export function renderCompositionFrame(opts: RenderFrameOptions): LogoBoundingBox | null {
  const {
    ctx,
    canvasWidth: cw,
    canvasHeight: ch,
    video,
    logoImage,
    transform,
    logo,
    textLayers = [],
    currentTime,
    duration,
    showGuides = false,
    selectedLayer = null,
    isDragging = false,
  } = opts;

  ctx.save();
  ctx.clearRect(0, 0, cw, ch);

  // Fill base background
  ctx.fillStyle = transform.bgColor || '#000000';
  ctx.fillRect(0, 0, cw, ch);

  const hasVideoFrame = video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;

  if (hasVideoFrame && video) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    // Source crop rectangle
    const cropLeft = Math.max(0, Math.min(45, transform.crop.left)) / 100;
    const cropRight = Math.max(0, Math.min(45, transform.crop.right)) / 100;
    const cropTop = Math.max(0, Math.min(45, transform.crop.top)) / 100;
    const cropBottom = Math.max(0, Math.min(45, transform.crop.bottom)) / 100;

    const sx = vw * cropLeft;
    const sy = vh * cropTop;
    const sw = Math.max(1, vw * (1 - cropLeft - cropRight));
    const sh = Math.max(1, vh * (1 - cropTop - cropBottom));
    const srcAspect = sw / sh;
    const dstAspect = cw / ch;

    const filterStr = `brightness(${transform.adjustments.brightness}%) contrast(${transform.adjustments.contrast}%) saturate(${transform.adjustments.saturation}%)`;

    // Blurred full-bleed background mode
    if (transform.autoFrameMode === 'blur') {
      ctx.save();
      const blurPx = Math.round((transform.blurStrength / 1080) * Math.max(cw, ch));
      ctx.filter = `blur(${Math.max(4, blurPx)}px) brightness(72%) saturate(110%)`;
      let bw = cw;
      let bh = ch;
      if (srcAspect > dstAspect) {
        bh = ch;
        bw = bh * srcAspect;
      } else {
        bw = cw;
        bh = bw / srcAspect;
      }
      const overscan = 1.08;
      bw *= overscan;
      bh *= overscan;
      ctx.translate(cw / 2, ch / 2);
      if (transform.flipH || transform.flipV) {
        ctx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
      }
      ctx.drawImage(video, sx, sy, sw, sh, -bw / 2, -bh / 2, bw, bh);
      ctx.restore();
    }

    // Main foreground video size based on auto-frame mode
    let dw = cw;
    let dh = ch;
    if (transform.autoFrameMode === 'cover') {
      if (srcAspect > dstAspect) {
        dh = ch;
        dw = dh * srcAspect;
      } else {
        dw = cw;
        dh = dw / srcAspect;
      }
    } else {
      if (srcAspect > dstAspect) {
        dw = cw;
        dh = dw / srcAspect;
      } else {
        dh = ch;
        dw = dh * srcAspect;
      }
    }

    dw *= transform.zoom;
    dh *= transform.zoom;

    // Combine manual pan with smooth smart auto-tracking offset (clamped inside frame!)
    let offsetX = transform.panX * (cw * 0.65);
    let offsetY = transform.panY * (ch * 0.65);

    if (transform.autoTrack?.enabled && transform.autoTrack.keyframes.length > 0) {
      const autoOffset = computeAutoTrackPixelOffset(
        transform.autoTrack,
        currentTime,
        dw,
        dh,
        cw,
        ch,
      );
      if (transform.autoFrameMode === 'cover') {
        const maxX = Math.max(0, (dw - cw) / 2);
        const maxY = Math.max(0, (dh - ch) / 2);
        offsetX = Math.max(-maxX, Math.min(maxX, autoOffset.offsetX + offsetX));
        offsetY = Math.max(-maxY, Math.min(maxY, autoOffset.offsetY + offsetY));
      } else {
        offsetX += autoOffset.offsetX;
        offsetY += autoOffset.offsetY;
      }
    }

    ctx.save();
    ctx.filter = filterStr;
    ctx.translate(cw / 2 + offsetX, ch / 2 + offsetY);
    if (transform.rotation !== 0) {
      ctx.rotate((transform.rotation * Math.PI) / 180);
    }
    if (transform.flipH || transform.flipV) {
      ctx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
    }
    ctx.drawImage(video, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }

  // Optional alignment guides when interactively dragging in preview
  if (showGuides && isDragging) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = Math.max(1, cw / 540);
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(cw / 3, 0);
    ctx.lineTo(cw / 3, ch);
    ctx.moveTo((cw * 2) / 3, 0);
    ctx.lineTo((cw * 2) / 3, ch);
    ctx.moveTo(0, ch / 3);
    ctx.lineTo(cw, ch / 3);
    ctx.moveTo(0, (ch * 2) / 3);
    ctx.lineTo(cw, (ch * 2) / 3);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.65)';
    ctx.beginPath();
    ctx.moveTo(cw / 2, 0);
    ctx.lineTo(cw / 2, ch);
    ctx.moveTo(0, ch / 2);
    ctx.lineTo(cw, ch / 2);
    ctx.stroke();
    ctx.restore();
  }

  // Transparent PNG logo overlay
  const isLogoInTimeRange = isLayerVisibleAtTime(
    logo.fullDuration,
    logo.startSec,
    logo.endSec,
    currentTime,
    duration,
  );

  let logoBox: LogoBoundingBox | null = null;
  if (logo.enabled && isLogoInTimeRange && logoImage && logoImage.naturalWidth > 0) {
    logoBox = getLogoBoundingBox(cw, ch, logoImage, logo);
    if (logoBox) {
      const cx = logoBox.x + logoBox.w / 2;
      const cy = logoBox.y + logoBox.h / 2;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, logo.opacity));
      ctx.translate(cx, cy);
      if (logo.rotation !== 0) {
        ctx.rotate((logo.rotation * Math.PI) / 180);
      }
      ctx.drawImage(logoImage, -logoBox.w / 2, -logoBox.h / 2, logoBox.w, logoBox.h);
      ctx.restore();

      if (showGuides && selectedLayer === 'logo') {
        ctx.save();
        ctx.translate(cx, cy);
        if (logo.rotation !== 0) {
          ctx.rotate((logo.rotation * Math.PI) / 180);
        }
        const pad = Math.max(4, cw * 0.008);
        const lw = Math.max(1.5, cw / 420);
        ctx.strokeStyle = '#3B82F6';
        ctx.lineWidth = lw;
        ctx.strokeRect(-logoBox.w / 2 - pad, -logoBox.h / 2 - pad, logoBox.w + pad * 2, logoBox.h + pad * 2);

        const handleSize = Math.max(8, cw * 0.018);
        const corners = [
          [-logoBox.w / 2 - pad, -logoBox.h / 2 - pad],
          [logoBox.w / 2 + pad, -logoBox.h / 2 - pad],
          [-logoBox.w / 2 - pad, logoBox.h / 2 + pad],
          [logoBox.w / 2 + pad, logoBox.h / 2 + pad],
        ];
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#2563EB';
        ctx.lineWidth = lw;
        for (const [hx, hy] of corners) {
          ctx.beginPath();
          ctx.rect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // Modern styled text layers (rendered on top of video & logo)
  for (const layer of textLayers) {
    const isSel =
      typeof selectedLayer === 'object' &&
      selectedLayer !== null &&
      selectedLayer.kind === 'text' &&
      selectedLayer.id === layer.id;
    drawTextLayer(ctx, cw, ch, layer, currentTime, duration, showGuides, isSel);
  }

  ctx.restore();
  return logoBox;
}
