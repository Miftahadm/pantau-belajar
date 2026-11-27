/**
 * Konfigurasi Capacitor untuk memaketkan PantauBelajar menjadi file APK Android
 * yang berjalan secara offline-first (aset web dibundel langsung di dalam APK).
 */
const config = {
  appId: "id.pantaubelajar.app",
  appName: "PantauBelajar",
  webDir: "dist",
  bundledWebRuntime: false,
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
