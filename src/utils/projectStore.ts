import {
  CoverConfig,
  ExportOptions,
  ExtraAudioTrack,
  ImageExportOptions,
  LogoConfig,
  OriginalAudioConfig,
  ProjectKind,
  SavedProjectSummary,
  TextLayer,
  VideoTransform,
} from '../types/editor';
import { audioBufferToWav } from './audioUtils';

const DB_NAME = 'corterapido_projects_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const MAX_VIDEO_BLOB_BYTES = 120 * 1024 * 1024; // 120 MB cap per saved project

export interface StoredAudioTrack {
  id: string;
  name: string;
  sourceType: ExtraAudioTrack['sourceType'];
  duration: number;
  peaks: number[];
  volume: number;
  muted: boolean;
  loop: boolean;
  offsetSec: number;
  trimStartSec: number;
  trimEndSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  wavBlob: Blob;
}

export interface StoredProjectRecord {
  id: string;
  kind?: ProjectKind;
  title: string;
  updatedAt: number;
  thumbnailDataUrl: string | null;
  video: {
    id: string;
    name: string;
    sourceType: 'upload' | 'social' | 'sample';
    platform?: string;
    author?: string;
    duration: number;
    width: number;
    height: number;
    hasAudio: boolean;
    peaks: number[];
    thumbnails: string[];
    fileSizeBytes?: number;
    blob?: Blob | null;
    remoteUrl?: string;
  } | null;
  image?: {
    id: string;
    name: string;
    sourceType: 'upload' | 'frame' | 'sample';
    width: number;
    height: number;
    fileSizeBytes?: number;
    blob?: Blob | null;
  } | null;
  transform: VideoTransform;
  logo: LogoConfig;
  textLayers: TextLayer[];
  originalAudio: OriginalAudioConfig;
  audioTracks: StoredAudioTrack[];
  cover: CoverConfig;
  trimStart: number;
  trimEnd: number;
  exportOptions: ExportOptions;
  imageExportOptions?: ImageExportOptions;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error al abrir base de proyectos'));
  });
}

export function serializeAudioTrack(track: ExtraAudioTrack): StoredAudioTrack {
  const wavBlob = audioBufferToWav(track.buffer);
  return {
    id: track.id,
    name: track.name,
    sourceType: track.sourceType,
    duration: track.duration,
    peaks: track.peaks,
    volume: track.volume,
    muted: track.muted,
    loop: track.loop,
    offsetSec: track.offsetSec,
    trimStartSec: track.trimStartSec,
    trimEndSec: track.trimEndSec,
    fadeInSec: track.fadeInSec,
    fadeOutSec: track.fadeOutSec,
    wavBlob,
  };
}

export async function saveProjectRecord(record: StoredProjectRecord): Promise<boolean> {
  try {
    const db = await openDb();
    const safeVideo = record.video
      ? {
          ...record.video,
          blob:
            record.video.blob && record.video.blob.size <= MAX_VIDEO_BLOB_BYTES
              ? record.video.blob
              : null,
        }
      : null;

    const payload: StoredProjectRecord = {
      ...record,
      updatedAt: Date.now(),
      video: safeVideo,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Error al guardar proyecto'));
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function listSavedProjects(): Promise<SavedProjectSummary[]> {
  try {
    const db = await openDb();
    const all = await new Promise<StoredProjectRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result || []) as StoredProjectRecord[]);
      req.onerror = () => reject(req.error);
    });
    db.close();

    return all
      .map((rec) => {
        const kind = rec.kind || (rec.image && !rec.video ? 'image' : 'video');
        return {
          id: rec.id,
          kind,
          title: rec.title || rec.video?.name || rec.image?.name || 'Proyecto sin título',
          updatedAt: rec.updatedAt || 0,
          aspectRatio: rec.transform?.aspectRatio || '9:16',
          durationSec: kind === 'video' ? rec.video?.duration || 0 : 0,
          thumbnailDataUrl:
            rec.thumbnailDataUrl ||
            rec.cover?.dataUrl ||
            rec.video?.thumbnails?.[0] ||
            null,
          hasVideo: Boolean(rec.video),
          hasImage: Boolean(rec.image),
          textCount: Array.isArray(rec.textLayers) ? rec.textLayers.length : 0,
          audioCount: Array.isArray(rec.audioTracks) ? rec.audioTracks.length : 0,
          sourceType: kind === 'image' ? rec.image?.sourceType : rec.video?.sourceType,
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function loadProjectRecord(id: string): Promise<StoredProjectRecord | null> {
  try {
    const db = await openDb();
    const found = await new Promise<StoredProjectRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () => resolve((req.result as StoredProjectRecord) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return found;
  } catch {
    return null;
  }
}

export async function deleteProjectRecord(id: string): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function renameProjectRecord(id: string, title: string): Promise<boolean> {
  const existing = await loadProjectRecord(id);
  if (!existing) return false;
  existing.title = title.trim() || existing.title;
  return saveProjectRecord(existing);
}

export async function duplicateProjectRecord(id: string): Promise<SavedProjectSummary | null> {
  const existing = await loadProjectRecord(id);
  if (!existing) return null;
  const newId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const copy: StoredProjectRecord = {
    ...existing,
    id: newId,
    title: `${existing.title} (copia)`,
    updatedAt: Date.now(),
  };
  const ok = await saveProjectRecord(copy);
  if (!ok) return null;
  const kind = copy.kind || (copy.image && !copy.video ? 'image' : 'video');
  return {
    id: copy.id,
    kind,
    title: copy.title,
    updatedAt: copy.updatedAt,
    aspectRatio: copy.transform.aspectRatio,
    durationSec: kind === 'video' ? copy.video?.duration || 0 : 0,
    thumbnailDataUrl: copy.thumbnailDataUrl || copy.video?.thumbnails?.[0] || null,
    hasVideo: Boolean(copy.video),
    hasImage: Boolean(copy.image),
    textCount: copy.textLayers.length,
    audioCount: copy.audioTracks.length,
    sourceType: kind === 'image' ? copy.image?.sourceType : copy.video?.sourceType,
  };
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return 'Ahora mismo';
  if (diffSec < 3600) return `Hace ${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) return `Hace ${Math.floor(diffSec / 3600)} h`;
  const days = Math.floor(diffSec / 86400);
  if (days === 1) return 'Ayer';
  if (days < 7) return `Hace ${days} días`;
  return new Date(timestamp).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
