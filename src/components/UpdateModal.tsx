import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderDown,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { InstalledAppInfo, RemoteReleaseInfo, UpdateStatus } from '../utils/appUpdater';
import { formatFileSize } from '../utils/audioUtils';

interface UpdateModalProps {
  isOpen: boolean;
  appInfo: InstalledAppInfo | null;
  release: RemoteReleaseInfo | null;
  status: UpdateStatus;
  progress: number;
  receivedBytes: number;
  totalBytes: number;
  errorMessage: string | null;
  savedDownloadsMessage?: string | null;
  autoDownload: boolean;
  onToggleAutoDownload: (enabled: boolean) => void;
  onCheckNow: () => void;
  onDownload: () => void;
  onInstall: () => void;
  onOpenDownloads?: () => void;
  onOpenReleasePage: () => void;
  onClose: () => void;
}

export function UpdateModal({
  isOpen,
  appInfo,
  release,
  status,
  progress,
  receivedBytes,
  totalBytes,
  errorMessage,
  savedDownloadsMessage,
  autoDownload,
  onToggleAutoDownload,
  onCheckNow,
  onDownload,
  onInstall,
  onOpenDownloads,
  onOpenReleasePage,
  onClose,
}: UpdateModalProps) {
  if (!isOpen) return null;

  const isNative = Boolean(appInfo?.isNative);
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="updater-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#151820] border border-white/[0.1] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[#60A5FA]" />
            <div>
              <h2 id="updater-modal-title" className="text-base font-semibold text-white">
                Actualizaciones de la app
              </h2>
              <p className="text-[11px] font-mono-tabular text-slate-400">
                Instalada: v{appInfo?.versionName || '1.0.0'}
                {appInfo && appInfo.versionCode > 0 ? ` (#${appInfo.versionCode})` : ''}
              </p>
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

        <div className="p-5 space-y-4">
          {status === 'checking' && (
            <div className="flex items-center gap-2.5 text-sm text-blue-200 py-3">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Buscando nuevas versiones en GitHub…</span>
            </div>
          )}

          {status === 'up-to-date' && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-emerald-200">Tienes la última versión</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {release
                    ? `Versión más reciente en GitHub: v${release.versionName} (#${release.versionCode}).`
                    : 'No hay actualizaciones pendientes en este momento.'}
                </p>
              </div>
            </div>
          )}

          {(status === 'available' || status === 'downloading' || status === 'ready' || status === 'needs-permission') &&
            release && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-[#0E1016] border border-[#3B82F6]/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      Nueva versión v{release.versionName}
                    </span>
                    <span className="text-[11px] font-mono-tabular text-blue-300">
                      #{release.versionCode}
                      {release.sizeBytes > 0 ? ` · ${formatFileSize(release.sizeBytes)}` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                    {release.notes}
                  </p>
                  {release.sha256 && (
                    <div className="inline-flex items-center gap-1 text-[10px] text-emerald-400/90">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verificación SHA-256 incluida
                    </div>
                  )}
                </div>

                {status === 'downloading' && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-blue-300 font-medium">Descargando APK…</span>
                      <span className="font-mono-tabular text-white">
                        {pct}%
                        {totalBytes > 0
                          ? ` (${formatFileSize(receivedBytes)} / ${formatFileSize(totalBytes)})`
                          : ''}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full bg-[#2563EB] transition-[width] duration-150"
                        style={{ width: `${Math.max(3, pct)}%` }}
                      />
                    </div>
                  </div>
                )}

                {status === 'ready' && (
                  <div className="space-y-2">
                    <div className="flex items-start gap-2 text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-3">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-medium">
                          {savedDownloadsMessage || `Descargada y guardada en Descargas/CorteRapido-v${release.versionName}.apk`}
                        </p>
                        <p className="text-[11px] text-emerald-100/80 leading-relaxed">
                          Puedes instalarla ahora o manualmente desde la carpeta Descargas de tu teléfono.
                        </p>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed px-1">
                      Si Android muestra conflicto con la versión anterior (por cambio de firma en compilaciones antiguas), desinstala la app actual una sola vez e instala el archivo de Descargas; las próximas versiones se actualizarán encima sin desinstalar.
                    </p>
                  </div>
                )}

                {status === 'needs-permission' && (
                  <div className="space-y-2">
                    <div className="flex items-start gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        Activa «Permitir desde esta fuente» en Android, regresa aquí y pulsa «Instalar actualización», o ábrela manualmente desde Descargas.
                      </span>
                    </div>
                    {savedDownloadsMessage && (
                      <p className="text-[11px] text-emerald-300/90 px-1">{savedDownloadsMessage}</p>
                    )}
                  </div>
                )}
              </div>
            )}

          {status === 'error' && errorMessage && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {/* Auto-download preference */}
          <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0E1016] border border-white/[0.07] cursor-pointer">
            <div>
              <span className="text-xs font-medium text-slate-200 block">
                Descarga automática en segundo plano
              </span>
              <span className="text-[11px] text-slate-400 block">
                Al abrir el APK, descarga la nueva versión y te avisa para instalarla
              </span>
            </div>
            <input
              type="checkbox"
              checked={autoDownload}
              onChange={(e) => onToggleAutoDownload(e.target.checked)}
              className="w-4 h-4 accent-[#2563EB] shrink-0"
            />
          </label>

          {/* Actions */}
          <div className="space-y-2 pt-1">
            {(status === 'ready' || status === 'needs-permission') && isNative && (
              <>
                <button
                  type="button"
                  onClick={onInstall}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Instalar actualización ahora
                </button>
                {onOpenDownloads && (
                  <button
                    type="button"
                    onClick={onOpenDownloads}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-blue-200 bg-[#2563EB]/20 hover:bg-[#2563EB]/30 border border-[#3B82F6]/30 rounded-xl transition-colors cursor-pointer"
                  >
                    <FolderDown className="w-4 h-4" />
                    Abrir Descargas
                  </button>
                )}
              </>
            )}

            {status === 'available' && isNative && (
              <button
                type="button"
                onClick={onDownload}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Descargar actualización
              </button>
            )}

            {status !== 'downloading' && (
              <button
                type="button"
                disabled={status === 'checking'}
                onClick={onCheckNow}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-200 bg-white/[0.07] hover:bg-white/[0.12] disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${status === 'checking' ? 'animate-spin' : ''}`} />
                Buscar actualizaciones en GitHub
              </button>
            )}

            {release?.releaseUrl && (
              <button
                type="button"
                onClick={onOpenReleasePage}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Ver versión en GitHub
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
