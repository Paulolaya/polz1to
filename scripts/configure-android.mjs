import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const androidDir = path.join(root, 'android');
const appMainDir = path.join(androidDir, 'app', 'src', 'main');
const resDir = path.join(appMainDir, 'res');
const valuesDir = path.join(resDir, 'values');

if (!fs.existsSync(androidDir)) {
  console.error('No se encontró la carpeta android/. Ejecuta primero: npx cap add android');
  process.exit(1);
}

// 1. Write local.properties with ANDROID_HOME if present
if (process.env.ANDROID_HOME) {
  fs.writeFileSync(
    path.join(androidDir, 'local.properties'),
    `sdk.dir=${process.env.ANDROID_HOME}\n`,
    'utf8',
  );
}

// 2. Copy CorteRápido icons ONLY to raster mipmap density directories.
// Never copy PNGs into mipmap-anydpi-v26 (it contains ic_launcher.xml / ic_launcher_round.xml
// and adding matching .png files causes AAPT2 "Duplicate resources" build failure).
const icon192 = path.join(root, 'public', 'pwa-192x192.png');
const iconMaskable = path.join(root, 'public', 'pwa-maskable-512x512.png');
const mipmapDensities = [
  'mipmap-mdpi',
  'mipmap-hdpi',
  'mipmap-xhdpi',
  'mipmap-xxhdpi',
  'mipmap-xxxhdpi',
];

for (const density of mipmapDensities) {
  const dir = path.join(resDir, density);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
  for (const stale of ['ic_launcher.webp', 'ic_launcher_round.webp', 'ic_launcher_foreground.webp']) {
    const stalePath = path.join(dir, stale);
    if (fs.existsSync(stalePath)) fs.unlinkSync(stalePath);
  }
  if (fs.existsSync(icon192)) {
    fs.copyFileSync(icon192, path.join(dir, 'ic_launcher.png'));
    fs.copyFileSync(icon192, path.join(dir, 'ic_launcher_round.png'));
  }
  if (fs.existsSync(iconMaskable)) {
    fs.copyFileSync(iconMaskable, path.join(dir, 'ic_launcher_foreground.png'));
  }
}

// 3. Configure dark studio colors, launcher background, strings, and styles
fs.mkdirSync(valuesDir, { recursive: true });

fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0B0C0F</color>
</resources>
`,
  'utf8',
);

fs.writeFileSync(
  path.join(valuesDir, 'colors.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#0B0C0F</color>
    <color name="colorPrimaryDark">#0B0C0F</color>
    <color name="colorAccent">#2563EB</color>
    <color name="splashBackground">#0B0C0F</color>
</resources>
`,
  'utf8',
);

const stringsPath = path.join(valuesDir, 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml.replace(
    /<string name="app_name">.*?<\/string>/,
    '<string name="app_name">CorteRápido</string>',
  );
  stringsXml = stringsXml.replace(
    /<string name="title_activity_main">.*?<\/string>/,
    '<string name="title_activity_main">CorteRápido</string>',
  );
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
}

const stylesPath = path.join(valuesDir, 'styles.xml');
fs.writeFileSync(
  stylesPath,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.NoActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
        <item name="android:windowBackground">@color/splashBackground</item>
        <item name="android:statusBarColor">@color/colorPrimaryDark</item>
        <item name="android:navigationBarColor">@color/colorPrimaryDark</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowBackground">@color/splashBackground</item>
        <item name="android:statusBarColor">@color/colorPrimaryDark</item>
        <item name="android:navigationBarColor">@color/colorPrimaryDark</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@color/splashBackground</item>
        <item name="android:windowBackground">@color/splashBackground</item>
    </style>
</resources>
`,
  'utf8',
);

// 4. Patch AndroidManifest.xml with media permissions, resize mode, and ACTION_SEND share intent
const manifestPath = path.join(appMainDir, 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  if (!manifest.includes('android:windowSoftInputMode=')) {
    manifest = manifest.replace(
      /android:name="\.MainActivity"/,
      'android:name=".MainActivity"\n            android:windowSoftInputMode="adjustResize"',
    );
  }

  if (!manifest.includes('android.intent.action.SEND')) {
    const shareIntent = `
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>
        </activity>`;
    manifest = manifest.replace(/<\/activity>/, shareIntent);
  }

  const requiredPermissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
    '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
  ];

  const missing = requiredPermissions.filter((perm) => {
    const nameMatch = perm.match(/android:name="([^"]+)"/);
    return nameMatch && !manifest.includes(nameMatch[1]);
  });

  if (missing.length > 0) {
    manifest = manifest.replace(
      /<\/manifest>/,
      `    ${missing.join('\n    ')}\n</manifest>`,
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// 4b. Patch app/build.gradle with monotonic versionCode / versionName for seamless Android upgrades
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
const envVersionCode = Number.parseInt(process.env.APP_VERSION_CODE || '', 10);
const versionCode = Number.isFinite(envVersionCode) && envVersionCode > 0 ? envVersionCode : 1;
const versionName = (process.env.APP_VERSION_NAME || '1.0.0').replace(/[^0-9A-Za-z._-]/g, '');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
  fs.writeFileSync(appGradlePath, gradle, 'utf8');
}

// 4c. Ensure FileProvider exposes cacheDir/updates/ so Android installer can read downloaded APKs
const xmlDir = path.join(resDir, 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const filePathsPath = path.join(xmlDir, 'file_paths.xml');
if (fs.existsSync(filePathsPath)) {
  let fpXml = fs.readFileSync(filePathsPath, 'utf8');
  if (!fpXml.includes('path="updates/"')) {
    fpXml = fpXml.replace(
      /<\/paths>/,
      '    <cache-path name="apk_updates" path="updates/" />\n</paths>',
    );
    fs.writeFileSync(filePathsPath, fpXml, 'utf8');
  }
} else {
  fs.writeFileSync(
    filePathsPath,
    `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-path name="my_images" path="." />
    <cache-path name="my_cache_images" path="." />
    <cache-path name="apk_updates" path="updates/" />
</paths>
`,
    'utf8',
  );
}

// 5. Write native CorteRapidoGalleryPlugin.java (auto-saves videos/images directly to Android Gallery / MediaStore)
const javaPkgDir = path.join(appMainDir, 'java', 'com', 'corterapido', 'editor');
fs.mkdirSync(javaPkgDir, { recursive: true });

fs.writeFileSync(
  path.join(javaPkgDir, 'CorteRapidoGalleryPlugin.java'),
  `package com.corterapido.editor;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "CorteRapidoGallery")
public class CorteRapidoGalleryPlugin extends Plugin {
    @PluginMethod
    public void saveToGallery(PluginCall call) {
        String base64 = call.getString("base64");
        String rawName = call.getString("filename", "CorteRapido_" + System.currentTimeMillis() + ".mp4");
        String mimeType = call.getString("mimeType", "video/mp4");

        if (base64 == null || base64.isEmpty()) {
            call.reject("Archivo vacío");
            return;
        }

        // Strip any path separators to prevent traversal
        String safeName = new File(rawName).getName().replaceAll("[^a-zA-Z0-9._-]", "_");
        if (safeName.isEmpty()) {
            safeName = "CorteRapido_" + System.currentTimeMillis() + ".mp4";
        }
        boolean isImage = mimeType != null && mimeType.startsWith("image/");

        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                values.put(
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    (isImage ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_MOVIES) + "/CorteRapido"
                );
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                Uri collection = isImage
                    ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                    : MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);

                Uri itemUri = resolver.insert(collection, values);
                if (itemUri == null) {
                    call.reject("No se pudo crear entrada en MediaStore");
                    return;
                }

                try (OutputStream os = resolver.openOutputStream(itemUri)) {
                    if (os == null) {
                        resolver.delete(itemUri, null, null);
                        call.reject("No se pudo abrir flujo de escritura");
                        return;
                    }
                    os.write(bytes);
                    os.flush();
                }

                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(itemUri, values, null, null);

                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("uri", itemUri.toString());
                ret.put("message", "Guardado en la galería");
                call.resolve(ret);
            } else {
                File baseDir = Environment.getExternalStoragePublicDirectory(
                    isImage ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_MOVIES
                );
                File album = new File(baseDir, "CorteRapido");
                if (!album.exists()) album.mkdirs();
                File outFile = new File(album, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }
                MediaScannerConnection.scanFile(
                    getContext(),
                    new String[]{outFile.getAbsolutePath()},
                    new String[]{mimeType},
                    null
                );

                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("uri", Uri.fromFile(outFile).toString());
                ret.put("message", "Guardado en la galería");
                call.resolve(ret);
            }
        } catch (Exception e) {
            call.reject("Error al guardar en la galería: " + e.getMessage());
        }
    }
}
`,
  'utf8',
);

// 5b. Write native CorteRapidoUpdaterPlugin.java (downloads APK with progress, verifies SHA-256, launches Android installer)
fs.writeFileSync(
  path.join(javaPkgDir, 'CorteRapidoUpdaterPlugin.java'),
  `package com.corterapido.editor;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.app.DownloadManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

@CapacitorPlugin(name = "CorteRapidoUpdater")
public class CorteRapidoUpdaterPlugin extends Plugin {
    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context ctx = getContext();
            String pkg = ctx.getPackageName();
            PackageInfo info = ctx.getPackageManager().getPackageInfo(pkg, 0);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject ret = new JSObject();
            ret.put("packageName", pkg);
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            ret.put("versionCode", code);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo leer la versión instalada: " + e.getMessage());
        }
    }

    @PluginMethod
    public void downloadApk(PluginCall call) {
        String rawUrl = call.getString("url");
        String rawName = call.getString("filename", "CorteRapido-update.apk");
        String expectedSha = call.getString("expectedSha256", "");

        if (rawUrl == null || (!rawUrl.startsWith("https://") && !rawUrl.startsWith("http://localhost"))) {
            call.reject("URL de actualización inválida");
            return;
        }

        String safeName = new File(rawName).getName().replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!safeName.toLowerCase().endsWith(".apk")) {
            safeName = safeName + ".apk";
        }
        final String finalUrl = rawUrl;
        final String finalName = safeName;
        final String finalSha = expectedSha != null ? expectedSha.trim().toLowerCase() : "";

        new Thread(() -> {
            HttpURLConnection conn = null;
            File outFile = null;
            try {
                File updatesDir = new File(getContext().getCacheDir(), "updates");
                if (!updatesDir.exists()) updatesDir.mkdirs();

                // Clean previous cached APKs so storage stays lean
                File[] oldFiles = updatesDir.listFiles();
                if (oldFiles != null) {
                    for (File f : oldFiles) {
                        if (f.isFile() && f.getName().endsWith(".apk")) {
                            f.delete();
                        }
                    }
                }

                outFile = new File(updatesDir, finalName);

                String currentUrl = finalUrl;
                int redirects = 0;
                while (true) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(60000);
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestProperty("User-Agent", "CorteRapido-Android-Updater/1.0");
                    int status = conn.getResponseCode();
                    if (status == HttpURLConnection.HTTP_MOVED_TEMP
                        || status == HttpURLConnection.HTTP_MOVED_PERM
                        || status == HttpURLConnection.HTTP_SEE_OTHER
                        || status == 307
                        || status == 308) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (loc == null || !loc.startsWith("https://") || redirects >= 5) {
                            call.reject("Redirección inválida al descargar APK");
                            return;
                        }
                        currentUrl = loc;
                        redirects++;
                        continue;
                    }
                    if (status != HttpURLConnection.HTTP_OK) {
                        call.reject("Error al descargar actualización (HTTP " + status + ")");
                        return;
                    }
                    break;
                }

                long totalBytes = conn.getContentLengthLong();
                long receivedBytes = 0;
                long lastEmit = 0;
                MessageDigest digest = MessageDigest.getInstance("SHA-256");

                try (InputStream is = conn.getInputStream();
                     FileOutputStream fos = new FileOutputStream(outFile)) {
                    byte[] buf = new byte[16384];
                    int read;
                    while ((read = is.read(buf)) != -1) {
                        fos.write(buf, 0, read);
                        digest.update(buf, 0, read);
                        receivedBytes += read;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 120 || (totalBytes > 0 && receivedBytes == totalBytes)) {
                            lastEmit = now;
                            JSObject prog = new JSObject();
                            prog.put("receivedBytes", receivedBytes);
                            prog.put("totalBytes", Math.max(0, totalBytes));
                            prog.put("progress", totalBytes > 0 ? Math.min(1.0, (double) receivedBytes / totalBytes) : 0);
                            notifyListeners("downloadProgress", prog);
                        }
                    }
                    fos.flush();
                }

                if (receivedBytes < 100000) {
                    if (outFile.exists()) outFile.delete();
                    call.reject("El archivo descargado está incompleto o no es un APK válido");
                    return;
                }

                StringBuilder hex = new StringBuilder();
                for (byte b : digest.digest()) {
                    hex.append(String.format("%02x", b));
                }
                String actualSha = hex.toString();
                boolean shaVerified = false;
                if (!finalSha.isEmpty() && finalSha.length() == 64) {
                    if (!actualSha.equals(finalSha)) {
                        if (outFile.exists()) outFile.delete();
                        call.reject("La verificación de integridad (SHA-256) falló");
                        return;
                    }
                    shaVerified = true;
                }

                boolean savedToDownloads = false;
                String downloadsUri = "";
                String downloadsFilename = finalName;
                String downloadsMessage = "APK listo para instalar desde la app.";

                try {
                    Context ctx = getContext();
                    String mimeType = "application/vnd.android.package-archive";
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        ContentResolver resolver = ctx.getContentResolver();
                        ContentValues values = new ContentValues();
                        values.put(MediaStore.MediaColumns.DISPLAY_NAME, finalName);
                        values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                        Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                        Uri itemUri = resolver.insert(collection, values);
                        if (itemUri != null) {
                            try (FileInputStream fis = new FileInputStream(outFile);
                                 OutputStream os = resolver.openOutputStream(itemUri)) {
                                if (os == null) {
                                    throw new Exception("No se pudo abrir flujo hacia Descargas");
                                }
                                byte[] copyBuf = new byte[16384];
                                int copyRead;
                                while ((copyRead = fis.read(copyBuf)) != -1) {
                                    os.write(copyBuf, 0, copyRead);
                                }
                                os.flush();
                            } catch (Exception copyEx) {
                                resolver.delete(itemUri, null, null);
                                throw copyEx;
                            }

                            values.clear();
                            values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                            resolver.update(itemUri, values, null, null);

                            try (Cursor c = resolver.query(
                                itemUri,
                                new String[]{MediaStore.MediaColumns.DISPLAY_NAME},
                                null,
                                null,
                                null
                            )) {
                                if (c != null && c.moveToFirst()) {
                                    String resolvedName = c.getString(0);
                                    if (resolvedName != null && !resolvedName.trim().isEmpty()) {
                                        downloadsFilename = resolvedName.trim();
                                    }
                                }
                            } catch (Exception ignored) {
                                // Keep finalName fallback
                            }

                            savedToDownloads = true;
                            downloadsUri = itemUri.toString();
                            downloadsMessage = "Guardado en Descargas/" + downloadsFilename;
                        }
                    } else {
                        File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                        if (!downloadsDir.exists()) downloadsDir.mkdirs();
                        File destFile = new File(downloadsDir, finalName);
                        try (FileInputStream fis = new FileInputStream(outFile);
                             FileOutputStream fos = new FileOutputStream(destFile)) {
                            byte[] copyBuf = new byte[16384];
                            int copyRead;
                            while ((copyRead = fis.read(copyBuf)) != -1) {
                                fos.write(copyBuf, 0, copyRead);
                            }
                            fos.flush();
                        }
                        MediaScannerConnection.scanFile(
                            ctx,
                            new String[]{destFile.getAbsolutePath()},
                            new String[]{mimeType},
                            null
                        );
                        savedToDownloads = true;
                        downloadsUri = Uri.fromFile(destFile).toString();
                        downloadsMessage = "Guardado en Descargas/" + destFile.getName();
                        downloadsFilename = destFile.getName();
                    }
                } catch (Exception dlEx) {
                    downloadsMessage = "Descargado en la app (no se pudo copiar a Descargas: " + dlEx.getMessage() + ")";
                }

                JSObject ret = new JSObject();
                ret.put("path", outFile.getAbsolutePath());
                ret.put("sizeBytes", receivedBytes);
                ret.put("sha256", actualSha);
                ret.put("sha256Verified", shaVerified);
                ret.put("savedToDownloads", savedToDownloads);
                ret.put("downloadsFilename", downloadsFilename);
                ret.put("downloadsUri", downloadsUri);
                ret.put("downloadsMessage", downloadsMessage);
                call.resolve(ret);
            } catch (Exception e) {
                if (outFile != null && outFile.exists()) outFile.delete();
                call.reject("No se pudo descargar el APK: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.trim().isEmpty()) {
            call.reject("Ruta de APK vacía");
            return;
        }
        try {
            Context ctx = getContext();
            File updatesDir = new File(ctx.getCacheDir(), "updates").getCanonicalFile();
            File apkFile = new File(path).getCanonicalFile();
            if (!apkFile.exists() || !apkFile.getPath().startsWith(updatesDir.getPath() + File.separator)) {
                call.reject("Archivo de actualización no encontrado o inválido");
                return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                PackageManager pm = ctx.getPackageManager();
                if (!pm.canRequestPackageInstalls()) {
                    Intent settingsIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName())
                    );
                    settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(settingsIntent);
                    JSObject ret = new JSObject();
                    ret.put("installed", false);
                    ret.put("needsPermission", true);
                    call.resolve(ret);
                    return;
                }
            }

            Uri apkUri = FileProvider.getUriForFile(
                ctx,
                ctx.getPackageName() + ".fileprovider",
                apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(installIntent);

            JSObject ret = new JSObject();
            ret.put("installed", true);
            ret.put("needsPermission", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo abrir el instalador de Android: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openDownloads(PluginCall call) {
        try {
            Intent intent = new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception first) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW);
                fallback.setDataAndType(
                    Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADownload"),
                    "vnd.android.document/directory"
                );
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                call.resolve();
            } catch (Exception second) {
                call.reject("Abre la app de Archivos > Descargas para instalar el APK manualmente.");
            }
        }
    }

    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("URL inválida");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo abrir el enlace");
        }
    }
}
`,
  'utf8',
);

// 6. Enhance MainActivity.java: register Gallery & Updater plugins + dark bars + ACTION_SEND share intent
const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  fs.writeFileSync(
    mainActivityPath,
    `package com.corterapido.editor;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Window;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private String pendingSharedText = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CorteRapidoGalleryPlugin.class);
        registerPlugin(CorteRapidoUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        if (window != null) {
            int dark = Color.parseColor("#0B0C0F");
            window.setStatusBarColor(dark);
            window.setNavigationBarColor(dark);
        }
        handleIncomingIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        flushPendingSharedText();
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (Intent.ACTION_SEND.equals(action) && type != null && type.startsWith("text/")) {
            String shared = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (shared != null && !shared.trim().isEmpty()) {
                pendingSharedText = shared.trim();
                flushPendingSharedText();
            }
        }
    }

    private void flushPendingSharedText() {
        if (pendingSharedText == null || getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        final String quoted = JSONObject.quote(pendingSharedText);
        pendingSharedText = null;
        getBridge().getWebView().post(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                String js = "window.__CORTERAPIDO_SHARED_URL__=" + quoted +
                    ";window.dispatchEvent(new CustomEvent('corterapido:shared-url',{detail:" + quoted + "}));";
                getBridge().getWebView().evaluateJavascript(js, null);
            }
        });
    }
}
`,
    'utf8',
  );
}

// 7. Ensure generous Gradle JVM memory for smooth CI builds
const gradlePropsPath = path.join(androidDir, 'gradle.properties');
if (fs.existsSync(gradlePropsPath)) {
  let props = fs.readFileSync(gradlePropsPath, 'utf8');
  if (/org\.gradle\.jvmargs=/.test(props)) {
    props = props.replace(/org\.gradle\.jvmargs=.*/, 'org.gradle.jvmargs=-Xmx2g -Dfile.encoding=UTF-8');
  } else {
    props += '\norg.gradle.jvmargs=-Xmx2g -Dfile.encoding=UTF-8\n';
  }
  fs.writeFileSync(gradlePropsPath, props, 'utf8');
}

// 8. Defensive cleanup: ensure mipmap-anydpi-v26 contains no conflicting PNG launcher icons
const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
if (fs.existsSync(anydpiDir) && fs.statSync(anydpiDir).isDirectory()) {
  for (const file of fs.readdirSync(anydpiDir)) {
    if (file.endsWith('.png') || file.endsWith('.webp')) {
      fs.unlinkSync(path.join(anydpiDir, file));
    }
  }
}

console.log(`Configuración nativa de Android (CorteRápido v${versionName} #${versionCode} + Galería + Actualizador) aplicada correctamente.`);
