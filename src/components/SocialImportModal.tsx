import { FormEvent, useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Link2, Loader2, Upload, X } from 'lucide-react';
import { SocialExtractResponse } from '../types/editor';

interface SocialImportModalProps {
  isOpen: boolean;
  initialUrl?: string;
  onClose: () => void;
  onExtracted: (result: SocialExtractResponse) => void;
  onFallbackUpload: () => void;
}

const SUPPORTED_PLATFORMS = 'TikTok · Instagram · Facebook · YouTube · X · Vimeo · Reddit · MP4 directo';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function SocialImportModal({
  isOpen,
  initialUrl,
  onClose,
  onExtracted,
  onFallbackUpload,
}: SocialImportModalProps) {
  const [url, setUrl] = useState(initialUrl || '');
  const [loading, setLoading] = useState(false);
  const [errorResult, setErrorResult] = useState<SocialExtractResponse | null>(null);

  useEffect(() => {
    if (isOpen && initialUrl) {
      setUrl(initialUrl);
      setErrorResult(null);
    }
  }, [isOpen, initialUrl]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = url.trim();
    if (!cleaned) return;
    setLoading(true);
    setErrorResult(null);

    try {
      const res = await fetch(`${API_BASE}/api/extract-social`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleaned }),
      });
      const data = (await res.json()) as SocialExtractResponse;
      if (data.ok && data.videoProxyUrl) {
        const resolvedVideoUrl = data.videoProxyUrl.startsWith('/')
          ? `${API_BASE}${data.videoProxyUrl}`
          : data.videoProxyUrl;
        const resolvedThumbUrl =
          data.thumbnailUrl && data.thumbnailUrl.startsWith('/')
            ? `${API_BASE}${data.thumbnailUrl}`
            : data.thumbnailUrl;
        onExtracted({
          ...data,
          videoProxyUrl: resolvedVideoUrl,
          thumbnailUrl: resolvedThumbUrl,
        });
        setUrl('');
        setErrorResult(null);
        onClose();
      } else {
        setErrorResult(data);
      }
    } catch {
      const missingBackendInApk = !API_BASE && typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
      setErrorResult({
        ok: false,
        platform: 'unknown',
        message: missingBackendInApk
          ? 'Este APK se compiló sin URL de servidor para importar enlaces externos. Sube el video directamente desde tu galería o vuelve a compilar el APK en GitHub Actions indicando api_base_url.'
          : 'No se pudo conectar con el servidor de extracción. Verifica tu conexión o sube el archivo directamente.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        setErrorResult(null);
      }
    } catch {
      // Clipboard permission denied; user can paste manually
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-import-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-[#151820] border border-white/[0.1] shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="social-import-title" className="text-lg font-semibold text-white">
              Importar desde enlace
            </h2>
            <p className="text-xs text-slate-400 mt-1">{SUPPORTED_PLATFORMS}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="social-url-input" className="block text-xs font-medium text-slate-300 mb-2">
              Pega la URL del video
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="social-url-input"
                  type="url"
                  required
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (errorResult) setErrorResult(null);
                  }}
                  placeholder="https://www.tiktok.com/@usuario/video/..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#0D0F14] border border-white/[0.1] rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6] transition-colors"
                  autoFocus
                />
              </div>
              <button
                type="button"
                onClick={handlePaste}
                className="px-3 py-2.5 text-xs font-medium text-slate-300 bg-white/[0.06] hover:bg-white/[0.1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pegar
              </button>
            </div>
          </div>

          {errorResult && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/25 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
                <div className="min-w-0 space-y-1">
                  {errorResult.title && (
                    <p className="text-sm font-medium text-white truncate">{errorResult.title}</p>
                  )}
                  <p className="text-xs leading-relaxed text-red-200/90">
                    {errorResult.message || 'No se pudo extraer este video automáticamente.'}
                  </p>
                </div>
              </div>
              {errorResult.thumbnailUrl && (
                <div className="flex items-center gap-3 pt-1">
                  <img
                    src={errorResult.thumbnailUrl}
                    alt={errorResult.title || 'Vista previa del enlace'}
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 rounded object-cover border border-white/10 shrink-0"
                  />
                  <div className="text-xs text-slate-400 min-w-0">
                    <div className="truncate text-slate-200">{errorResult.author || errorResult.platform}</div>
                    <div>Vista previa detectada</div>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onFallbackUpload();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Subir video desde mi equipo
              </button>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white rounded-lg hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !url.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Extrayendo…
                </>
              ) : (
                <>
                  Extraer y editar
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>

        <p className="text-[11px] leading-relaxed text-slate-500 mt-5 pt-4 border-t border-white/[0.06]">
          Admite videos y Reels públicos de Facebook, TikTok, Instagram, X, Reddit y enlaces directos MP4/WebM de forma nativa.
          Para ampliar la compatibilidad con YouTube u otras plataformas restringidas, el servidor también admite <span className="font-mono-tabular text-slate-400">COBALT_API_URL</span>.
        </p>
      </div>
    </div>
  );
}
