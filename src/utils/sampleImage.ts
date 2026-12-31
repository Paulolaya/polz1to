import { ImageSource } from '../types/editor';

/**
 * Creates a clean editorial gradient sample image (1080x1350) in memory so users
 * can test the Image Editor immediately with one tap.
 */
export async function generateSampleImage(): Promise<ImageSource> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich architectural dark-blue to warm-amber dusk gradient
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#0E172A');
    bg.addColorStop(0.45, '#1D3557');
    bg.addColorStop(0.78, '#B85D3B');
    bg.addColorStop(1, '#F2C17D');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle soft sun halo
    const sun = ctx.createRadialGradient(width * 0.68, height * 0.62, 40, width * 0.68, height * 0.62, 480);
    sun.addColorStop(0, 'rgba(255, 241, 204, 0.92)');
    sun.addColorStop(0.32, 'rgba(251, 179, 113, 0.42)');
    sun.addColorStop(1, 'rgba(251, 179, 113, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, width, height);

    // Minimalist horizon silhouettes
    ctx.fillStyle = 'rgba(11, 14, 22, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.72);
    ctx.bezierCurveTo(width * 0.25, height * 0.64, width * 0.55, height * 0.76, width, height * 0.67);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(8, 10, 16, 0.78)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.82);
    ctx.bezierCurveTo(width * 0.32, height * 0.78, width * 0.7, height * 0.88, width, height * 0.8);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
  }

  const blob = await new Promise<Blob>((resolve) => {
    canvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', 0.92);
  });
  const url = URL.createObjectURL(blob);

  return {
    id: `img_sample_${Date.now()}`,
    name: 'Atardecer editorial.jpg',
    url,
    width,
    height,
    sourceType: 'sample',
    fileSizeBytes: blob.size,
    blob,
  };
}
