import React, { useMemo, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Repeat,
  Scissors,
  SkipBack,
  SkipForward,
  Unlink2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CoverConfig, ExtraAudioTrack, LogoConfig, OriginalAudioConfig } from '../types/editor';
import { formatTime } from '../utils/audioUtils';

interface TimelinePanelProps {
  hasVideo: boolean;
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  loopPreview: boolean;
  playbackRate: number;
  trimStart: number;
  trimEnd: number;
  thumbnails: string[];
  originalPeaks: number[];
  originalAudio: OriginalAudioConfig;
  videoHasAudio: boolean;
  audioTracks: ExtraAudioTrack[];
  selectedAudioId: string | null;
  logo: LogoConfig;
  cover: CoverConfig;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onPlaybackRateChange: (rate: number) => void;
  onTrimChange: (start: number, end: number) => void;
  onSelectAudioTrack: (id: string | null) => void;
  onDetachOriginalAudio: () => void;
  onSplitSelectedAudio: () => void;
  onAudioTrackChange: (id: string, patch: Partial<ExtraAudioTrack>) => void;
  onToggleMuteOriginal: () => void;
  onToggleMuteTrack: (id: string) => void;
}

type TrackDragMode =
  | { kind: 'scrub' }
  | { kind: 'trim-start' }
  | { kind: 'trim-end' }
  | { kind: 'audio-offset'; id: string; startX: number; initialOffset: number }
  | { kind: 'audio-trim-start'; id: string; startX: number; initialOffset: number; initialTrimStart: number; initialTrimEnd: number }
  | { kind: 'audio-trim-end'; id: string; startX: number; initialTrimStart: number; initialTrimEnd: number; duration: number }
  | null;

const TRACK_COLORS = [
  { bg: 'bg-emerald-500/20', border: 'border-emerald-400/50', bar: 'bg-emerald-400/85', text: 'text-emerald-300' },
  { bg: 'bg-amber-500/20', border: 'border-amber-400/50', bar: 'bg-amber-400/85', text: 'text-amber-300' },
  { bg: 'bg-sky-500/20', border: 'border-sky-400/50', bar: 'bg-sky-400/85', text: 'text-sky-300' },
  { bg: 'bg-rose-500/20', border: 'border-rose-400/50', bar: 'bg-rose-400/85', text: 'text-rose-300' },
];

export function TimelinePanel({
  hasVideo,
  duration,
  currentTime,
  isPlaying,
  loopPreview,
  playbackRate,
  trimStart,
  trimEnd,
  thumbnails,
  originalPeaks,
  originalAudio,
  videoHasAudio,
  audioTracks,
  selectedAudioId,
  logo,
  cover,
  onSeek,
  onTogglePlay,
  onToggleLoop,
  onPlaybackRateChange,
  onTrimChange,
  onSelectAudioTrack,
  onDetachOriginalAudio,
  onSplitSelectedAudio,
  onAudioTrackChange,
  onToggleMuteOriginal,
  onToggleMuteTrack,
}: TimelinePanelProps) {
  const trackAreaRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<TrackDragMode>(null);

  const safeDur = Math.max(0.1, duration || 10);

  const clientXToTime = (clientX: number) => {
    const el = trackAreaRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * safeDur;
  };

  const handlePointerDown = (mode: TrackDragMode, e: React.PointerEvent) => {
    if (!hasVideo || !mode) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag(mode);
    if (mode.kind === 'scrub') {
      onSeek(clientXToTime(e.clientX));
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drag || !hasVideo || !trackAreaRef.current) return;
    const rect = trackAreaRef.current.getBoundingClientRect();

    if (drag.kind === 'scrub') {
      onSeek(clientXToTime(e.clientX));
    } else if (drag.kind === 'trim-start') {
      const t = clientXToTime(e.clientX);
      onTrimChange(Math.max(0, Math.min(trimEnd - 0.2, t)), trimEnd);
    } else if (drag.kind === 'trim-end') {
      const t = clientXToTime(e.clientX);
      onTrimChange(trimStart, Math.min(safeDur, Math.max(trimStart + 0.2, t)));
    } else if (drag.kind === 'audio-offset') {
      const dt = ((e.clientX - drag.startX) / rect.width) * safeDur;
      const nextOffset = Math.max(0, Math.min(safeDur - 0.2, drag.initialOffset + dt));
      onAudioTrackChange(drag.id, { offsetSec: nextOffset });
    } else if (drag.kind === 'audio-trim-start') {
      const dt = ((e.clientX - drag.startX) / rect.width) * safeDur;
      const maxDelta = drag.initialTrimEnd - drag.initialTrimStart - 0.15;
      const clampedDelta = Math.max(-drag.initialTrimStart, Math.min(maxDelta, dt));
      const nextTrimStart = Math.max(0, drag.initialTrimStart + clampedDelta);
      const nextOffset = Math.max(0, drag.initialOffset + (nextTrimStart - drag.initialTrimStart));
      onAudioTrackChange(drag.id, { trimStartSec: nextTrimStart, offsetSec: nextOffset });
    } else if (drag.kind === 'audio-trim-end') {
      const dt = ((e.clientX - drag.startX) / rect.width) * safeDur;
      const nextTrimEnd = Math.max(drag.initialTrimStart + 0.15, Math.min(drag.duration, drag.initialTrimEnd + dt));
      onAudioTrackChange(drag.id, { trimEndSec: nextTrimEnd });
    }
  };

  const handlePointerUp = () => {
    setDrag(null);
  };

  const rulerTicks = useMemo(() => {
    const count = 6;
    const step = safeDur / count;
    return Array.from({ length: count + 1 }, (_, i) => i * step);
  }, [safeDur]);

  const trimStartPct = (trimStart / safeDur) * 100;
  const trimEndPct = (trimEnd / safeDur) * 100;
  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));
  const selectedTrack = audioTracks.find((t) => t.id === selectedAudioId) || null;
  const canSplitSelected = Boolean(
    selectedTrack &&
      currentTime > selectedTrack.offsetSec + 0.15 &&
      currentTime < selectedTrack.offsetSec + ((selectedTrack.trimEndSec || selectedTrack.duration) - selectedTrack.trimStartSec) - 0.15,
  );

  return (
    <section className="shrink-0 bg-[#101217] border-t border-white/[0.08] select-none">
      {/* Transport & Quick Action Bar */}
      <div className="h-12 px-3 sm:px-4 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            disabled={!hasVideo}
            onClick={() => onSeek(trimStart)}
            className="p-2 sm:p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.07] disabled:opacity-35 cursor-pointer"
            title="Ir al inicio"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={!hasVideo}
            onClick={onTogglePlay}
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-full flex items-center justify-center bg-white text-[#0B0C0F] hover:bg-slate-200 disabled:bg-white/15 disabled:text-slate-500 transition-colors cursor-pointer"
            title="Reproducir / Pausar (Espacio)"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            disabled={!hasVideo}
            onClick={() => onSeek(trimEnd)}
            className="p-2 sm:p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.07] disabled:opacity-35 cursor-pointer"
            title="Ir al final"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <div className="ml-1 flex items-baseline gap-1 font-mono-tabular text-[11px] sm:text-xs">
            <span className="text-white font-semibold">{formatTime(currentTime)}</span>
            <span className="text-slate-500">/</span>
            <span className="text-slate-400">{formatTime(duration)}</span>
          </div>
        </div>

        {/* Quick Detach / Split Audio / Trim Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
          {hasVideo && videoHasAudio && !originalAudio.muted && (
            <button
              type="button"
              onClick={onDetachOriginalAudio}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Separar la pista de audio del video para recortarla y mezclarla"
            >
              <Unlink2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Separar audio</span>
              <span className="sm:hidden">Separar</span>
            </button>
          )}

          {selectedTrack && (
            <button
              type="button"
              disabled={!canSplitSelected}
              onClick={onSplitSelectedAudio}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-amber-300 bg-amber-500/12 hover:bg-amber-500/20 disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Dividir la pista de audio seleccionada en la posición del cabezal"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Dividir</span>
            </button>
          )}

          <div className="hidden md:flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={!hasVideo}
              onClick={() => onTrimChange(Math.min(currentTime, trimEnd - 0.2), trimEnd)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.07] disabled:opacity-35 whitespace-nowrap cursor-pointer"
              title="Recortar inicio (I)"
            >
              In <span className="font-mono-tabular text-slate-400">{formatTime(trimStart)}</span>
            </button>
            <button
              type="button"
              disabled={!hasVideo}
              onClick={() => onTrimChange(trimStart, Math.max(currentTime, trimStart + 0.2))}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.07] disabled:opacity-35 whitespace-nowrap cursor-pointer"
              title="Recortar fin (O)"
            >
              Out <span className="font-mono-tabular text-slate-400">{formatTime(trimEnd)}</span>
            </button>
          </div>
        </div>

        {/* Speed & Loop */}
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            aria-label="Velocidad"
            value={playbackRate}
            disabled={!hasVideo}
            onChange={(e) => onPlaybackRateChange(Number(e.target.value))}
            className="hidden sm:block bg-[#181B23] border border-white/[0.08] rounded-md px-2 py-1 text-xs font-mono-tabular text-slate-200 focus:outline-none focus:border-[#3B82F6] disabled:opacity-40 cursor-pointer"
          >
            <option value={0.5}>0.5×</option>
            <option value={0.75}>0.75×</option>
            <option value={1}>1×</option>
            <option value={1.25}>1.25×</option>
            <option value={1.5}>1.5×</option>
            <option value={2}>2×</option>
          </select>

          <button
            type="button"
            disabled={!hasVideo}
            onClick={onToggleLoop}
            className={`p-2 sm:p-1.5 rounded-md transition-colors disabled:opacity-35 cursor-pointer ${
              loopPreview ? 'bg-[#2563EB]/20 text-blue-300' : 'text-slate-400 hover:text-white hover:bg-white/[0.07]'
            }`}
            title="Repetir vista previa"
          >
            <Repeat className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Multi-Track Area (compact & scrollable vertically if many audio tracks) */}
      <div className="flex px-3 sm:px-4 py-2.5 gap-2.5 max-h-[210px] sm:max-h-[250px] overflow-y-auto studio-scroll">
        {/* Track Labels Column (Desktop) */}
        <div className="hidden sm:flex flex-col w-[98px] shrink-0 text-[11px] text-slate-400 pt-5 space-y-2">
          <div className="h-4 flex items-center text-slate-500">Logo PNG</div>
          <div className="h-11 flex items-center text-slate-300 font-medium">Video</div>
          <div className="h-7 flex items-center justify-between pr-1">
            <span>Audio orig.</span>
            <button
              type="button"
              onClick={onToggleMuteOriginal}
              disabled={!hasVideo}
              className="text-slate-400 hover:text-white cursor-pointer"
              title="Silenciar audio original"
            >
              {originalAudio.muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
          {audioTracks.map((track, idx) => {
            const palette = TRACK_COLORS[idx % TRACK_COLORS.length];
            const isSel = track.id === selectedAudioId;
            return (
              <div
                key={track.id}
                onClick={() => onSelectAudioTrack(track.id)}
                className={`h-8 flex items-center justify-between pr-1 cursor-pointer ${
                  isSel ? palette.text : 'text-slate-400'
                }`}
              >
                <span className="truncate text-[10px] font-medium">
                  {track.sourceType === 'detached' ? `Separado ${idx + 1}` : `Pista ${idx + 1}`}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMuteTrack(track.id);
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer shrink-0"
                  title={track.muted ? 'Activar pista' : 'Silenciar pista'}
                >
                  {track.muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            );
          })}
        </div>

        {/* Track Lanes */}
        <div
          ref={trackAreaRef}
          className="relative flex-1 min-w-0 space-y-2"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Timecode Ruler + Cover marker */}
          <div
            className={`relative h-5 border-b border-white/[0.06] touch-none ${hasVideo ? 'cursor-pointer' : 'opacity-40'}`}
            onPointerDown={(e) => handlePointerDown({ kind: 'scrub' }, e)}
          >
            {rulerTicks.map((t, idx) => (
              <div
                key={idx}
                className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                style={{
                  left: `${(idx / (rulerTicks.length - 1)) * 100}%`,
                  transform: idx === rulerTicks.length - 1 ? 'translateX(-100%)' : idx === 0 ? 'none' : 'translateX(-50%)',
                }}
              >
                <span className="text-[10px] font-mono-tabular text-slate-500 leading-none">
                  {hasVideo ? formatTime(t) : `00:0${idx}.0`}
                </span>
                <span className="w-px h-1.5 bg-white/15 self-center" />
              </div>
            ))}

            {hasVideo && cover.enabled && (
              <div
                className="absolute top-0.5 w-2 h-2 rounded-full bg-amber-400 -ml-1 pointer-events-none"
                style={{ left: `${Math.max(0, Math.min(100, (cover.timeSec / safeDur) * 100))}%` }}
                title={`Carátula en ${formatTime(cover.timeSec)}`}
              />
            )}
          </div>

          {/* Logo Overlay Bar */}
          <div className="relative h-4 rounded bg-white/[0.03] overflow-hidden">
            {logo.enabled && (
              <div
                className="absolute top-0.5 bottom-0.5 rounded bg-blue-500/25 border border-blue-400/40 px-2 flex items-center text-[9px] text-blue-200 truncate"
                style={{
                  left: logo.fullDuration || !hasVideo ? '0%' : `${(logo.startSec / safeDur) * 100}%`,
                  width:
                    logo.fullDuration || !hasVideo
                      ? '100%'
                      : `${Math.max(4, (((logo.endSec || safeDur) - logo.startSec) / safeDur) * 100)}%`,
                }}
              >
                {logo.name}
              </div>
            )}
          </div>

          {/* Video Filmstrip Track with Touch-Friendly Trim Handles */}
          <div
            className={`relative h-11 rounded-md bg-[#181B23] border border-white/[0.08] overflow-hidden touch-none ${
              hasVideo ? 'cursor-pointer' : 'opacity-45'
            }`}
            onPointerDown={(e) => handlePointerDown({ kind: 'scrub' }, e)}
          >
            {hasVideo && thumbnails.length > 0 && (
              <div className="absolute inset-0 flex">
                {thumbnails.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt=""
                    draggable={false}
                    className="h-full flex-1 object-cover min-w-0 opacity-85"
                  />
                ))}
              </div>
            )}

            {!hasVideo && (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 px-2 text-center">
                Sube un video para editar, separar audio y elegir carátula
              </div>
            )}

            {hasVideo && (
              <>
                <div
                  className="absolute inset-y-0 left-0 bg-black/70 pointer-events-none"
                  style={{ width: `${trimStartPct}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-black/70 pointer-events-none"
                  style={{ width: `${Math.max(0, 100 - trimEndPct)}%` }}
                />
                <div
                  className="absolute inset-y-0 border-y-2 border-[#3B82F6] pointer-events-none"
                  style={{
                    left: `${trimStartPct}%`,
                    width: `${Math.max(0.5, trimEndPct - trimStartPct)}%`,
                  }}
                />
                {/* Wider touch-friendly left trim handle */}
                <div
                  onPointerDown={(e) => handlePointerDown({ kind: 'trim-start' }, e)}
                  className="absolute inset-y-0 w-4 -ml-2 bg-[#3B82F6] rounded-l-md cursor-ew-resize flex items-center justify-center hover:bg-blue-400 z-10 touch-none"
                  style={{ left: `${trimStartPct}%` }}
                  title="Recortar inicio del video"
                >
                  <span className="w-0.5 h-4 bg-white rounded-full" />
                </div>
                {/* Wider touch-friendly right trim handle */}
                <div
                  onPointerDown={(e) => handlePointerDown({ kind: 'trim-end' }, e)}
                  className="absolute inset-y-0 w-4 -ml-2 bg-[#3B82F6] rounded-r-md cursor-ew-resize flex items-center justify-center hover:bg-blue-400 z-10 touch-none"
                  style={{ left: `${trimEndPct}%` }}
                  title="Recortar final del video"
                >
                  <span className="w-0.5 h-4 bg-white rounded-full" />
                </div>
              </>
            )}
          </div>

          {/* Original Video Audio Waveform Track */}
          <div
            className={`relative h-7 rounded-md bg-[#161922] border border-white/[0.06] overflow-hidden flex items-center px-1 gap-[2px] touch-none ${
              hasVideo ? 'cursor-pointer' : 'opacity-40'
            }`}
            onPointerDown={(e) => handlePointerDown({ kind: 'scrub' }, e)}
          >
            {hasVideo && originalPeaks.length > 0 ? (
              originalPeaks.map((amp, i) => {
                const posPct = (i / originalPeaks.length) * 100;
                const inTrim = posPct >= trimStartPct && posPct <= trimEndPct;
                const scaledH = originalAudio.muted
                  ? 8
                  : Math.max(10, Math.min(95, amp * 82 * Math.min(1.4, originalAudio.volume)));
                return (
                  <div
                    key={i}
                    className={`flex-1 rounded-full transition-colors ${
                      originalAudio.muted
                        ? 'bg-slate-600/25'
                        : inTrim
                          ? 'bg-blue-400/80'
                          : 'bg-slate-600/40'
                    }`}
                    style={{ height: `${scaledH}%` }}
                  />
                );
              })
            ) : (
              <span className="text-[10px] text-slate-600 px-2">
                {hasVideo ? (originalAudio.muted ? 'Audio original silenciado / separado' : 'Audio original') : 'Pista de audio original'}
              </span>
            )}
            {hasVideo && originalAudio.muted && (
              <span className="absolute right-2 text-[9px] text-slate-400 bg-black/60 px-1.5 py-0.5 rounded pointer-events-none">
                Silenciado
              </span>
            )}
          </div>

          {/* Multi-Track Independent Audio Lanes (Detached, Uploaded, Extracted, Split!) */}
          {audioTracks.map((track, idx) => {
            const palette = TRACK_COLORS[idx % TRACK_COLORS.length];
            const isSelected = track.id === selectedAudioId;
            const trimS = Math.max(0, track.trimStartSec);
            const trimE = Math.min(track.duration, track.trimEndSec || track.duration);
            const clipDur = Math.max(0.15, trimE - trimS);
            const leftPct = (track.offsetSec / safeDur) * 100;
            const widthPct = track.loop
              ? Math.max(4, 100 - leftPct)
              : Math.min(100 - leftPct, (clipDur / safeDur) * 100);

            // Slice waveform peaks proportionally to the trimmed segment
            const startIdx = Math.floor((trimS / track.duration) * track.peaks.length);
            const endIdx = Math.max(startIdx + 4, Math.ceil((trimE / track.duration) * track.peaks.length));
            const visiblePeaks = track.peaks.slice(startIdx, endIdx).slice(0, 100);

            return (
              <div
                key={track.id}
                className="relative h-8 rounded-md bg-[#12161E] border border-white/[0.06] overflow-hidden"
                onClick={() => onSelectAudioTrack(track.id)}
              >
                <div
                  onPointerDown={(e) => {
                    onSelectAudioTrack(track.id);
                    handlePointerDown(
                      {
                        kind: 'audio-offset',
                        id: track.id,
                        startX: e.clientX,
                        initialOffset: track.offsetSec,
                      },
                      e,
                    );
                  }}
                  className={`absolute inset-y-0.5 rounded ${palette.bg} border ${
                    isSelected ? 'border-white ring-1 ring-white/40' : palette.border
                  } flex items-center px-2.5 gap-[2px] overflow-hidden touch-none cursor-grab active:cursor-grabbing`}
                  style={{ left: `${leftPct}%`, width: `${Math.max(4, widthPct)}%` }}
                  title={`${track.name} — arrastra para mover o recorta en los bordes`}
                >
                  {visiblePeaks.map((amp, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-full ${track.muted ? 'bg-red-400/25' : palette.bar}`}
                      style={{
                        height: `${track.muted ? 10 : Math.max(12, Math.min(92, amp * 80 * Math.min(1.4, track.volume)))}%`,
                      }}
                    />
                  ))}

                  {/* Compact clip name label */}
                  <span className="absolute left-3.5 top-0.5 text-[9px] font-medium text-white/90 drop-shadow truncate max-w-[85%] pointer-events-none">
                    {track.name}
                  </span>

                  {/* Left trim handle for this audio clip */}
                  <div
                    onPointerDown={(e) => {
                      onSelectAudioTrack(track.id);
                      handlePointerDown(
                        {
                          kind: 'audio-trim-start',
                          id: track.id,
                          startX: e.clientX,
                          initialOffset: track.offsetSec,
                          initialTrimStart: trimS,
                          initialTrimEnd: trimE,
                        },
                        e,
                      );
                    }}
                    className="absolute inset-y-0 left-0 w-2.5 bg-white/80 hover:bg-white cursor-ew-resize z-10 touch-none"
                    title="Recortar inicio de esta pista de audio"
                  />

                  {/* Right trim handle for this audio clip */}
                  <div
                    onPointerDown={(e) => {
                      onSelectAudioTrack(track.id);
                      handlePointerDown(
                        {
                          kind: 'audio-trim-end',
                          id: track.id,
                          startX: e.clientX,
                          initialTrimStart: trimS,
                          initialTrimEnd: trimE,
                          duration: track.duration,
                        },
                        e,
                      );
                    }}
                    className="absolute inset-y-0 right-0 w-2.5 bg-white/80 hover:bg-white cursor-ew-resize z-10 touch-none"
                    title="Recortar final de esta pista de audio"
                  />
                </div>
              </div>
            );
          })}

          {/* Global Playhead */}
          {hasVideo && (
            <div
              className="absolute top-0 bottom-0 w-px bg-white pointer-events-none z-20"
              style={{ left: `${playheadPct}%` }}
            >
              <div className="w-2.5 h-2.5 -ml-[4.5px] -mt-0.5 rounded-sm bg-white rotate-45 shadow" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
