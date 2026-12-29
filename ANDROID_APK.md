# Cómo generar el archivo real `CorteRapido.apk` para Android

Como este entorno web no incluye Java JDK ni Android SDK, dejé preparado el proyecto para compilar tu **`.apk` real instalable en Android** sin instalar nada en tu PC usando cualquiera de estas dos opciones:

## Opción 1: Automático con GitHub Actions (APK nativo Capacitor)

Ya incluí `capacitor.config.json` y el flujo `.github/workflows/build-apk.yml`:

1. Sube / sincroniza este proyecto con **GitHub**.
2. Entra a tu repositorio en GitHub → pestaña **Actions**.
3. Abre el flujo **Build Android APK** y pulsa **Run workflow** (si ya publicaste tu app en la nube, puedes pegar la URL HTTPS en `api_base_url` para que también funcione la extracción desde enlaces de Facebook/TikTok/Instagram dentro del APK; si lo dejas vacío, todo el editor, audio multipista, logo PNG, carátula y exportación siguen funcionando 100% sin conexión).
4. Al terminar (~3 minutos), descarga el archivo **`CorteRapido-APK`** → **`CorteRapido.apk`**.
5. Pásalo a tu teléfono Android, ábrelo y acepta **Instalar**.

## Opción 2: Con PWABuilder (sin GitHub)

1. **Publica** la app para obtener tu URL HTTPS pública.
2. Abre [pwabuilder.com](https://www.pwabuilder.com/) y pega tu URL.
3. Elige **Package for stores → Android → Download** para descargar tu archivo **`.apk` firmado** listo para instalar en Android.
