import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Link2,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ProjectKind, SavedProjectSummary } from '../types/editor';
import { formatRelativeTime } from '../utils/projectStore';

interface HomeHubProps {
  projects: SavedProjectSummary[];
  currentProjectId: string | null;
  updateState: 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'ready' | 'error';
  onStartVideoUpload: () => void;
  onStartImageUpload: () => void;
  onOpenSocialImport: () => void;
  onTryDemoVideo: () => void;
  onTryDemoImage: () => void;
  onOpenProject: (id: string) => void;
  onRenameProject: (id: string, title: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onOpenUpdater: () => void;
  onReturnToEditor?: () => void;
  hasActiveSession?: boolean;
  activeSessionKind?: ProjectKind;
}

function formatDuration(sec: number): string {
  if (!sec || !Number.isFinite(sec)) return '0:00';
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  projects,
  currentProjectId,
  updateState,
  onStartVideoUpload,
  onStartImageUpload,
  onOpenSocialImport,
  onTryDemoVideo,
  onTryDemoImage,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onOpenUpdater,
  onReturnToEditor,
  hasActiveSession = false,
  activeSessionKind = 'video',
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'video' | 'image'>('all');
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      const kind = p.kind || 'video';
      if (filterKind !== 'all' && kind !== filterKind) return false;
      if (q && !p.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, filterKind, query]);

  const counts = useMemo(() => {
    const video = projects.filter((p) => (p.kind || 'video') === 'video').length;
    const image = projects.filter((p) => p.kind === 'image').length;
    return { all: projects.length, video, image };
  }, [projects]);

  const hasUpdateDot =
    updateState === 'available' || updateState === 'ready' || updateState === 'downloading';

  const commitRename = (id: string) => {
    const next = draftTitle.trim();
    if (next) onRenameProject(id, next);
    setEditingId(null);
  };

  return (
    <div className="min-h-screen bg-[#0B0C0F] text-[#F1F5F9] flex flex-col">
      {/* Subtle 3-zone header */}
      <header className="sticky top-0 z-20 h-14 border-b border-white/[0.06] bg-[#0B0C0F]/92 backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/pwa-192x192.png"
              alt="CorteRápido"
              className="h-7 w-7 rounded-lg object-cover border border-white/[0.1]"
            />
            <span className="text-[15px] font-semibold tracking-tight text-white whitespace-nowrap">
              CorteRápido
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenUpdater}
              className="relative inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-[#12141A] px-3 text-[12px] font-medium text-[#CBD5E1] transition-colors hover:bg-[#181B23] hover:text-white whitespace-nowrap shrink-0"
              title="Buscar actualizaciones"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${updateState === 'checking' || updateState === 'downloading' ? 'animate-spin text-[#60A5FA]' : ''}`}
              />
              <span className="hidden sm:inline">
                {updateState === 'ready'
                  ? 'Instalar actualización'
                  : updateState === 'available'
                    ? 'Nueva versión'
                    : 'Actualizaciones'}
              </span>
              {hasUpdateDot && (
                <span
                  className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-[#0B0C0F] ${
                    updateState === 'ready' ? 'bg-emerald-400' : 'bg-[#3B82F6]'
                  }`}
                />
              )}
            </button>

            {hasActiveSession && onReturnToEditor && (
              <button
                type="button"
                onClick={onReturnToEditor}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
              >
                <span className="hidden sm:inline">
                  Volver al {activeSessionKind === 'image' ? 'editor de imagen' : 'editor'}
                </span>
                <span className="sm:hidden">Continuar</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero */}
        <section className="mb-8 sm:mb-10">
          <h1
            className="text-[28px] sm:text-[40px] font-bold tracking-[-0.025em] leading-[1.08] text-white"
            style={{ textWrap: 'balance' }}
          >
            Crea y edita en segundos
          </h1>
          <p className="mt-2.5 max-w-xl text-[14px] sm:text-[15px] leading-relaxed text-[#94A3B8]">
            Elige si quieres editar un video o una imagen. Todo tu progreso se guarda automáticamente en este dispositivo.
          </p>
        </section>

        {/* Two primary mode cards */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 mb-12">
          {/* Video Editor Card */}
          <div className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#12141A] p-6 transition-colors hover:border-[#3B82F6]/45">
            <div>
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#2563EB]/15 text-[#60A5FA] border border-[#3B82F6]/25">
                <Film className="h-5 w-5" />
              </div>
              <h2 className="text-[20px] font-semibold tracking-tight text-white">
                Editar video
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#94A3B8]">
                Reencuadre vertical y horizontal, auto-seguimiento inteligente, audio multipista, textos animados y filtros de cine.
              </p>
              <div className="mt-3 text-[12px] text-[#64748B]">
                MP4 · WebM · MOV · TikTok · Reels · Shorts
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onStartVideoUpload}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4" />
                <span>Subir video</span>
              </button>
              <button
                type="button"
                onClick={onOpenSocialImport}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#181B23] px-3.5 text-[13px] font-medium text-[#E2E8F0] transition-colors hover:bg-[#202430] whitespace-nowrap shrink-0"
              >
                <Link2 className="h-4 w-4 text-[#94A3B8]" />
                <span>Desde enlace</span>
              </button>
              <button
                type="button"
                onClick={onTryDemoVideo}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-medium text-[#94A3B8] transition-colors hover:text-white whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Probar demo</span>
              </button>
            </div>
          </div>

          {/* Image Editor Card */}
          <div className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#12141A] p-6 transition-colors hover:border-emerald-400/40">
            <div>
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                <ImageIcon className="h-5 w-5" />
              </div>
              <h2 className="text-[20px] font-semibold tracking-tight text-white">
                Editar imagen
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#94A3B8]">
                Diseña miniaturas, historias y publicaciones con textos modernos, tu logo transparente, marcos redondeados y colorización.
              </p>
              <div className="mt-3 text-[12px] text-[#64748B]">
                PNG · JPG · WebP · Escala 2× · Galería
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onStartImageUpload}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F1F5F9] px-4 text-[13px] font-semibold text-[#0B0C0F] transition-colors hover:bg-white whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4" />
                <span>Subir imagen</span>
              </button>
              <button
                type="button"
                onClick={onTryDemoImage}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#181B23] px-3.5 text-[13px] font-medium text-[#E2E8F0] transition-colors hover:bg-[#202430] whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4 text-emerald-300" />
                <span>Crear desde lienzo</span>
              </button>
            </div>
          </div>
        </section>

        {/* Recent Projects Section */}
        <section>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-[18px] font-semibold tracking-tight text-white">
                Proyectos recientes
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
                {projects.length === 0
                  ? 'Aún no hay proyectos guardados'
                  : `${projects.length} ${projects.length === 1 ? 'proyecto guardado' : 'proyectos guardados'} con autoguardado`}
              </p>
            </div>

            {projects.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#12141A] p-0.5">
                  {([
                    { id: 'all', label: `Todos (${counts.all})` },
                    { id: 'video', label: `Videos (${counts.video})` },
                    { id: 'image', label: `Imágenes (${counts.image})` },
                  ] as const).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilterKind(item.id)}
                      className={`h-7 rounded-md px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        filterKind === item.id
                          ? 'bg-[#202430] text-white'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar…"
                    className="h-8 w-40 sm:w-48 rounded-lg border border-white/[0.08] bg-[#12141A] pl-8 pr-2.5 text-[12px] text-white placeholder-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#12141A]/50 px-6 py-12 text-center">
              <p className="text-[14px] font-medium text-[#CBD5E1]">
                Tus proyectos aparecerán aquí automáticamente
              </p>
              <p className="mt-1 text-[12px] text-[#64748B]">
                Sube un video o una imagen arriba para empezar. Si sales de la app, podrás retomar justo donde lo dejaste.
              </p>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.07] bg-[#12141A] px-6 py-10 text-center text-[13px] text-[#94A3B8]">
              No se encontraron proyectos con ese filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filteredProjects.map((project) => {
                const kind = project.kind || 'video';
                const isActive = project.id === currentProjectId;
                const metaParts = [
                  kind === 'image' ? 'Imagen' : 'Video',
                  project.aspectRatio,
                  formatRelativeTime(project.updatedAt),
                ];
                if (project.textCount > 0) {
                  metaParts.push(`${project.textCount} ${project.textCount === 1 ? 'texto' : 'textos'}`);
                }

                return (
                  <article
                    key={project.id}
                    className={`group flex flex-col overflow-hidden rounded-xl border bg-[#12141A] transition-colors ${
                      isActive
                        ? 'border-[#3B82F6]/60'
                        : 'border-white/[0.07] hover:border-white/[0.18]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProject(project.id)}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-[#090A0D] text-left focus:outline-none"
                    >
                      {project.thumbnailDataUrl ? (
                        <img
                          src={project.thumbnailDataUrl}
                          alt={project.title}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#475569]">
                          {kind === 'image' ? (
                            <ImageIcon className="h-7 w-7" />
                          ) : (
                            <Film className="h-7 w-7" />
                          )}
                        </div>
                      )}
                      {kind === 'video' && project.durationSec > 0 && (
                        <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white tabular-nums">
                          {formatDuration(project.durationSec)}
                        </span>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col p-3">
                      {editingId === project.id ? (
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onBlur={() => commitRename(project.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(project.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="w-full rounded-md border border-[#3B82F6] bg-[#0B0C0F] px-2 py-1 text-[13px] font-medium text-white focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenProject(project.id)}
                          className="truncate text-left text-[13px] font-semibold text-[#F1F5F9] hover:text-white"
                          title={project.title}
                        >
                          {project.title}
                        </button>
                      )}

                      <p className="mt-1 truncate text-[11px] text-[#64748B] tabular-nums">
                        {metaParts.join(' · ')}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-1 border-t border-white/[0.06] pt-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenProject(project.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-[#60A5FA] transition-colors hover:bg-[#2563EB]/15 whitespace-nowrap"
                        >
                          <span>{isActive ? 'Continuar' : 'Abrir'}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(project.id);
                              setDraftTitle(project.title);
                            }}
                            title="Renombrar"
                            className="flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-white/[0.06] hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateProject(project.id)}
                            title="Duplicar"
                            className="flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-white/[0.06] hover:text-white"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(project.id)}
                            title="Eliminar"
                            className="flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-red-500/15 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-white/[0.05] py-4">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 text-[11px] text-[#475569] sm:px-6">
          <span>CorteRápido · Edición local privada</span>
          <span className="inline-flex items-center gap-1.5">
            <Download className="h-3 w-3" />
            <span>Guardado automático en galería</span>
          </span>
        </div>
      </footer>
    </div>
  );
};
