import { LogoConfig, SelectedLayer, VideoTransform } from '../types/editor';

export interface LogoBoundingBox {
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

/**
 * Renders one video frame with auto-framing, blur background, crop, pan, zoom,
 * flip, rotation, color adjustments, and transparent PNG logo overlay.
 * Used for both live preview and final export so output matches preview exactly.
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

    // Blurred full-bleed background mode for vertical/square conversions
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
      // Overdraw slightly to eliminate soft edge bleeding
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
      // 'contain' or 'blur'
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

    const offsetX = transform.panX * (cw * 0.65);
    const offsetY = transform.panY * (ch * 0.65);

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
    // Rule of thirds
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

    // Center crosshair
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
  const isLogoInTimeRange =
    logo.fullDuration ||
    (currentTime >= logo.startSec && currentTime <= (logo.endSec > 0 ? logo.endSec : duration || Infinity));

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

      // Interactive selection frame in editor preview only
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

        // Corner resize handles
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

  ctx.restore();
  return logoBox;
}
