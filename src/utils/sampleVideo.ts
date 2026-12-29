/**
 * Synthesizes a real playable 1280x720 WebM demo video (with real audio track)
 * directly in the browser so users can immediately test auto-framing, logo overlay,
 * crop, flip, trimming, waveforms, and export with zero external downloads.
 */
export async function generateSampleVideoFile(durationSec = 5.5): Promise<File> {
  const width = 1280;
  const height = 720;
  const fps = 30;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas no disponible.');

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  // Gentle studio synth chord progression so waveforms & mixing are audible and clear
  const notes = [261.63, 329.63, 392.0, 493.88, 392.0, 329.63];
  const osc = audioCtx.createOscillator();
  const sub = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();
  osc.type = 'triangle';
  sub.type = 'sine';
  filter.type = 'lowpass';
  filter.frequency.value = 950;
  gain.gain.value = 0.001;

  const t0 = audioCtx.currentTime;
  const stepDur = durationSec / notes.length;
  notes.forEach((freq, i) => {
    const ts = t0 + i * stepDur;
    osc.frequency.setValueAtTime(freq, ts);
    sub.frequency.setValueAtTime(freq / 2, ts);
    gain.gain.setValueAtTime(0.02, ts);
    gain.gain.linearRampToValueAtTime(0.22, ts + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.05, ts + stepDur - 0.03);
  });

  osc.connect(filter);
  sub.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  const canvasStream = canvas.captureStream(fps);
  const stream = new MediaStream([...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
    ? 'video/webm;codecs=vp8,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  osc.start();
  sub.start();
  recorder.start(100);

  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    const render = () => {
      const elapsed = (performance.now() - startMs) / 1000;
      const p = Math.min(1, elapsed / durationSec);

      // Rich cinematic gradient backdrop
      const grad = ctx.createLinearGradient(0, 0, width, height);
      const shift = Math.sin(elapsed * 0.9) * 16;
      grad.addColorStop(0, `hsl(${218 + shift}, 46%, 12%)`);
      grad.addColorStop(0.55, `hsl(${206 + shift * 0.6}, 54%, 20%)`);
      grad.addColorStop(1, `hsl(${228 - shift}, 40%, 9%)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Moving architectural horizon light rings
      for (let i = 0; i < 4; i++) {
        const radius = 120 + i * 90 + Math.sin(elapsed * 2 + i) * 18;
        ctx.beginPath();
        ctx.arc(
          width * 0.5 + Math.cos(elapsed * 0.8 + i * 1.1) * 140,
          height * 0.52 + Math.sin(elapsed * 1.1 + i * 0.7) * 55,
          radius,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = `rgba(96, 165, 250, ${0.14 - i * 0.025})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Subject focal frame (helps user see auto-frame, pan, crop & flip instantly)
      const cx = width / 2 + Math.sin(elapsed * 1.15) * 90;
      const cy = height / 2 + Math.cos(elapsed * 1.6) * 26;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(elapsed * 0.7) * 0.04);

      const cardW = 360;
      const cardH = 360;
      const cardGrad = ctx.createLinearGradient(-cardW / 2, -cardH / 2, cardW / 2, cardH / 2);
      cardGrad.addColorStop(0, '#2563EB');
      cardGrad.addColorStop(1, '#0EA5E9');
      ctx.fillStyle = cardGrad;
      ctx.beginPath();
      ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 38);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Clear directional arrow so Flip H / Flip V is unmistakably visible
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CLIP DEMO', 0, -24);

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '500 22px "IBM Plex Mono", monospace';
      ctx.fillText(`16:9  ·  ${elapsed.toFixed(1)}s`, 0, 28);

      // Subtle directional badge
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.beginPath();
      ctx.roundRect(-100, 74, 200, 38, 12);
      ctx.fill();
      ctx.fillStyle = '#E0F2FE';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.fillText('IZQ  →  DER', 0, 93);
      ctx.restore();

      // Film progress stripe on bottom
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(80, height - 54, width - 160, 6);
      ctx.fillStyle = '#60A5FA';
      ctx.fillRect(80, height - 54, (width - 160) * p, 6);

      if (elapsed >= durationSec) {
        resolve();
        return;
      }
      requestAnimationFrame(render);
    };
    render();
  });

  osc.stop();
  sub.stop();

  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
    recorder.stop();
  });

  canvasStream.getTracks().forEach((t) => t.stop());
  audioCtx.close().catch(() => {});

  return new File([blob], 'clip-demo-16x9.webm', { type: mime });
}
