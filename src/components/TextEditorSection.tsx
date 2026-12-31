import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Italic,
  Plus,
  Trash2,
  Type,
} from 'lucide-react';
import {
  TEXT_FONTS,
  TEXT_STYLE_PRESETS,
  TextAnimationId,
  TextLayer,
} from '../types/editor';
import { formatTime } from '../utils/audioUtils';

interface TextEditorSectionProps {
  textLayers: TextLayer[];
  selectedTextId: string | null;
  duration: number;
  currentTime: number;
  onSelectText: (id: string | null) => void;
  onAddText: (presetStyle?: Partial<TextLayer>) => void;
  onUpdateText: (id: string, patch: Partial<TextLayer>) => void;
  onDuplicateText: (id: string) => void;
  onRemoveText: (id: string) => void;
}

const COLOR_SWATCHES = ['#FFFFFF', '#FACC15', '#EF4444', '#22D3EE', '#4ADE80', '#F472B6', '#000000'];

const ANIMATIONS: { id: TextAnimationId; label: string }[] = [
  { id: 'none', label: 'Ninguna' },
  { id: 'fade', label: 'Suave' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide-up', label: 'Subir' },
];

export function TextEditorSection({
  textLayers,
  selectedTextId,
  duration,
  currentTime,
  onSelectText,
  onAddText,
  onUpdateText,
  onDuplicateText,
  onRemoveText,
}: TextEditorSectionProps) {
  const active = textLayers.find((t) => t.id === selectedTextId) || textLayers[0] || null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold text-slate-200">
          Textos y títulos ({textLayers.length})
        </h2>
        <button
          type="button"
          onClick={() => onAddText()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Añadir texto
        </button>
      </div>

      {/* Quick viral style presets */}
      <div className="space-y-2">
        <span className="text-[11px] text-slate-400 block">
          {active ? 'Aplicar estilo rápido' : 'Crear con estilo rápido'}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {TEXT_STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                if (active) {
                  onUpdateText(active.id, preset.style);
                } else {
                  onAddText(preset.style);
                }
              }}
              className="flex flex-col items-center justify-center py-2 px-1 rounded-lg bg-[#0D0F14] border border-white/[0.07] hover:border-[#3B82F6]/60 transition-colors cursor-pointer overflow-hidden"
            >
              <span
                className="text-xs leading-tight truncate max-w-full px-1"
                style={{
                  fontFamily: `"${preset.style.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                  fontWeight: preset.style.fontWeight || 700,
                  fontStyle: preset.style.italic ? 'italic' : 'normal',
                  color: preset.style.color || '#FFFFFF',
                  backgroundColor: preset.style.bgEnabled ? preset.style.bgColor : 'transparent',
                  borderRadius: preset.style.bgEnabled ? '4px' : undefined,
                  padding: preset.style.bgEnabled ? '1px 5px' : undefined,
                  WebkitTextStroke:
                    preset.style.strokeEnabled && preset.style.strokeColor && !preset.style.bgEnabled
                      ? `0.6px ${preset.style.strokeColor}`
                      : undefined,
                }}
              >
                {preset.sample}
              </span>
              <span className="text-[9px] text-slate-400 mt-1 truncate max-w-full">
                {preset.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Layer list */}
      {textLayers.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-white/[0.07]">
          {textLayers.map((layer) => {
            const isSel = active?.id === layer.id;
            return (
              <div
                key={layer.id}
                onClick={() => onSelectText(layer.id)}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-[#2563EB]/15 border-[#3B82F6]/60'
                    : 'bg-[#181B23] border-white/[0.06] hover:border-white/[0.16]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Type className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                  <span className="text-xs font-medium text-white truncate">
                    {layer.text.replace(/\n/g, ' ') || 'Texto vacío'}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateText(layer.id);
                    }}
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                    title="Duplicar"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveText(layer.id);
                    }}
                    className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    title="Eliminar"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active text editor controls */}
      {active && (
        <div className="space-y-4 pt-3 border-t border-white/[0.07]">
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-slate-300 block">
              Contenido (puedes usar varias líneas)
            </label>
            <textarea
              rows={2}
              value={active.text}
              onChange={(e) => onUpdateText(active.id, { text: e.target.value })}
              placeholder="Escribe tu texto aquí…"
              className="w-full px-3 py-2 text-sm bg-[#0D0F14] border border-white/[0.12] rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6] resize-none"
            />
          </div>

          {/* Modern Font picker */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-slate-300 block">Tipo de letra</span>
            <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto studio-scroll pr-0.5">
              {TEXT_FONTS.map((font) => {
                const isSelected = active.fontFamily === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() =>
                      onUpdateText(active.id, {
                        fontFamily: font.id,
                        fontWeight: font.defaultWeight,
                      })
                    }
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                        : 'bg-[#0D0F14] border-white/[0.07] text-slate-300 hover:border-white/[0.2]'
                    }`}
                  >
                    <span
                      className="block text-sm leading-tight truncate"
                      style={{ fontFamily: `"${font.id}", sans-serif`, fontWeight: font.defaultWeight }}
                    >
                      {font.label}
                    </span>
                    <span className="block text-[9px] text-slate-500 mt-0.5">{font.category}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Align / Uppercase / Italic */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.07]">
              {(
                [
                  { id: 'left', icon: AlignLeft, label: 'Izquierda' },
                  { id: 'center', icon: AlignCenter, label: 'Centro' },
                  { id: 'right', icon: AlignRight, label: 'Derecha' },
                ] as const
              ).map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateText(active.id, { align: id })}
                  className={`py-1.5 rounded flex items-center justify-center cursor-pointer ${
                    active.align === id ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  aria-label={label}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onUpdateText(active.id, { uppercase: !active.uppercase })}
              className={`px-2.5 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                active.uppercase
                  ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                  : 'bg-[#0D0F14] border-white/[0.07] text-slate-400 hover:text-white'
              }`}
              title="Mayúsculas"
            >
              AA
            </button>
            <button
              type="button"
              onClick={() => onUpdateText(active.id, { italic: !active.italic })}
              className={`p-2 rounded-lg border cursor-pointer ${
                active.italic
                  ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                  : 'bg-[#0D0F14] border-white/[0.07] text-slate-400 hover:text-white'
              }`}
              title="Cursiva"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Size / Spacing / Rotation / Opacity */}
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Tamaño</span>
                <span className="font-mono-tabular text-slate-200">{Math.round(active.fontSize)}px</span>
              </div>
              <input
                type="range"
                min={20}
                max={160}
                step={1}
                value={active.fontSize}
                onChange={(e) => onUpdateText(active.id, { fontSize: Number(e.target.value) })}
                className="studio-slider"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Espaciado</span>
                  <span className="font-mono-tabular text-slate-200">{active.letterSpacing}px</span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={14}
                  step={0.5}
                  value={active.letterSpacing}
                  onChange={(e) => onUpdateText(active.id, { letterSpacing: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Interlineado</span>
                  <span className="font-mono-tabular text-slate-200">{active.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.9}
                  max={1.7}
                  step={0.05}
                  value={active.lineHeight}
                  onChange={(e) => onUpdateText(active.id, { lineHeight: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Opacidad</span>
                  <span className="font-mono-tabular text-slate-200">{Math.round(active.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.01}
                  value={active.opacity}
                  onChange={(e) => onUpdateText(active.id, { opacity: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Rotación</span>
                  <span className="font-mono-tabular text-slate-200">{active.rotation}°</span>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={1}
                  value={active.rotation}
                  onChange={(e) => onUpdateText(active.id, { rotation: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
            </div>
          </div>

          {/* Text Color */}
          <div className="space-y-2">
            <span className="text-[11px] font-medium text-slate-300 block">Color del texto</span>
            <div className="flex items-center gap-2 flex-wrap">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdateText(active.id, { color: hex })}
                  className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                    active.color.toLowerCase() === hex.toLowerCase()
                      ? 'border-[#3B82F6] scale-115'
                      : 'border-white/25'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Color ${hex}`}
                />
              ))}
              <input
                type="color"
                value={active.color}
                onChange={(e) => onUpdateText(active.id, { color: e.target.value })}
                className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
                aria-label="Color personalizado"
              />
            </div>
          </div>

          {/* Stroke / Outline & Shadow */}
          <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active.strokeEnabled}
                  onChange={(e) => onUpdateText(active.id, { strokeEnabled: e.target.checked })}
                  className="accent-[#2563EB]"
                />
                Borde / contorno
              </label>
              {active.strokeEnabled && (
                <input
                  type="color"
                  value={active.strokeColor}
                  onChange={(e) => onUpdateText(active.id, { strokeColor: e.target.value })}
                  className="w-7 h-5 rounded bg-transparent border border-white/15 cursor-pointer"
                />
              )}
            </div>
            {active.strokeEnabled && (
              <input
                type="range"
                min={1}
                max={16}
                step={0.5}
                value={active.strokeWidth}
                onChange={(e) => onUpdateText(active.id, { strokeWidth: Number(e.target.value) })}
                className="studio-slider"
              />
            )}

            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={active.shadowEnabled}
                onChange={(e) => onUpdateText(active.id, { shadowEnabled: e.target.checked })}
                className="accent-[#2563EB]"
              />
              Sombra suave
            </label>
          </div>

          {/* Background Pill / Box */}
          <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active.bgEnabled}
                  onChange={(e) => onUpdateText(active.id, { bgEnabled: e.target.checked })}
                  className="accent-[#2563EB]"
                />
                Fondo / caja detrás del texto
              </label>
              {active.bgEnabled && (
                <input
                  type="color"
                  value={active.bgColor}
                  onChange={(e) => onUpdateText(active.id, { bgColor: e.target.value })}
                  className="w-7 h-5 rounded bg-transparent border border-white/15 cursor-pointer"
                />
              )}
            </div>
            {active.bgEnabled && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Opacidad fondo</span>
                    <span className="font-mono-tabular text-slate-200">{Math.round(active.bgOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={active.bgOpacity}
                    onChange={(e) => onUpdateText(active.id, { bgOpacity: Number(e.target.value) })}
                    className="studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">Redondeo</span>
                    <span className="font-mono-tabular text-slate-200">{active.bgRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={1}
                    value={active.bgRadius}
                    onChange={(e) => onUpdateText(active.id, { bgRadius: Number(e.target.value) })}
                    className="studio-slider"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Animation */}
          <div className="space-y-2 pt-2 border-t border-white/[0.06]">
            <span className="text-[11px] font-medium text-slate-300 block">Animación de entrada</span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.07]">
              {ANIMATIONS.map((anim) => (
                <button
                  key={anim.id}
                  type="button"
                  onClick={() => onUpdateText(active.id, { animation: anim.id })}
                  className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                    active.animation === anim.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {anim.label}
                </button>
              ))}
            </div>
          </div>

          {/* Timing */}
          {duration > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active.fullDuration}
                  onChange={(e) =>
                    onUpdateText(active.id, {
                      fullDuration: e.target.checked,
                      startSec: e.target.checked ? 0 : Math.max(0, Number(currentTime.toFixed(1))),
                      endSec: e.target.checked ? duration : Math.min(duration, Number((currentTime + 3).toFixed(1))),
                    })
                  }
                  className="accent-[#2563EB]"
                />
                Mostrar durante todo el video
              </label>
              {!active.fullDuration && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Aparece ({formatTime(active.startSec)})</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, duration - 0.1)}
                      step={0.1}
                      value={Number(active.startSec.toFixed(1))}
                      onChange={(e) =>
                        onUpdateText(active.id, {
                          startSec: Math.max(0, Math.min(duration - 0.1, Number(e.target.value))),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Desaparece ({formatTime(active.endSec || duration)})</span>
                    <input
                      type="number"
                      min={0.1}
                      max={duration}
                      step={0.1}
                      value={Number((active.endSec || duration).toFixed(1))}
                      onChange={(e) =>
                        onUpdateText(active.id, {
                          endSec: Math.max(active.startSec + 0.1, Math.min(duration, Number(e.target.value))),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#0D0F14] border border-white/[0.1] rounded-md text-white focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
