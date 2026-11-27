#!/usr/bin/env bash
set -euo pipefail

echo "[1/5] Membangun bundle web PantauBelajar..."
npm install
npx vite build

echo "[2/5] Menyiapkan proyek Android Capacitor..."
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
if [ ! -d "android" ]; then
  npx cap add android
fi
npx cap sync android

echo "[3/5] Menambahkan izin kamera di AndroidManifest.xml..."
MANIFEST="android/app/src/main/AndroidManifest.xml"
if ! grep -q "android.permission.CAMERA" "$MANIFEST"; then
  sed -i.bak 's|<application|<uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <application|' "$MANIFEST"
  rm -f "$MANIFEST.bak"
fi

echo "[4/5] Mengompilasi file APK Android dengan Gradle..."
(cd android && chmod +x gradlew && ./gradlew assembleDebug)

echo "[5/5] Menyalin file APK ke public/downloads/pantaubelajar.apk..."
mkdir -p public/downloads
cp android/app/build/outputs/apk/debug/app-debug.apk public/downloads/pantaubelajar.apk

echo "Selesai! File APK siap dipasang: public/downloads/pantaubelajar.apk"
