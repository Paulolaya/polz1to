import { saveBlobOnNativeAndroid } from './nativeAndroid';

export function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatTimeShort(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function computeWaveformPeaks(buffer: AudioBuffer, bars = 180): number[] {
  const channels = buffer.numberOfChannels;
  if (channels === 0 || buffer.length === 0) return new Array(bars).fill(0.05);

  const sampleLength = buffer.length;
  const blockSize = Math.max(1, Math.floor(sampleLength / bars));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(sampleLength, start + blockSize);
    let sum = 0;
    let count = 0;
    // Sample with a stride on long tracks for instant waveform extraction
    const stride = Math.max(1, Math.floor((end - start) / 64));
    for (let ch = 0; ch < Math.min(channels, 2); ch++) {
      const data = buffer.getChannelData(ch);
      for (let s = start; s < end; s += stride) {
        sum += Math.abs(data[s]);
        count++;
      }
    }
    const avg = count > 0 ? sum / count : 0;
    if (avg > maxPeak) maxPeak = avg;
    peaks.push(avg);
  }

  return peaks.map((p) => Math.max(0.05, Math.min(1, p / maxPeak)));
}

let sharedDecodeCtx: AudioContext | null = null;
function getDecodeContext(): AudioContext {
  if (!sharedDecodeCtx || sharedDecodeCtx.state === 'closed') {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedDecodeCtx = new AudioCtx();
  }
  return sharedDecodeCtx;
}

/**
 * Decodes audio data from an uploaded audio file OR extracts the audio track
 * directly from an uploaded video file (MP4, WebM, MOV, MKV).
 */
export async function decodeAudioFromArrayBuffer(
  arrayBuffer: ArrayBuffer,
): Promise<{ buffer: AudioBuffer; peaks: number[] }> {
  const ctx = getDecodeContext();
  const copy = arrayBuffer.slice(0);
  const buffer = await ctx.decodeAudioData(copy);
  const peaks = computeWaveformPeaks(buffer, 200);
  return { buffer, peaks };
}

export async function tryDecodeAudioFromUrl(
  url: string,
  maxBytes = 80 * 1024 * 1024,
): Promise<{ buffer: AudioBuffer; peaks: number[] } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const cl = Number(res.headers.get('content-length') || 0);
    if (cl > maxBytes) return null;
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) return null;
    return await decodeAudioFromArrayBuffer(ab);
  } catch {
    return null;
  }
}

/**
 * Converts an AudioBuffer into a standard 16-bit PCM WAV Blob for direct download
 * or audio track playback.
 */
export function audioBufferToWav(buffer: AudioBuffer, trimStart = 0, trimEnd?: number): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor(trimStart * sampleRate));
  const endSample = Math.min(buffer.length, Math.floor((trimEnd ?? buffer.duration) * sampleRate));
  const lengthSamples = Math.max(1, endSample - startSample);
  const bytesPerSample = 2;
  const dataByteLength = lengthSamples * numChannels * bytesPerSample;
  const wavBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(wavBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channelData.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < lengthSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch][startSample + i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

/**
 * Generates an evenly spaced filmstrip of JPEG thumbnail data URLs from a video URL.
 */
export async function generateVideoThumbnails(
  url: string,
  duration: number,
  count = 10,
): Promise<string[]> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.src = url;

    const thumbnails: string[] = [];
    const canvas = document.createElement('canvas');
    canvas.width = 140;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeAttribute('src');
      video.load();
      resolve(thumbnails);
    };

    const timeout = window.setTimeout(finish, 9000);

    video.onloadedmetadata = async () => {
      if (!ctx || duration <= 0) {
        window.clearTimeout(timeout);
        finish();
        return;
      }
      const vw = video.videoWidth || 16;
      const vh = video.videoHeight || 9;
      const aspect = vw / vh;
      canvas.height = 68;
      canvas.width = Math.max(48, Math.min(140, Math.round(68 * aspect)));

      for (let i = 0; i < count; i++) {
        const t = Math.min(duration - 0.05, Math.max(0.05, (duration * (i + 0.5)) / count));
        try {
          await new Promise<void>((resSeek, rejSeek) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              video.removeEventListener('error', onErr);
              resSeek();
            };
            const onErr = () => {
              video.removeEventListener('seeked', onSeeked);
              video.removeEventListener('error', onErr);
              rejSeek();
            };
            video.addEventListener('seeked', onSeeked);
            video.addEventListener('error', onErr);
            video.currentTime = t;
          });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          thumbnails.push(canvas.toDataURL('image/jpeg', 0.6));
        } catch {
          break;
        }
      }
      window.clearTimeout(timeout);
      finish();
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish();
    };
  });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  void saveBlobOnNativeAndroid(blob, filename).then((handled) => {
    if (handled) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
}
