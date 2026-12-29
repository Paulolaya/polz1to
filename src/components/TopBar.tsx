import { Download, FolderOpen, Link2, RotateCcw } from 'lucide-react';
import { getPresetById, AspectRatioId } from '../types/editor';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  hasVideo: boolean;
  videoName: string;
  aspectRatio: AspectRatioId;
  onOpenUpload: () => void;
  onOpenSocialImport: () => void;
  onResetProject: () => void;
  onOpenExport: () => void;
  isExporting: boolean;
}

export function TopBar({
  hasVideo,
  videoName,
  aspectRatio,
  onOpenUpload,
  onOpenSocialImport,
  onResetProject,
  onOpenExport,
  isExporting,
}: TopBarProps) {
  const preset = getPresetById(aspectRatio);

  return (
    <header className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-3 sm:gap-6 bg-[#101217] border-b border-white/[0.08]">
      {/* Zone 1: Brand wordmark */}
      <span className="text-[16px] sm:text-[17px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
        CorteRápido
      </span>

      {/* Zone 2: Context actions & active file summary (Desktop) */}
      <div className="hidden lg:flex items-center gap-5 min-w-0">
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-4 h-4" />
          Subir video
        </button>

        <button
          type="button"
          onClick={onOpenSocialImport}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Link2 className="w-4 h-4" />
          Desde enlace
        </button>

        {hasVideo && (
          <>
            <span className="h-4 w-px bg-white/10 shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
              <span className="truncate max-w-[180px] text-slate-300">{videoName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular whitespace-nowrap shrink-0">
                {preset.id} ({preset.width}×{preset.height})
              </span>
            </div>
            <button
              type="button"
              onClick={onResetProject}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Nuevo proyecto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpiar
            </button>
          </>
        )}
      </div>

      {/* Zone 3: Mobile quick icons + Install App + Export CTA */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenUpload}
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
          aria-label="Subir video"
          title="Subir video"
        >
          <FolderOpen className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenSocialImport}
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
          aria-label="Importar desde enlace"
          title="Importar desde enlace"
        >
          <Link2 className="w-4 h-4" />
        </button>

        <div className="hidden sm:block">
          <PWAInstallButton />
        </div>

        <button
          type="button"
          onClick={onOpenExport}
          disabled={!hasVideo || isExporting}
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Exportar</span>
        </button>
      </div>
    </header>
  );
}
