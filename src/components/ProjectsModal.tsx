import { useState } from 'react';
import { Copy, Film, FolderOpen, Image as ImageIcon, Pencil, Plus, Trash2, X, Check } from 'lucide-react';
import { SavedProjectSummary } from '../types/editor';
import { formatTimeShort } from '../utils/audioUtils';
import { formatRelativeTime } from '../utils/projectStore';

interface ProjectsModalProps {
  isOpen: boolean;
  projects: SavedProjectSummary[];
  activeProjectId: string | null;
  onClose: () => void;
  onNewProject: () => void;
  onOpenProject: (id: string) => void;
  onRenameProject: (id: string, newTitle: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
}

export function ProjectsModal({
  isOpen,
  projects,
  activeProjectId,
  onClose,
  onNewProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
}: ProjectsModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  if (!isOpen) return null;

  const commitRename = () => {
    if (editingId && draftTitle.trim()) {
      onRenameProject(editingId, draftTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85dvh] flex flex-col rounded-2xl bg-[#151820] border border-white/[0.1] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-5 h-5 text-[#60A5FA]" />
            <div>
              <h2 id="projects-modal-title" className="text-base font-semibold text-white">
                Mis proyectos
              </h2>
              <p className="text-[11px] text-slate-400">
                Autoguardado local continuo en tu dispositivo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onNewProject();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll p-4 sm:p-5">
          {projects.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <Film className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">Todavía no tienes proyectos guardados</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Cuando subas un video y edites, CorteRápido guardará tu avance automáticamente aquí para que nunca lo pierdas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {projects.map((p) => {
                const isActive = p.id === activeProjectId;
                const isEditing = editingId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`group flex gap-3 p-2.5 rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-[#2563EB]/12 border-[#3B82F6]/60'
                        : 'bg-[#0E1016] border-white/[0.07] hover:border-white/[0.18]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenProject(p.id);
                        onClose();
                      }}
                      className="relative w-20 h-20 rounded-lg overflow-hidden bg-black border border-white/[0.08] shrink-0 cursor-pointer flex items-center justify-center"
                    >
                      {p.thumbnailDataUrl ? (
                        <img
                          src={p.thumbnailDataUrl}
                          alt={p.title}
                          className="w-full h-full object-cover"
                        />
                      ) : p.kind === 'image' ? (
                        <ImageIcon className="w-6 h-6 text-emerald-400/70" />
                      ) : (
                        <Film className="w-6 h-6 text-slate-600" />
                      )}
                      {p.kind !== 'image' && p.durationSec > 0 && (
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 text-[9px] font-mono-tabular bg-black/80 text-white rounded">
                          {formatTimeShort(p.durationSec)}
                        </span>
                      )}
                    </button>

                    <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                      <div>
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename();
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              autoFocus
                              className="w-full px-2 py-1 text-xs bg-[#151820] border border-[#3B82F6] rounded text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={commitRename}
                              className="p-1 text-emerald-400 hover:bg-white/[0.08] rounded cursor-pointer"
                              aria-label="Guardar nombre"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenProject(p.id);
                              onClose();
                            }}
                            className="text-left w-full cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-white truncate">{p.title}</p>
                          </button>
                        )}
                        <p className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                          {p.kind === 'image' ? 'Imagen' : 'Video'} · {p.aspectRatio} · {formatRelativeTime(p.updatedAt)}
                        </p>
                        {(p.textCount > 0 || p.audioCount > 0) && (
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            {p.textCount > 0 ? `${p.textCount} texto${p.textCount > 1 ? 's' : ''}` : ''}
                            {p.textCount > 0 && p.audioCount > 0 ? ' · ' : ''}
                            {p.audioCount > 0 ? `${p.audioCount} audio${p.audioCount > 1 ? 's' : ''}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onOpenProject(p.id);
                            onClose();
                          }}
                          className="text-[11px] font-medium text-[#60A5FA] hover:text-blue-300 cursor-pointer"
                        >
                          {isActive ? 'Abierto' : 'Abrir'}
                        </button>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(p.id);
                              setDraftTitle(p.title);
                            }}
                            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                            title="Renombrar"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateProject(p.id)}
                            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                            title="Duplicar"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(p.id)}
                            className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
