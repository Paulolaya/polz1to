import { CheckCircle2, Download, Share2, X } from 'lucide-react';
import { ExportCompleteResult } from '../types/editor';
import { formatFileSize, formatTimeShort } from '../utils/audioUtils';

interface ExportCompleteModalProps {
  result: ExportCompleteResult | null;
  isSharing: boolean;
  onShare: () => void;
  onSaveAgain: () => void;
  onClose: () => void;
}

export function ExportCompleteModal({
  result,
  isSharing,
  onShare,
  onSaveAgain,
  onClose,
}: ExportCompleteModalProps) {
  if (!result) return null;
  const isImage = result.kind === 'image' || result.mimeType.startsWith('image/');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-complete-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#151820] border border-white/[0.1] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2 id="export-complete-title" className="text-base font-semibold text-white">
                {isImage ? '¡Imagen lista!' : '¡Video listo!'}
              </h2>
              <p className="text-xs text-emerald-300/90 mt-0.5">{result.galleryMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5">
          <div className="rounded-xl overflow-hidden bg-black border border-white/[0.08] aspect-video flex items-center justify-center">
            {isImage ? (
              <img
                src={result.previewUrl}
                alt={result.filename}
                className="w-full h-full object-contain"
              />
            ) : (
              <video
                src={result.previewUrl}
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            )}
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] font-mono-tabular text-slate-400 px-0.5">
            <span className="truncate max-w-[180px] text-slate-300">{result.filename}</span>
            <span className="whitespace-nowrap shrink-0">
              {isImage && result.width && result.height
                ? `${result.width}×${result.height} · ${result.extension.toUpperCase()} · ${formatFileSize(result.blob.size)}`
                : `${result.resolution} · ${formatTimeShort(result.durationSec)} · ${formatFileSize(result.blob.size)}`}
            </span>
          </div>
        </div>

        <div className="p-5 space-y-2">
          <button
            type="button"
            disabled={isSharing}
            onClick={onShare}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            {isSharing ? 'Abriendo compartir…' : isImage ? 'Compartir imagen' : 'Compartir video'}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSaveAgain}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-200 bg-white/[0.07] hover:bg-white/[0.12] rounded-xl transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Guardar copia
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-300 bg-[#0D0F14] hover:bg-white/[0.08] border border-white/[0.08] rounded-xl transition-colors cursor-pointer"
            >
              Seguir editando
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
