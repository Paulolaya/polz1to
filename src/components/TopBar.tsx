import { ArrowDownToLine, Check, Download, FolderClock, FolderOpen, Home, Link2, Loader2, Redo2, RefreshCw, RotateCcw, Undo2 } from 'lucide-react';
import { getPresetById, AspectRatioId, ProjectKind } from '../types/editor';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  mode?: ProjectKind;
  hasVideo: boolean;
  videoName: string;
  aspectRatio: AspectRatioId;
  projectCount: number;
  autoSaveState: 'idle' | 'saving' | 'saved';
  canUndo: boolean;
  canRedo: boolean;
  updateState: 'none' | 'available' | 'downloading' | 'ready';
  onGoHome?: () => void;
  onOpenUpdates: () => void;
  onOpenProjects: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenUpload: () => void;
  onOpenSocialImport: () => void;
  onResetProject: () => void;
  onOpenExport: () => void;
  isExporting: boolean;
}

export function TopBar({
  mode = 'video',
  hasVideo,
  videoName,
  aspectRatio,
  projectCount,
  autoSaveState,
  canUndo,
  canRedo,
  updateState,
  onGoHome,
  onOpenUpdates,
  onOpenProjects,
  onUndo,
  onRedo,
  onOpenUpload,
  onOpenSocialImport,
  onResetProject,
  onOpenExport,
  isExporting,
}: TopBarProps) {
  const preset = getPresetById(aspectRatio);
  const isImage = mode === 'image';

  return (
    <header className="h-14 shrink-0 px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-5 bg-[#101217] border-b border-white/[0.08]">
      {/* Zone 1: Home + Brand wordmark + compact Proyectos access */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {onGoHome && (
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.12] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Volver al inicio"
            aria-label="Inicio"
          >
            <Home className="w-3.5 h-3.5 text-slate-300" />
            <span className="hidden sm:inline">Inicio</span>
          </button>
        )}
        <span className="text-[15px] sm:text-[17px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          CorteRápido
        </span>
        <button
          type="button"
          onClick={onOpenProjects}
          className="relative inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.12] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Mis proyectos guardados"
          aria-label="Mis proyectos"
        >
          <FolderClock className="w-3.5 h-3.5 text-[#60A5FA]" />
          <span className="hidden md:inline">Proyectos</span>
          {projectCount > 0 && (
            <span className="text-[10px] font-mono-tabular px-1.5 py-0.2 rounded bg-[#2563EB]/30 text-blue-200 leading-tight">
              {projectCount}
            </span>
          )}
        </button>
      </div>

      {/* Zone 2: Context actions & active file summary (Desktop) */}
      <div className="hidden lg:flex items-center gap-4 min-w-0">
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-4 h-4" />
          {isImage ? 'Subir imagen' : 'Subir video'}
        </button>

        {!isImage && (
          <button
            type="button"
            onClick={onOpenSocialImport}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Link2 className="w-4 h-4" />
            Desde enlace
          </button>
        )}

        {hasVideo && (
          <>
            <span className="h-4 w-px bg-white/10 shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
              <span className="truncate max-w-[150px] text-slate-300">{videoName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular whitespace-nowrap shrink-0">
                {preset.id}
              </span>
              {autoSaveState === 'saving' && (
                <span className="inline-flex items-center gap-1 text-[11px] text-blue-300 whitespace-nowrap shrink-0">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Guardando
                </span>
              )}
              {autoSaveState === 'saved' && (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 whitespace-nowrap shrink-0">
                  <Check className="w-3 h-3" />
                  Guardado
                </span>
              )}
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

      {/* Zone 3: Undo/Redo + Mobile quick icons + Install App + Export CTA */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {hasVideo && (
          <div className="flex items-center gap-0.5 mr-0.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className="p-1.5 sm:p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Deshacer (Ctrl+Z)"
              aria-label="Deshacer"
            >
              <Undo2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              className="p-1.5 sm:p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Rehacer (Ctrl+Shift+Z)"
              aria-label="Rehacer"
            >
              <Redo2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onOpenUpload}
          className="lg:hidden p-1.5 sm:p-2 rounded-lg text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
          aria-label={isImage ? 'Subir imagen' : 'Subir video'}
          title={isImage ? 'Subir imagen' : 'Subir video'}
        >
          <FolderOpen className="w-4 h-4" />
        </button>

        {!isImage && (
          <button
            type="button"
            onClick={onOpenSocialImport}
            className="lg:hidden p-1.5 sm:p-2 rounded-lg text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
            aria-label="Importar desde enlace"
            title="Importar desde enlace"
          >
            <Link2 className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenUpdates}
          className="relative p-1.5 sm:p-2 rounded-lg text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
          aria-label="Actualizaciones"
          title="Buscar actualizaciones"
        >
          {updateState === 'downloading' ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#60A5FA]" />
          ) : updateState === 'ready' || updateState === 'available' ? (
            <ArrowDownToLine className={`w-4 h-4 ${updateState === 'ready' ? 'text-emerald-400' : 'text-[#60A5FA]'}`} />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          {(updateState === 'available' || updateState === 'ready') && (
            <span
              className={`absolute top-1 right-1 w-2 h-2 rounded-full ${
                updateState === 'ready' ? 'bg-emerald-400' : 'bg-[#3B82F6]'
              }`}
            />
          )}
        </button>

        <div className="hidden sm:block">
          <PWAInstallButton />
        </div>

        <button
          type="button"
          onClick={onOpenExport}
          disabled={!hasVideo || isExporting}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Exportar</span>
        </button>
      </div>
    </header>
  );
}
