# Cómo generar e instalar `CorteRapido.apk` en Android

Todo el proyecto Android (Capacitor, iconos, tema oscuro, permisos de galería/audio, guardado nativo de videos y opción **Compartir enlace → CorteRápido** desde TikTok/Facebook/Instagram) ya está configurado automáticamente.

## Opción 1: Automático con GitHub Actions (APK nativo completo)

1. Sincroniza / sube este proyecto a tu repositorio de **GitHub** (el flujo se activa solo al subir a `main`/`master`).
2. En GitHub, abre la pestaña **Actions** → **Build Android APK**.
3. Si también quieres importar videos desde enlaces sociales dentro del APK, pulsa **Run workflow** y pega la URL HTTPS pública de tu app en `api_base_url` (o guárdala como variable de repositorio `VITE_API_BASE_URL`).
4. Cuando termine (~3 minutos), descarga el artefacto **`CorteRapido-APK`**, descomprímelo e instala **`CorteRapido.apk`** en tu teléfono Android.

## Funciones nativas incluidas en el APK

- **Guardar y compartir nativo:** los videos exportados, pistas WAV, capturas PNG y carátulas JPG abren directamente la hoja nativa de compartir/guardar de Android.
- **Compartir desde otras apps:** al pulsar **Compartir → CorteRápido** en TikTok, Facebook, Instagram o X, la app se abre con el enlace listo en el importador.
- **Tema oscuro nativo:** barras de estado, navegación y fondo de carga en `#0B0C0F` con iconos adaptativos.
- **Permisos listos:** acceso a videos, audios e imágenes para Android 13+ y versiones anteriores.

## Opción 2: Sin GitHub (PWABuilder)

1. **Publica** la app para obtener tu URL HTTPS pública.
2. Abre [pwabuilder.com](https://www.pwabuilder.com/), pega tu URL y elige **Package for stores → Android → Download**.
