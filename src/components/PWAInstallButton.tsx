import { useState } from 'react';
import { Smartphone, X, Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-blue-300 bg-[#2563EB]/15 hover:bg-[#2563EB]/25 border border-[#3B82F6]/35 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Instalar en Android, iPhone o PC"
      >
        <Smartphone className="w-3.5 h-3.5" />
        <span>Instalar app</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-[#151820] border border-white/[0.1] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-white">Instalar CorteRápido en tu teléfono</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Funciona a pantalla completa en Android como app instalada sin navegador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs leading-relaxed text-slate-300 space-y-2 list-decimal list-inside">
                <li>Abre esta app en <strong>Safari</strong>.</li>
                <li>Toca el botón <strong>Compartir</strong> (cuadro con flecha).</li>
                <li>Selecciona <strong>Agregar a inicio</strong> y confirma.</li>
              </ol>
            ) : isAndroid ? (
              <ol className="text-xs leading-relaxed text-slate-300 space-y-2 list-decimal list-inside">
                <li>Abre esta app en <strong>Google Chrome</strong>.</li>
                <li>Toca el menú <strong>⋮</strong> (arriba a la derecha).</li>
                <li>Elige <strong>Instalar app</strong> o <strong>Agregar a pantalla principal</strong>.</li>
              </ol>
            ) : (
              <ol className="text-xs leading-relaxed text-slate-300 space-y-2 list-decimal list-inside">
                <li>Abre el enlace de la app publicada en <strong>Chrome</strong> o <strong>Edge</strong>.</li>
                <li>Pulsa el icono de <strong>Instalar</strong> en la barra de direcciones (o menú <strong>⋮ → Instalar app</strong>).</li>
                <li>En Android aparecerá como app independiente con su propio icono.</li>
              </ol>
            )}

            <div className="rounded-lg bg-[#0D0F14] border border-white/[0.07] p-3.5 text-[11px] leading-relaxed text-slate-400 space-y-1.5">
              <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                <Download className="w-3.5 h-3.5 text-[#3B82F6]" />
                ¿Necesitas un archivo .APK para Android?
              </div>
              <p>
                Esta app ya cumple con los requisitos de aplicación instalable (manifest + iconos maskable + modo sin conexión). Una vez publicada tu URL HTTPS, puedes generar un <strong className="text-slate-200">.APK firmado gratis</strong> pegándola en <span className="font-mono-tabular text-slate-300">pwabuilder.com</span>.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}
