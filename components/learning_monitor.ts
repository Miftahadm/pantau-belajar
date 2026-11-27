/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";

import styles from "./learning_monitor_styles";
import "./toast_message";
import type { ToastMessage } from "./toast_message";

import {
  DEFAULT_INTERVAL_OPTION,
  IMAGE_MIME_TYPE,
  IMAGE_QUALITY,
  INTERVAL_OPTIONS,
  MAX_CAPTURE_DIM,
  PREFERRED_STREAM_PARAMS,
  SUBJECT_SUGGESTIONS,
} from "../utils/constants";
import { downloadLearningReportPdf } from "../utils/pdf_report";
import { OfflineLearningAnalyzer } from "../utils/offline_analyzer";
import type {
  ActiveTab,
  AnalysisEnginePreference,
  AnalysisEngineUsed,
  AnalysisRecord,
  FacingMode,
  HistoryFilter,
  IntervalOption,
  LearningAnalysisResult,
  MediaSourceType,
  MonitoringMode,
  PerformanceLevel,
} from "../utils/types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const STORAGE_KEY = "pantaubelajar_session_v1";

@customElement("learning-monitor")
export class LearningMonitor extends LitElement {
  static override styles = styles;

  @state() private activeTab: ActiveTab = "monitor";
  @state() private mediaSource: MediaSourceType = "none";
  @state() private monitoringMode: MonitoringMode = "individual";
  @state() private enginePreference: AnalysisEnginePreference = "auto";
  @state() private intervalOption: IntervalOption = DEFAULT_INTERVAL_OPTION;

  @state() private studentLabel = "";
  @state() private subject = "";

  @state() private isMonitoring = false;
  @state() private isAnalyzing = false;
  @state() private countdownSeconds = 0;

  @state() private isVideoFlipped = true;
  @state() private currentFacingMode: FacingMode = "user";
  @state() private hasMultipleCameras = false;
  @state() private supportsScreenShare = false;
  @state() private cameraWarning = "";

  @state() private uploadedImageUrl: string | null = null;
  @state() private uploadedVideoUrl: string | null = null;

  @state() private soundAlertEnabled = false;
  @state() private records: AnalysisRecord[] = [];
  @state() private historyFilter: HistoryFilter = "all";
  @state() private selectedRecordId: string | null = null;

  @state() private isOnline =
    typeof navigator !== "undefined" ? navigator.onLine : true;
  @state() private isOfflineCacheReady = false;
  @state() private isInstalled = false;
  @state() private isIOS = false;
  @state() private installBannerDismissed = false;
  @state() private deferredInstallPrompt: BeforeInstallPromptEvent | null =
    null;
  @state() private apkDownloadAvailable = false;

  @query("#live-video") private videoElement!: HTMLVideoElement;
  @query("#uploaded-image") private imageElement!: HTMLImageElement;
  @query("#file-input") private fileInputElement!: HTMLInputElement;
  @query("toast-message") private toastElement!: ToastMessage;

  private captureCanvas: HTMLCanvasElement = document.createElement("canvas");
  private offlineAnalyzer = new OfflineLearningAnalyzer();
  private nextCaptureAt = 0;
  private countdownTimerId: number | null = null;
  private consecutiveLowFocusCount = 0;
  private audioCtx: AudioContext | null = null;
  private activeAbortController: AbortController | null = null;

  private handleOnline = () => {
    this.isOnline = true;
    this.toastElement?.show(
      "Koneksi internet kembali aktif. Analisis AI cloud siap digunakan.",
      "info",
      3500,
    );
  };

  private handleOffline = () => {
    this.isOnline = false;
    this.toastElement?.show(
      "Mode offline aktif. Deteksi kamera otomatis beralih ke analisis lokal di perangkat.",
      "warning",
      5000,
    );
  };

  private handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    this.deferredInstallPrompt = e as BeforeInstallPromptEvent;
  };

  private handleAppInstalled = () => {
    this.isInstalled = true;
    this.deferredInstallPrompt = null;
    this.toastElement?.show(
      "PantauBelajar berhasil dipasang ke perangkat Anda.",
      "info",
      4000,
    );
  };

  private handleOfflineReady = () => {
    this.isOfflineCacheReady = true;
  };

  override connectedCallback() {
    super.connectedCallback();
    this.supportsScreenShare = Boolean(
      navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia,
    );
    this.isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
    this.isInstalled =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    this.isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent || "");

    window.addEventListener("online", this.handleOnline);
    window.addEventListener("offline", this.handleOffline);
    window.addEventListener(
      "beforeinstallprompt",
      this.handleBeforeInstallPrompt,
    );
    window.addEventListener("appinstalled", this.handleAppInstalled);
    window.addEventListener("pwa-offline-ready", this.handleOfflineReady);

    this.restoreSessionFromStorage();
    void this.updateCameraCapabilities();
    void this.checkApkAvailability();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("online", this.handleOnline);
    window.removeEventListener("offline", this.handleOffline);
    window.removeEventListener(
      "beforeinstallprompt",
      this.handleBeforeInstallPrompt,
    );
    window.removeEventListener("appinstalled", this.handleAppInstalled);
    window.removeEventListener("pwa-offline-ready", this.handleOfflineReady);
    this.stopMonitoring();
    this.stopCurrentMedia();
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
  }

  private async checkApkAvailability() {
    try {
      const resp = await fetch("/downloads/pantaubelajar.apk", {
        method: "HEAD",
      });
      const ct = resp.headers.get("content-type") || "";
      this.apkDownloadAvailable =
        resp.ok && !ct.toLowerCase().includes("text/html");
    } catch {
      this.apkDownloadAvailable = false;
    }
  }

  private sanitizeRecord(raw: any): AnalysisRecord | null {
    if (!raw || typeof raw !== "object") return null;
    const rawMetrics = raw.metrics;
    if (!rawMetrics || typeof rawMetrics !== "object") return null;

    const toScore = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
    };

    const validLevels: PerformanceLevel[] = [
      "Sangat Fokus",
      "Fokus",
      "Cukup",
      "Terdistraksi",
      "Kelelahan",
      "Tidak Terdeteksi",
    ];
    const level: PerformanceLevel = validLevels.includes(raw.performanceLevel)
      ? raw.performanceLevel
      : raw.studentDetected
        ? "Cukup"
        : "Tidak Terdeteksi";

    const ts = Number(raw.timestamp) || Date.now();
    return {
      id:
        typeof raw.id === "string" && raw.id
          ? raw.id
          : `rec_${ts}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: ts,
      timeLabel:
        typeof raw.timeLabel === "string" && raw.timeLabel
          ? raw.timeLabel
          : new Date(ts).toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }),
      thumbnailDataUrl:
        typeof raw.thumbnailDataUrl === "string" ? raw.thumbnailDataUrl : "",
      mode: raw.mode === "classroom" ? "classroom" : "individual",
      studentLabel:
        typeof raw.studentLabel === "string" ? raw.studentLabel : "",
      subject: typeof raw.subject === "string" ? raw.subject : "",
      engineUsed: raw.engineUsed === "offline" ? "offline" : "cloud",
      studentDetected: Boolean(raw.studentDetected),
      detectedCount: Math.max(0, Math.round(Number(raw.detectedCount) || 0)),
      overallScore: toScore(raw.overallScore),
      performanceLevel: level,
      metrics: {
        attentionScore: toScore(rawMetrics.attentionScore),
        postureScore: toScore(rawMetrics.postureScore),
        engagementScore: toScore(rawMetrics.engagementScore),
        alertnessScore: toScore(rawMetrics.alertnessScore),
      },
      detectedActivity:
        typeof raw.detectedActivity === "string" && raw.detectedActivity
          ? raw.detectedActivity
          : "Sedang belajar",
      emotionalState:
        typeof raw.emotionalState === "string" && raw.emotionalState
          ? raw.emotionalState
          : "Netral",
      positiveSignals: Array.isArray(raw.positiveSignals)
        ? raw.positiveSignals.filter((s: unknown) => typeof s === "string")
        : [],
      distractionSignals: Array.isArray(raw.distractionSignals)
        ? raw.distractionSignals.filter((s: unknown) => typeof s === "string")
        : [],
      recommendation:
        typeof raw.recommendation === "string" && raw.recommendation
          ? raw.recommendation
          : "Pertahankan posisi duduk dan fokus selama belajar.",
    };
  }

  private restoreSessionFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.studentLabel === "string")
        this.studentLabel = parsed.studentLabel;
      if (typeof parsed.subject === "string") this.subject = parsed.subject;
      if (
        parsed.monitoringMode === "individual" ||
        parsed.monitoringMode === "classroom"
      ) {
        this.monitoringMode = parsed.monitoringMode;
      }
      if (Array.isArray(parsed.records)) {
        const cleaned = parsed.records
          .map((item: unknown) => this.sanitizeRecord(item))
          .filter((item: AnalysisRecord | null): item is AnalysisRecord =>
            Boolean(item),
          )
          .slice(-40);
        this.records = cleaned;
        if (cleaned.length !== parsed.records.length) {
          this.persistSessionToStorage();
        }
      }
    } catch {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
  }

  private persistSessionToStorage() {
    try {
      const payload = {
        studentLabel: this.studentLabel,
        subject: this.subject,
        monitoringMode: this.monitoringMode,
        records: this.records.slice(-30),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Fallback: save without thumbnails if storage quota is tight
      try {
        const lightweight = {
          studentLabel: this.studentLabel,
          subject: this.subject,
          monitoringMode: this.monitoringMode,
          records: this.records.slice(-30).map((r) => ({
            ...r,
            thumbnailDataUrl: "",
          })),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweight));
      } catch {}
    }
  }

  private async triggerPwaInstall() {
    if (!this.deferredInstallPrompt) return;
    await this.deferredInstallPrompt.prompt();
    const { outcome } = await this.deferredInstallPrompt.userChoice;
    if (outcome === "accepted") {
      this.isInstalled = true;
      this.deferredInstallPrompt = null;
    }
  }

  private async copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.toastElement?.show(`${label} disalin ke clipboard.`, "info", 3000);
    } catch {
      this.toastElement?.show(
        "Tidak dapat menyalin otomatis. Salin teks secara manual.",
        "warning",
      );
    }
  }

  private get latestRecord(): AnalysisRecord | null {
    return this.records.length > 0 ? this.records[this.records.length - 1] : null;
  }

  private async updateCameraCapabilities() {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter((d) => d.kind === "videoinput");
      this.hasMultipleCameras = videoDevices.length > 1;
    } catch {
      this.hasMultipleCameras = false;
    }
  }

  private stopCurrentMedia() {
    if (this.videoElement?.srcObject) {
      const stream = this.videoElement.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      this.videoElement.srcObject = null;
    }
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.removeAttribute("src");
    }
    if (this.uploadedImageUrl) {
      URL.revokeObjectURL(this.uploadedImageUrl);
      this.uploadedImageUrl = null;
    }
    if (this.uploadedVideoUrl) {
      URL.revokeObjectURL(this.uploadedVideoUrl);
      this.uploadedVideoUrl = null;
    }
    this.mediaSource = "none";
  }

  private async startCamera() {
    this.cameraWarning = "";
    if (!navigator.mediaDevices?.getUserMedia) {
      const msg =
        "Browser ini tidak mendukung akses kamera. Gunakan Berbagi Layar atau Unggah Foto/Video.";
      this.cameraWarning = msg;
      this.toastElement?.show(msg, "warning");
      return;
    }

    this.stopMonitoring();
    this.stopCurrentMedia();

    const facingModesToTry: FacingMode[] = [
      this.currentFacingMode,
      this.currentFacingMode === "user" ? "environment" : "user",
    ];

    let stream: MediaStream | null = null;
    let lastError: any = null;

    for (const facingMode of facingModesToTry) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            ...PREFERRED_STREAM_PARAMS,
            facingMode: { ideal: facingMode },
          },
          audio: false,
        });
        this.currentFacingMode = facingMode;
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!stream) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      } catch (err) {
        lastError = err;
      }
    }

    if (!stream) {
      const errName = lastError?.name || "";
      let message =
        "Kamera tidak ditemukan pada perangkat ini. Anda tetap dapat menggunakan Berbagi Layar atau Unggah Foto/Video.";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        message =
          "Izin akses kamera ditolak. Aktifkan izin kamera pada browser atau gunakan Unggah Foto/Video.";
      } else if (errName === "NotReadableError") {
        message =
          "Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.";
      }
      this.cameraWarning = message;
      this.toastElement?.show(message, "warning");
      return;
    }

    const track = stream.getVideoTracks()[0];
    const settings = track?.getSettings?.() || {};
    this.isVideoFlipped = settings.facingMode !== "environment";

    this.attachStream(stream, "camera");
  }

  private async switchCamera() {
    this.currentFacingMode =
      this.currentFacingMode === "user" ? "environment" : "user";
    await this.startCamera();
  }

  private async startScreenShare() {
    this.cameraWarning = "";
    if (!navigator.mediaDevices?.getDisplayMedia) {
      this.toastElement?.show(
        "Browser ini tidak mendukung fitur berbagi layar.",
        "warning",
      );
      return;
    }

    try {
      this.stopMonitoring();
      this.stopCurrentMedia();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      this.isVideoFlipped = false;
      this.attachStream(stream, "screen");
    } catch (err: any) {
      if (err?.name !== "AbortError" && err?.name !== "NotAllowedError") {
        this.toastElement?.show(
          "Gagal memulai berbagi layar. Silakan coba kembali.",
          "error",
        );
      }
    }
  }

  private attachStream(stream: MediaStream, source: "camera" | "screen") {
    this.mediaSource = source;
    this.updateComplete.then(() => {
      if (!this.videoElement) return;
      this.videoElement.srcObject = stream;
      this.videoElement.muted = true;
      this.videoElement.onloadedmetadata = async () => {
        try {
          await this.videoElement.play();
        } catch {}
        void this.updateCameraCapabilities();
      };
    });

    stream.getTracks().forEach((track) => {
      track.addEventListener("ended", () => {
        this.stopMonitoring();
        this.stopCurrentMedia();
      });
    });
  }

  private triggerFileUpload() {
    this.fileInputElement?.click();
  }

  private handleFileSelected(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";

    this.cameraWarning = "";
    this.stopMonitoring();
    this.stopCurrentMedia();

    const objectUrl = URL.createObjectURL(file);

    if (file.type.startsWith("image/")) {
      this.uploadedImageUrl = objectUrl;
      this.mediaSource = "image";
      this.isVideoFlipped = false;
      this.updateComplete.then(() => {
        if (this.imageElement) {
          this.imageElement.onload = () => {
            void this.captureAndAnalyze();
          };
        }
      });
    } else if (file.type.startsWith("video/")) {
      this.uploadedVideoUrl = objectUrl;
      this.mediaSource = "video";
      this.isVideoFlipped = false;
      this.updateComplete.then(() => {
        if (this.videoElement) {
          this.videoElement.src = objectUrl;
          this.videoElement.loop = true;
          this.videoElement.muted = true;
          this.videoElement.onloadeddata = async () => {
            try {
              await this.videoElement.play();
            } catch {}
          };
        }
      });
    } else {
      URL.revokeObjectURL(objectUrl);
      this.toastElement?.show(
        "Format file tidak didukung. Pilih gambar (JPG/PNG) atau video (MP4/WebM).",
        "warning",
      );
    }
  }

  private disconnectMedia() {
    this.stopMonitoring();
    this.stopCurrentMedia();
  }

  private toggleMonitoring() {
    if (this.mediaSource === "none") {
      void this.startCamera();
      return;
    }

    if (this.mediaSource === "image") {
      void this.captureAndAnalyze();
      return;
    }

    if (this.isMonitoring) {
      this.stopMonitoring();
    } else {
      this.startMonitoring();
    }
  }

  private startMonitoring() {
    if (this.mediaSource === "none") return;
    this.isMonitoring = true;
    void this.captureAndAnalyze();
  }

  private stopMonitoring() {
    this.isMonitoring = false;
    this.clearCountdownTimer();
    this.countdownSeconds = 0;
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
  }

  private clearCountdownTimer() {
    if (this.countdownTimerId !== null) {
      window.clearInterval(this.countdownTimerId);
      this.countdownTimerId = null;
    }
  }

  private scheduleNextCapture() {
    this.clearCountdownTimer();
    if (
      !this.isMonitoring ||
      this.intervalOption.seconds <= 0 ||
      this.mediaSource === "image" ||
      this.mediaSource === "none"
    ) {
      this.countdownSeconds = 0;
      return;
    }

    this.nextCaptureAt = Date.now() + this.intervalOption.seconds * 1000;
    this.countdownSeconds = this.intervalOption.seconds;

    this.countdownTimerId = window.setInterval(() => {
      if (!this.isMonitoring) {
        this.clearCountdownTimer();
        return;
      }
      const remainingMs = this.nextCaptureAt - Date.now();
      if (remainingMs <= 0) {
        this.clearCountdownTimer();
        this.countdownSeconds = 0;
        void this.captureAndAnalyze();
      } else {
        this.countdownSeconds = Math.ceil(remainingMs / 1000);
      }
    }, 250);
  }

  private captureFrameDataUrl(): string | null {
    const ctx = this.captureCanvas.getContext("2d");
    if (!ctx) return null;

    if (this.mediaSource === "image" && this.imageElement) {
      const natW = this.imageElement.naturalWidth;
      const natH = this.imageElement.naturalHeight;
      if (!natW || !natH) return null;
      const { width, height } = this.fitDimensions(natW, natH);
      this.captureCanvas.width = width;
      this.captureCanvas.height = height;
      ctx.drawImage(this.imageElement, 0, 0, width, height);
      return this.captureCanvas.toDataURL(IMAGE_MIME_TYPE, IMAGE_QUALITY);
    }

    if (
      (this.mediaSource === "camera" ||
        this.mediaSource === "screen" ||
        this.mediaSource === "video") &&
      this.videoElement
    ) {
      const vidW = this.videoElement.videoWidth;
      const vidH = this.videoElement.videoHeight;
      if (!vidW || !vidH) return null;
      const { width, height } = this.fitDimensions(vidW, vidH);
      this.captureCanvas.width = width;
      this.captureCanvas.height = height;
      ctx.drawImage(this.videoElement, 0, 0, width, height);
      return this.captureCanvas.toDataURL(IMAGE_MIME_TYPE, IMAGE_QUALITY);
    }

    return null;
  }

  private fitDimensions(w: number, h: number) {
    let width = w;
    let height = h;
    if (width > MAX_CAPTURE_DIM || height > MAX_CAPTURE_DIM) {
      const ratio = width / height;
      if (width > height) {
        width = MAX_CAPTURE_DIM;
        height = Math.round(MAX_CAPTURE_DIM / ratio);
      } else {
        height = MAX_CAPTURE_DIM;
        width = Math.round(MAX_CAPTURE_DIM * ratio);
      }
    }
    return { width: Math.max(1, width), height: Math.max(1, height) };
  }

  private async captureAndAnalyze() {
    if (this.isAnalyzing || this.mediaSource === "none") return;

    const dataUrl = this.captureFrameDataUrl();
    if (!dataUrl) {
      this.toastElement?.show(
        "Frame video belum siap. Tunggu sesaat lalu coba analisis kembali.",
        "warning",
      );
      if (this.isMonitoring) this.scheduleNextCapture();
      return;
    }

    const base64 = dataUrl.split(",")[1];
    if (!base64) return;

    this.isAnalyzing = true;
    this.clearCountdownTimer();
    const controller = new AbortController();
    this.activeAbortController = controller;

    try {
      let result: LearningAnalysisResult;
      let engineUsed: AnalysisEngineUsed = "cloud";
      const shouldUseOffline =
        this.enginePreference === "offline" || !this.isOnline;

      if (shouldUseOffline) {
        result = await this.offlineAnalyzer.analyzeCanvas(
          this.captureCanvas,
          this.monitoringMode,
        );
        engineUsed = "offline";
      } else {
        try {
          const response = await fetch("/api/analyze-learning", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              imageBase64: base64,
              mimeType: IMAGE_MIME_TYPE,
              mode: this.monitoringMode,
              studentLabel: this.studentLabel.trim(),
              subject: this.subject.trim(),
            }),
          });

          const contentType = response.headers.get("content-type") || "";
          const payload = contentType.includes("application/json")
            ? await response.json().catch(() => null)
            : null;
          if (!response.ok) {
            throw new Error(
              payload?.error || `Analisis gagal (HTTP ${response.status}).`,
            );
          }
          if (
            !payload ||
            typeof payload !== "object" ||
            !payload.metrics ||
            typeof payload.metrics !== "object"
          ) {
            throw new TypeError("Invalid JSON analysis payload");
          }
          result = payload as LearningAnalysisResult;
          engineUsed = "cloud";
        } catch (netErr: any) {
          if (netErr?.name === "AbortError") throw netErr;
          // Automatic fallback to on-device offline analyzer when network/endpoint is unreachable
          if (
            !navigator.onLine ||
            netErr instanceof TypeError ||
            String(netErr?.message || "")
              .toLowerCase()
              .includes("failed to fetch")
          ) {
            result = await this.offlineAnalyzer.analyzeCanvas(
              this.captureCanvas,
              this.monitoringMode,
            );
            engineUsed = "offline";
          } else {
            throw netErr;
          }
        }
      }

      const now = Date.now();
      const timeLabel = new Date(now).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      const record = this.sanitizeRecord({
        ...result,
        id: `rec_${now}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: now,
        timeLabel,
        thumbnailDataUrl: dataUrl,
        mode: this.monitoringMode,
        studentLabel: this.studentLabel.trim(),
        subject: this.subject.trim(),
        engineUsed,
      });

      if (!record) {
        throw new Error("Format hasil analisis tidak valid.");
      }

      this.records = [...this.records, record].slice(-120);
      this.persistSessionToStorage();

      if (result.studentDetected && result.overallScore < 50) {
        this.consecutiveLowFocusCount += 1;
        if (this.soundAlertEnabled && this.consecutiveLowFocusCount >= 2) {
          this.playGentleChime();
          this.consecutiveLowFocusCount = 0;
        }
      } else {
        this.consecutiveLowFocusCount = 0;
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        this.toastElement?.show(
          err?.message || "Gagal menganalisis performa belajar dari kamera.",
          "error",
        );
      }
    } finally {
      if (this.activeAbortController === controller) {
        this.activeAbortController = null;
      }
      this.isAnalyzing = false;
      if (this.isMonitoring) {
        this.scheduleNextCapture();
      }
    }
  }

  private playGentleChime() {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioContext();
      }
      if (this.audioCtx.state === "suspended") {
        void this.audioCtx.resume();
      }
      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    } catch {}
  }

  private setIntervalOption(option: IntervalOption) {
    this.intervalOption = option;
    if (this.isMonitoring && !this.isAnalyzing) {
      this.scheduleNextCapture();
    }
  }

  private resetSession() {
    this.records = [];
    this.selectedRecordId = null;
    this.consecutiveLowFocusCount = 0;
    this.offlineAnalyzer.reset();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    this.toastElement?.show("Riwayat sesi telah dikosongkan.", "info", 3500);
  }

  private exportCsv() {
    if (this.records.length === 0) return;

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? "");
      if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      "Waktu",
      "Siswa/Kelas",
      "Mata Pelajaran",
      "Mode",
      "Terdeteksi",
      "Jumlah Siswa",
      "Skor Total",
      "Kategori",
      "Perhatian",
      "Postur",
      "Keterlibatan",
      "Kesiagaan",
      "Aktivitas",
      "Ekspresi",
      "Indikator Positif",
      "Indikator Distraksi",
      "Rekomendasi",
    ];

    const rows = this.records.map((r) => [
      r.timeLabel,
      r.studentLabel || "-",
      r.subject || "-",
      r.mode === "classroom" ? "Kelas" : "Individu",
      r.studentDetected ? "Ya" : "Tidak",
      r.detectedCount,
      r.overallScore,
      r.performanceLevel,
      r.metrics?.attentionScore ?? 0,
      r.metrics?.postureScore ?? 0,
      r.metrics?.engagementScore ?? 0,
      r.metrics?.alertnessScore ?? 0,
      r.detectedActivity,
      r.emotionalState,
      (r.positiveSignals || []).join("; "),
      (r.distractionSignals || []).join("; "),
      r.recommendation,
    ]);

    const csv =
      "\uFEFF" +
      [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    a.href = url;
    a.download = `laporan-performa-belajar-${stamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.toastElement?.show("Laporan CSV berhasil diunduh.", "info", 3500);
  }

  private exportPdf() {
    if (this.records.length === 0) return;
    try {
      const stats = this.computeReportStats();
      downloadLearningReportPdf({
        records: this.records,
        stats,
        studentLabel: this.studentLabel,
        subject: this.subject,
        monitoringMode: this.monitoringMode,
      });
      this.toastElement?.show("Laporan PDF berhasil diunduh.", "info", 3500);
    } catch (err: any) {
      this.toastElement?.show(
        err?.message || "Gagal membuat file PDF. Silakan coba lagi.",
        "error",
      );
    }
  }

  private getToneClass(level: PerformanceLevel): string {
    switch (level) {
      case "Sangat Fokus":
      case "Fokus":
        return "tone-optimal";
      case "Cukup":
        return "tone-moderate";
      case "Terdistraksi":
      case "Kelelahan":
        return "tone-alert";
      default:
        return "tone-neutral";
    }
  }

  private getBarClass(score: number, detected: boolean): string {
    if (!detected) return "neutral";
    if (score >= 70) return "optimal";
    if (score >= 50) return "moderate";
    return "alert";
  }

  private getFilteredRecords(): AnalysisRecord[] {
    const reversed = [...this.records].reverse();
    switch (this.historyFilter) {
      case "high":
        return reversed.filter((r) => r.studentDetected && r.overallScore >= 70);
      case "medium":
        return reversed.filter(
          (r) =>
            r.studentDetected && r.overallScore >= 50 && r.overallScore < 70,
        );
      case "low":
        return reversed.filter((r) => !r.studentDetected || r.overallScore < 50);
      default:
        return reversed;
    }
  }

  private computeReportStats() {
    const valid = this.records.filter((r) => r.studentDetected);
    const avg = (picker: (r: AnalysisRecord) => number) =>
      valid.length === 0
        ? 0
        : Math.round(valid.reduce((acc, r) => acc + picker(r), 0) / valid.length);

    const avgOverall = avg((r) => r.overallScore ?? 0);
    const avgAttention = avg((r) => r.metrics?.attentionScore ?? 0);
    const avgPosture = avg((r) => r.metrics?.postureScore ?? 0);
    const avgEngagement = avg((r) => r.metrics?.engagementScore ?? 0);
    const avgAlertness = avg((r) => r.metrics?.alertnessScore ?? 0);

    const optimalCount = valid.filter((r) => r.overallScore >= 70).length;
    const moderateCount = valid.filter(
      (r) => r.overallScore >= 50 && r.overallScore < 70,
    ).length;
    const lowCount = valid.filter((r) => r.overallScore < 50).length;
    const undetectedCount = this.records.length - valid.length;

    const focusRate =
      valid.length === 0 ? 0 : Math.round((optimalCount / valid.length) * 100);

    const tallyStrings = (items: string[]) => {
      const map = new Map<string, number>();
      for (const raw of items) {
        const key = raw.trim();
        if (!key) continue;
        map.set(key, (map.get(key) || 0) + 1);
      }
      return [...map.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
    };

    const topStrengths = tallyStrings(
      valid.flatMap((r) => r.positiveSignals || []),
    );
    const topDistractions = tallyStrings(
      valid.flatMap((r) => r.distractionSignals || []),
    );

    return {
      totalSamples: this.records.length,
      validSamples: valid.length,
      avgOverall,
      avgAttention,
      avgPosture,
      avgEngagement,
      avgAlertness,
      focusRate,
      optimalCount,
      moderateCount,
      lowCount,
      undetectedCount,
      topStrengths,
      topDistractions,
    };
  }

  override render() {
    const primaryCtaLabel =
      this.mediaSource === "none"
        ? "Aktifkan Kamera"
        : this.mediaSource === "image"
          ? this.isAnalyzing
            ? "Menganalisis..."
            : "Analisis Foto"
          : this.isMonitoring
            ? "Hentikan Deteksi"
            : "Mulai Deteksi";

    const primaryCtaClass =
      this.isMonitoring && this.mediaSource !== "image"
        ? "btn btn-danger"
        : "btn btn-primary";

    return html`
      <header class="topbar">
        <div class="topbar-inner">
          <h1 class="brand">PantauBelajar</h1>

          <nav class="nav-links" aria-label="Navigasi utama">
            <button
              type="button"
              class=${classMap({
                "nav-link": true,
                active: this.activeTab === "monitor",
              })}
              @click=${() => (this.activeTab = "monitor")}
            >
              Pemantauan
            </button>
            <button
              type="button"
              class=${classMap({
                "nav-link": true,
                active: this.activeTab === "history",
              })}
              @click=${() => (this.activeTab = "history")}
            >
              Riwayat Sesi
              ${this.records.length > 0
                ? html`<span class="nav-count">${this.records.length}</span>`
                : nothing}
            </button>
            <button
              type="button"
              class=${classMap({
                "nav-link": true,
                active: this.activeTab === "report",
              })}
              @click=${() => (this.activeTab = "report")}
            >
              Laporan
            </button>
            <button
              type="button"
              class=${classMap({
                "nav-link": true,
                active: this.activeTab === "app",
              })}
              @click=${() => (this.activeTab = "app")}
            >
              Aplikasi
            </button>
          </nav>

          <div class="topbar-action">
            <button
              type="button"
              class=${primaryCtaClass}
              ?disabled=${this.mediaSource === "image" && this.isAnalyzing}
              @click=${() => {
                if (this.activeTab !== "monitor") {
                  this.activeTab = "monitor";
                }
                this.toggleMonitoring();
              }}
            >
              <span class="material-icons-round">
                ${this.mediaSource === "none"
                  ? "videocam"
                  : this.isMonitoring
                    ? "stop"
                    : "play_arrow"}
              </span>
              ${primaryCtaLabel}
            </button>
          </div>
        </div>
      </header>

      <input
        id="file-input"
        class="hidden-input"
        type="file"
        accept="image/*,video/*"
        @change=${this.handleFileSelected}
      />

      <main class="page-shell">
        ${!this.isInstalled &&
        this.deferredInstallPrompt &&
        !this.installBannerDismissed &&
        this.activeTab !== "app"
          ? html`
              <div class="install-strip" role="region" aria-label="Pasang aplikasi">
                <div class="install-strip-text">
                  <span class="install-strip-title"
                    >Pasang PantauBelajar di HP Android atau Desktop</span
                  >
                  <span class="install-strip-sub"
                    >Buka langsung dari layar utama dan jalankan deteksi kamera
                    meskipun tanpa koneksi internet.</span
                  >
                </div>
                <div class="install-strip-actions">
                  <button
                    type="button"
                    class="btn btn-subtle"
                    @click=${() => (this.installBannerDismissed = true)}
                  >
                    Nanti
                  </button>
                  <button
                    type="button"
                    class="btn btn-primary"
                    @click=${this.triggerPwaInstall}
                  >
                    <span class="material-icons-outlined">install_mobile</span>
                    Install Aplikasi
                  </button>
                </div>
              </div>
            `
          : nothing}

        ${this.activeTab === "monitor"
          ? this.renderMonitorTab()
          : this.activeTab === "history"
            ? this.renderHistoryTab()
            : this.activeTab === "report"
              ? this.renderReportTab()
              : this.renderAppTab()}
      </main>

      ${!this.isOnline
        ? html`
            <div class="offline-banner" role="status" aria-live="polite">
              <span class="offline-dot"></span>
              <span>Mode Offline — Analisis kamera berjalan lokal di perangkat</span>
            </div>
          `
        : nothing}

      <toast-message></toast-message>
    `;
  }

  private renderMonitorTab() {
    const latest = this.latestRecord;

    return html`
      <div class="monitor-grid">
        <div class="left-column">
          <section class="panel" aria-label="Tampilan Kamera dan Pengaturan">
            <div class="stage-wrap">
              <video
                id="live-video"
                playsinline
                muted
                class=${classMap({
                  "stage-video": true,
                  contain:
                    this.mediaSource === "screen" ||
                    this.mediaSource === "video",
                  hidden:
                    this.mediaSource !== "camera" &&
                    this.mediaSource !== "screen" &&
                    this.mediaSource !== "video",
                })}
                style=${styleMap({
                  transform: this.isVideoFlipped ? "scaleX(-1)" : "none",
                })}
              ></video>

              <img
                id="uploaded-image"
                class=${classMap({
                  "stage-image": true,
                  hidden: this.mediaSource !== "image",
                })}
                src=${this.uploadedImageUrl || ""}
                alt="Foto siswa yang diunggah untuk deteksi performa belajar"
                referrerPolicy="no-referrer"
              />

              ${this.mediaSource === "none"
                ? this.renderStageEmpty()
                : this.renderStageOverlays(latest)}
            </div>

            <div class="panel-section">
              <div class="controls-bar">
                <div class="control-field">
                  <label class="field-label" for="student-input"
                    >Nama Siswa / Kelas (Opsional)</label
                  >
                  <input
                    id="student-input"
                    class="text-input"
                    type="text"
                    placeholder="Contoh: Kelas XI IPA 2 atau Raka Pratama"
                    .value=${this.studentLabel}
                    @input=${(e: Event) =>
                      (this.studentLabel = (
                        e.target as HTMLInputElement
                      ).value)}
                  />
                </div>

                <div class="control-field">
                  <label class="field-label" for="subject-input"
                    >Mata Pelajaran / Topik (Opsional)</label
                  >
                  <input
                    id="subject-input"
                    class="text-input"
                    type="text"
                    list="subject-suggestions"
                    placeholder="Contoh: Matematika, Bahasa Inggris"
                    .value=${this.subject}
                    @input=${(e: Event) =>
                      (this.subject = (e.target as HTMLInputElement).value)}
                  />
                  <datalist id="subject-suggestions">
                    ${SUBJECT_SUGGESTIONS.map(
                      (s) => html`<option value=${s}></option>`,
                    )}
                  </datalist>
                </div>

                <div class="control-field full">
                  <div class="controls-row-inline">
                    <div class="control-field">
                      <span class="field-label">Mode Deteksi</span>
                      <div class="segmented" role="group" aria-label="Mode deteksi">
                        <button
                          type="button"
                          class=${classMap({
                            active: this.monitoringMode === "individual",
                          })}
                          @click=${() => (this.monitoringMode = "individual")}
                        >
                          Individu (1 Siswa)
                        </button>
                        <button
                          type="button"
                          class=${classMap({
                            active: this.monitoringMode === "classroom",
                          })}
                          @click=${() => (this.monitoringMode = "classroom")}
                        >
                          Kelas / Kelompok
                        </button>
                      </div>
                    </div>

                    <div class="control-field">
                      <span class="field-label">Mesin Analisis</span>
                      <div
                        class="segmented"
                        role="group"
                        aria-label="Mesin analisis online atau offline"
                      >
                        <button
                          type="button"
                          class=${classMap({
                            active: this.enginePreference === "auto",
                          })}
                          @click=${() => (this.enginePreference = "auto")}
                        >
                          Otomatis (${this.isOnline ? "Online" : "Offline"})
                        </button>
                        <button
                          type="button"
                          class=${classMap({
                            active: this.enginePreference === "offline",
                          })}
                          @click=${() => (this.enginePreference = "offline")}
                        >
                          Offline Lokal
                        </button>
                      </div>
                    </div>

                    <div class="control-field">
                      <span class="field-label">Interval Analisis</span>
                      <div
                        class="segmented"
                        role="group"
                        aria-label="Interval analisis otomatis"
                      >
                        ${INTERVAL_OPTIONS.map(
                          (opt) => html`
                            <button
                              type="button"
                              class=${classMap({
                                active:
                                  this.intervalOption.seconds === opt.seconds,
                              })}
                              @click=${() => this.setIntervalOption(opt)}
                            >
                              ${opt.label}
                            </button>
                          `,
                        )}
                      </div>
                    </div>

                    <label class="toggle-inline">
                      <button
                        type="button"
                        role="switch"
                        aria-checked=${this.soundAlertEnabled ? "true" : "false"}
                        class=${classMap({
                          "toggle-switch": true,
                          on: this.soundAlertEnabled,
                        })}
                        @click=${() =>
                          (this.soundAlertEnabled = !this.soundAlertEnabled)}
                      ></button>
                      <span>Pengingat suara saat fokus turun</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section class="panel panel-section" aria-label="Grafik Tren Performa">
            <div class="section-head">
              <div>
                <h2 class="section-title">Tren Performa Belajar</h2>
              </div>
              <div class="chart-legend">
                <span class="legend-item">
                  <span
                    class="legend-swatch"
                    style="background: #0284c7;"
                  ></span>
                  Skor Total
                </span>
                <span class="legend-item">
                  <span
                    class="legend-swatch"
                    style="background: #059669;"
                  ></span>
                  Perhatian
                </span>
                <span class="legend-item">
                  <span
                    class="legend-swatch"
                    style="background: #d97706;"
                  ></span>
                  Postur
                </span>
              </div>
            </div>
            ${this.renderTrendChart()}
          </section>
        </div>

        <aside class="right-column" aria-label="Panel Hasil Deteksi">
          <section class="panel">
            ${this.renderAssessmentDeck(latest)}
          </section>
        </aside>
      </div>
    `;
  }

  private renderStageEmpty() {
    return html`
      <div class="stage-empty">
        <div class="stage-empty-icon">
          <span class="material-icons-outlined">center_focus_strong</span>
        </div>
        <h1>Deteksi Performa Belajar Siswa Secara Langsung</h1>
        <p>
          Aktifkan kamera untuk memantau tingkat perhatian, postur duduk,
          keterlibatan aktif, dan kesiagaan belajar secara berkala.
        </p>
        <div class="source-actions">
          <button
            type="button"
            class="btn btn-primary"
            @click=${this.startCamera}
          >
            <span class="material-icons-round">videocam</span>
            Aktifkan Kamera
          </button>
          ${this.supportsScreenShare
            ? html`
                <button
                  type="button"
                  class="btn btn-on-dark"
                  @click=${this.startScreenShare}
                >
                  <span class="material-icons-outlined">screen_share</span>
                  Berbagi Layar
                </button>
              `
            : nothing}
          <button
            type="button"
            class="btn btn-on-dark"
            @click=${this.triggerFileUpload}
          >
            <span class="material-icons-outlined">upload_file</span>
            Unggah Foto / Video
          </button>
        </div>
        ${this.cameraWarning
          ? html`<div class="camera-note">${this.cameraWarning}</div>`
          : nothing}
      </div>
    `;
  }

  private renderStageOverlays(latest: AnalysisRecord | null) {
    const sourceLabel =
      this.mediaSource === "camera"
        ? "Kamera Langsung"
        : this.mediaSource === "screen"
          ? "Berbagi Layar"
          : this.mediaSource === "video"
            ? "Rekaman Video"
            : "Foto Unggahan";

    const statusText = this.isAnalyzing
      ? "Menganalisis frame..."
      : this.isMonitoring
        ? this.intervalOption.seconds > 0
          ? `Deteksi Aktif · Berikutnya ${this.countdownSeconds} dtk`
          : "Deteksi Aktif · Mode Manual"
        : "Siap Dianalisis";

    return html`
      <div class="stage-top-scrim">
        <div class="live-meta">
          <span
            class=${classMap({
              "live-dot": true,
              analyzing: this.isAnalyzing,
              paused: !this.isMonitoring && !this.isAnalyzing,
            })}
          ></span>
          <span>${sourceLabel}</span>
          <span class="meta-sep" aria-hidden="true">·</span>
          <span class="mono">${statusText}</span>
        </div>

        <div class="stage-top-tools">
          ${this.mediaSource === "camera"
            ? html`
                <button
                  type="button"
                  class="btn btn-on-dark"
                  title="Balik tampilan horizontal"
                  @click=${() => (this.isVideoFlipped = !this.isVideoFlipped)}
                >
                  <span class="material-icons-outlined">flip</span>
                  Cermin
                </button>
              `
            : nothing}
          ${this.mediaSource === "camera" && this.hasMultipleCameras
            ? html`
                <button
                  type="button"
                  class="btn btn-on-dark"
                  title="Ganti kamera depan atau belakang"
                  @click=${this.switchCamera}
                >
                  <span class="material-icons-outlined"
                    >flip_camera_android</span
                  >
                  Ganti Kamera
                </button>
              `
            : nothing}
          <button
            type="button"
            class="btn btn-on-dark"
            title="Matikan sumber video"
            @click=${this.disconnectMedia}
          >
            <span class="material-icons-outlined">close</span>
            Tutup
          </button>
        </div>
      </div>

      <div class="stage-bottom-scrim">
        <div class="stage-bottom-group">
          <button
            type="button"
            class="btn btn-primary"
            ?disabled=${this.isAnalyzing}
            @click=${() => void this.captureAndAnalyze()}
          >
            <span class="material-icons-outlined">analytics</span>
            ${this.isAnalyzing ? "Menganalisis..." : "Analisis Sekarang"}
          </button>
          <button
            type="button"
            class="btn btn-on-dark"
            @click=${this.triggerFileUpload}
          >
            <span class="material-icons-outlined">upload_file</span>
            Ganti File
          </button>
          ${this.supportsScreenShare && this.mediaSource !== "screen"
            ? html`
                <button
                  type="button"
                  class="btn btn-on-dark"
                  @click=${this.startScreenShare}
                >
                  <span class="material-icons-outlined">screen_share</span>
                  Layar
                </button>
              `
            : nothing}
          ${this.mediaSource !== "camera"
            ? html`
                <button
                  type="button"
                  class="btn btn-on-dark"
                  @click=${this.startCamera}
                >
                  <span class="material-icons-outlined">videocam</span>
                  Kamera
                </button>
              `
            : nothing}
        </div>

        ${latest
          ? html`
              <div class="stage-overlay-score">
                <span>${latest.performanceLevel}</span>
                <strong>${latest.overallScore}/100</strong>
              </div>
            `
          : nothing}
      </div>
    `;
  }

  private renderAssessmentDeck(latest: AnalysisRecord | null) {
    if (!latest && !this.isAnalyzing) {
      return html`
        <div class="empty-deck">
          <h2>Belum Ada Hasil Deteksi</h2>
          <p>
            Aktifkan kamera, bagikan layar kelas daring, atau unggah foto/video
            siswa lalu klik <strong>Mulai Deteksi</strong> untuk melihat skor
            fokus, postur, dan rekomendasi belajar.
          </p>
        </div>
      `;
    }

    if (!latest && this.isAnalyzing) {
      return html`
        <div class="panel-section">
          <div class="analyzing-banner">
            <span class="spinner"></span>
            <span>Sedang menganalisis ekspresi, arah pandang, dan postur siswa...</span>
          </div>
          <p class="view-subtitle">
            Hasil pertama akan muncul dalam beberapa detik.
          </p>
        </div>
      `;
    }

    const r = latest!;
    const toneClass = this.getToneClass(r.performanceLevel);

    return html`
      <div class="panel-section">
        ${this.isAnalyzing
          ? html`
              <div class="analyzing-banner">
                <span class="spinner"></span>
                <span>Memperbarui analisis dari frame terbaru...</span>
              </div>
            `
          : nothing}

        <div class="score-header">
          <div>
            <span class="field-label">Skor Performa Belajar</span>
            <div class="score-figure-wrap">
              <span class="score-figure">${r.overallScore}</span>
              <span class="score-denom">/ 100</span>
            </div>
          </div>

          <div class="level-status">
            <div class="level-label ${toneClass}">${r.performanceLevel}</div>
            <div class="level-sub mono">
              ${r.studentDetected
                ? `${r.detectedCount} siswa terdeteksi`
                : "Tidak ada siswa"}
              · ${r.timeLabel}
            </div>
          </div>
        </div>

        <div class="activity-summary">
          <div class="activity-main">${r.detectedActivity}</div>
          <div class="meta-line">
            <span>Kondisi: ${r.emotionalState}</span>
            <span aria-hidden="true">·</span>
            <span>Mode: ${r.mode === "classroom" ? "Kelas" : "Individu"}</span>
            <span aria-hidden="true">·</span>
            <span>${r.engineUsed === "offline" ? "Analisis Lokal (Offline)" : "AI Cloud"}</span>
            ${r.subject
              ? html`<span aria-hidden="true">·</span><span>${r.subject}</span>`
              : nothing}
          </div>
        </div>
      </div>

      <div class="panel-section">
        <div class="section-head">
          <h2 class="section-title">Dimensi Performa</h2>
          <span class="section-meta mono">Skala 0–100</span>
        </div>
        <div class="metrics-list">
          ${this.renderMetricBar(
            "Perhatian & Arah Pandang",
            r.metrics?.attentionScore ?? 0,
            r.studentDetected,
          )}
          ${this.renderMetricBar(
            "Postur & Ergonomi Duduk",
            r.metrics?.postureScore ?? 0,
            r.studentDetected,
          )}
          ${this.renderMetricBar(
            "Keterlibatan Aktif",
            r.metrics?.engagementScore ?? 0,
            r.studentDetected,
          )}
          ${this.renderMetricBar(
            "Kesiagaan & Energi",
            r.metrics?.alertnessScore ?? 0,
            r.studentDetected,
          )}
        </div>
      </div>

      <div class="panel-section">
        <div class="signal-block">
          <div>
            <h3 class="signal-group-title">Indikator Positif</h3>
            ${r.positiveSignals.length > 0
              ? html`
                  <ul class="signal-list">
                    ${r.positiveSignals.map(
                      (sig) => html`
                        <li>
                          <span class="signal-marker pos" aria-hidden="true"
                            >+</span
                          >
                          <span>${sig}</span>
                        </li>
                      `,
                    )}
                  </ul>
                `
              : html`<p class="view-subtitle">
                  Belum ada indikator belajar positif yang terdeteksi pada frame
                  ini.
                </p>`}
          </div>

          <div>
            <h3 class="signal-group-title">Indikator Distraksi / Hambatan</h3>
            ${r.distractionSignals.length > 0
              ? html`
                  <ul class="signal-list">
                    ${r.distractionSignals.map(
                      (sig) => html`
                        <li>
                          <span class="signal-marker neg" aria-hidden="true"
                            >!</span
                          >
                          <span>${sig}</span>
                        </li>
                      `,
                    )}
                  </ul>
                `
              : html`<p class="view-subtitle">
                  Tidak ditemukan tanda distraksi atau kelelahan yang berarti.
                </p>`}
          </div>
        </div>
      </div>

      <div class="panel-section">
        <h3 class="signal-group-title">Rekomendasi Tindak Lanjut</h3>
        <p class="recommendation-text">${r.recommendation}</p>
      </div>

      <div class="panel-section">
        <div class="last-frame-row">
          <img
            class="last-frame-thumb"
            src=${r.thumbnailDataUrl}
            alt="Cuplikan frame terakhir yang dianalisis"
            referrerPolicy="no-referrer"
          />
          <div class="last-frame-info">
            <span class="last-frame-title">Frame Terakhir Dianalisis</span>
            <span class="last-frame-sub mono">
              ${r.timeLabel} · Sampel #${this.records.length}
            </span>
          </div>
        </div>
      </div>
    `;
  }

  private renderMetricBar(label: string, value: number, detected: boolean) {
    const barClass = this.getBarClass(value, detected);
    return html`
      <div class="metric-row">
        <div class="metric-row-head">
          <span class="metric-name">${label}</span>
          <span class="metric-val">${value}%</span>
        </div>
        <div
          class="bar-track"
          role="progressbar"
          aria-label=${label}
          aria-valuenow=${value}
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div class="bar-fill ${barClass}" style="width: ${value}%;"></div>
        </div>
      </div>
    `;
  }

  private renderTrendChart() {
    const data = this.records.slice(-24);
    if (data.length === 0) {
      return html`
        <div class="chart-empty">
          <strong>Grafik akan tampil otomatis setelah analisis dimulai</strong>
          <span>Menampilkan perkembangan skor total, perhatian, dan postur setiap sampel.</span>
        </div>
      `;
    }

    const width = 640;
    const height = 180;
    const padL = 34;
    const padR = 14;
    const padT = 12;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const getX = (idx: number) =>
      data.length === 1
        ? padL + plotW / 2
        : padL + (idx / (data.length - 1)) * plotW;

    const getY = (score: number) =>
      padT + plotH - (Math.max(0, Math.min(100, score)) / 100) * plotH;

    const buildPath = (picker: (r: AnalysisRecord) => number) =>
      data
        .map(
          (r, i) =>
            `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(picker(r)).toFixed(1)}`,
        )
        .join(" ");

    const overallPath = buildPath((r) => r.overallScore ?? 0);
    const attentionPath = buildPath((r) => r.metrics?.attentionScore ?? 0);
    const posturePath = buildPath((r) => r.metrics?.postureScore ?? 0);

    const areaPath =
      data.length > 1
        ? `${overallPath} L ${getX(data.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : "";

    const yTicks = [0, 50, 75, 100];

    return html`
      <div class="chart-wrap">
        <svg
          class="chart-svg"
          viewBox="0 0 ${width} ${height}"
          preserveAspectRatio="none"
          role="img"
          aria-label="Grafik tren performa belajar siswa"
        >
          ${yTicks.map(
            (tick) => html`
              <line
                x1=${padL}
                y1=${getY(tick)}
                x2=${width - padR}
                y2=${getY(tick)}
                stroke="#e2e8f0"
                stroke-width="1"
              />
              <text
                x=${padL - 8}
                y=${getY(tick) + 4}
                text-anchor="end"
                fill="#64748b"
                font-size="11"
                font-family="IBM Plex Mono, monospace"
              >
                ${tick}
              </text>
            `,
          )}

          ${areaPath
            ? html`<path d=${areaPath} fill="rgba(2, 132, 199, 0.08)" />`
            : nothing}

          ${data.length > 1
            ? html`
                <path
                  d=${posturePath}
                  fill="none"
                  stroke="#d97706"
                  stroke-width="1.5"
                  stroke-dasharray="4 3"
                />
                <path
                  d=${attentionPath}
                  fill="none"
                  stroke="#059669"
                  stroke-width="1.75"
                />
                <path
                  d=${overallPath}
                  fill="none"
                  stroke="#0284c7"
                  stroke-width="2.5"
                />
              `
            : nothing}

          ${data.map(
            (r, i) => html`
              <circle
                cx=${getX(i)}
                cy=${getY(r.overallScore)}
                r=${i === data.length - 1 ? 4.5 : 3}
                fill="#0284c7"
                stroke="#ffffff"
                stroke-width="1.5"
              >
                <title>
                  ${r.timeLabel} — Total: ${r.overallScore ?? 0}, Perhatian: ${r.metrics?.attentionScore ?? 0}, Postur: ${r.metrics?.postureScore ?? 0}
                </title>
              </circle>
            `,
          )}

          <text
            x=${padL}
            y=${height - 4}
            fill="#64748b"
            font-size="11"
            font-family="IBM Plex Mono, monospace"
          >
            ${data[0].timeLabel}
          </text>
          ${data.length > 1
            ? html`
                <text
                  x=${width - padR}
                  y=${height - 4}
                  text-anchor="end"
                  fill="#64748b"
                  font-size="11"
                  font-family="IBM Plex Mono, monospace"
                >
                  ${data[data.length - 1].timeLabel}
                </text>
              `
            : nothing}
        </svg>
      </div>
    `;
  }

  private renderHistoryTab() {
    const filtered = this.getFilteredRecords();
    const selected =
      this.records.find((r) => r.id === this.selectedRecordId) || null;

    return html`
      <div class="view-header">
        <div>
          <h1 class="view-title">Riwayat Sesi Deteksi</h1>
          <p class="view-subtitle">
            Log tangkapan kamera beserta rincian skor perhatian, postur, keterlibatan, dan rekomendasi.
          </p>
        </div>

        <div class="segmented" role="group" aria-label="Filter riwayat performa">
          <button
            type="button"
            class=${classMap({ active: this.historyFilter === "all" })}
            @click=${() => (this.historyFilter = "all")}
          >
            Semua (${this.records.length})
          </button>
          <button
            type="button"
            class=${classMap({ active: this.historyFilter === "high" })}
            @click=${() => (this.historyFilter = "high")}
          >
            Fokus (≥70)
          </button>
          <button
            type="button"
            class=${classMap({ active: this.historyFilter === "medium" })}
            @click=${() => (this.historyFilter = "medium")}
          >
            Cukup (50–69)
          </button>
          <button
            type="button"
            class=${classMap({ active: this.historyFilter === "low" })}
            @click=${() => (this.historyFilter = "low")}
          >
            Perlu Perhatian (&lt;50)
          </button>
        </div>
      </div>

      ${this.records.length === 0
        ? html`
            <section class="panel">
              <div class="empty-deck">
                <h2>Belum Ada Data Riwayat</h2>
                <p>
                  Jalankan pemantauan kamera pada tab Pemantauan untuk mulai
                  mencatat performa belajar siswa.
                </p>
                <button
                  type="button"
                  class="btn btn-primary"
                  @click=${() => (this.activeTab = "monitor")}
                >
                  Kembali ke Pemantauan
                </button>
              </div>
            </section>
          `
        : html`
            <div
              class=${classMap({
                "history-layout": true,
                "with-detail": Boolean(selected),
              })}
            >
              <section class="panel">
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Frame</th>
                        <th>Waktu</th>
                        <th>Kategori</th>
                        <th>Aktivitas Terdeteksi</th>
                        <th class="num">Total</th>
                        <th class="num">Perhatian</th>
                        <th class="num">Postur</th>
                        <th class="num">Keterlibatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filtered.length === 0
                        ? html`
                            <tr>
                              <td colspan="8" style="text-align:center; padding: 32px; color: #64748b;">
                                Tidak ada sampel pada kategori filter ini.
                              </td>
                            </tr>
                          `
                        : filtered.map(
                            (r) => html`
                              <tr
                                class=${classMap({
                                  selected: r.id === this.selectedRecordId,
                                })}
                                @click=${() =>
                                  (this.selectedRecordId =
                                    this.selectedRecordId === r.id
                                      ? null
                                      : r.id)}
                              >
                                <td>
                                  <img
                                    class="row-thumb"
                                    src=${r.thumbnailDataUrl}
                                    alt="Cuplikan ${r.timeLabel}"
                                    referrerPolicy="no-referrer"
                                  />
                                </td>
                                <td class="mono">${r.timeLabel}</td>
                                <td
                                  class="level-label ${this.getToneClass(
                                    r.performanceLevel,
                                  )}"
                                  style="font-size: 13px;"
                                >
                                  ${r.performanceLevel}
                                </td>
                                <td>${r.detectedActivity}</td>
                                <td class="num mono" style="font-weight: 600;">
                                  ${r.overallScore}
                                </td>
                                <td class="num mono">
                                  ${r.metrics?.attentionScore ?? 0}
                                </td>
                                <td class="num mono">
                                  ${r.metrics?.postureScore ?? 0}
                                </td>
                                <td class="num mono">
                                  ${r.metrics?.engagementScore ?? 0}
                                </td>
                              </tr>
                            `,
                          )}
                    </tbody>
                  </table>
                </div>
              </section>

              ${selected
                ? html`
                    <aside class="panel">
                      ${this.renderAssessmentDeck(selected)}
                    </aside>
                  `
                : nothing}
            </div>
          `}
    `;
  }

  private renderReportTab() {
    const stats = this.computeReportStats();
    const totalValid = Math.max(1, stats.validSamples);

    return html`
      <div class="view-header">
        <div>
          <h1 class="view-title">Ringkasan Laporan Performa</h1>
          <p class="view-subtitle">
            ${this.studentLabel || "Sesi Pemantauan"}
            ${this.subject ? ` · ${this.subject}` : ""} ·
            ${stats.totalSamples} sampel tercatat
          </p>
        </div>

        <div class="report-actions">
          <button
            type="button"
            class="btn btn-subtle"
            ?disabled=${this.records.length === 0}
            @click=${this.resetSession}
          >
            <span class="material-icons-outlined">delete_outline</span>
            Reset Sesi
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            ?disabled=${this.records.length === 0}
            @click=${this.exportCsv}
          >
            <span class="material-icons-outlined">table_view</span>
            Unduh CSV
          </button>
          <button
            type="button"
            class="btn btn-primary"
            ?disabled=${this.records.length === 0}
            @click=${this.exportPdf}
          >
            <span class="material-icons-outlined">picture_as_pdf</span>
            Unduh Laporan PDF
          </button>
        </div>
      </div>

      ${this.records.length === 0
        ? html`
            <section class="panel">
              <div class="empty-deck">
                <h2>Laporan Belum Tersedia</h2>
                <p>
                  Mulai deteksi pada kamera atau unggah media belajar siswa
                  untuk menghasilkan statistik ringkasan serta laporan PDF dan
                  CSV.
                </p>
                <button
                  type="button"
                  class="btn btn-primary"
                  @click=${() => (this.activeTab = "monitor")}
                >
                  Mulai Pemantauan
                </button>
              </div>
            </section>
          `
        : html`
            <div class="kpi-strip">
              <div class="kpi-cell">
                <span class="kpi-label">Rata-Rata Skor Performa</span>
                <span class="kpi-value">${stats.avgOverall}</span>
                <span class="kpi-note">Dari skala 0–100</span>
              </div>
              <div class="kpi-cell">
                <span class="kpi-label">Tingkat Konsentrasi Optimal</span>
                <span class="kpi-value">${stats.focusRate}%</span>
                <span class="kpi-note"
                  >${stats.optimalCount} dari ${stats.validSamples} sampel
                  terdeteksi</span
                >
              </div>
              <div class="kpi-cell">
                <span class="kpi-label">Rata-Rata Perhatian</span>
                <span class="kpi-value">${stats.avgAttention}%</span>
                <span class="kpi-note">Fokus arah pandang ke materi</span>
              </div>
              <div class="kpi-cell">
                <span class="kpi-label">Rata-Rata Postur Belajar</span>
                <span class="kpi-value">${stats.avgPosture}%</span>
                <span class="kpi-note">Ergonomi duduk selama sesi</span>
              </div>
            </div>

            <div class="report-grid">
              <section class="panel panel-section">
                <div class="section-head">
                  <h2 class="section-title">Rata-Rata 4 Dimensi Belajar</h2>
                </div>
                <div class="metrics-list">
                  ${this.renderMetricBar(
                    "Perhatian & Arah Pandang",
                    stats.avgAttention,
                    stats.validSamples > 0,
                  )}
                  ${this.renderMetricBar(
                    "Postur & Ergonomi Duduk",
                    stats.avgPosture,
                    stats.validSamples > 0,
                  )}
                  ${this.renderMetricBar(
                    "Keterlibatan Aktif",
                    stats.avgEngagement,
                    stats.validSamples > 0,
                  )}
                  ${this.renderMetricBar(
                    "Kesiagaan & Energi",
                    stats.avgAlertness,
                    stats.validSamples > 0,
                  )}
                </div>
              </section>

              <section class="panel panel-section">
                <div class="section-head">
                  <h2 class="section-title">Distribusi Kondisi Belajar</h2>
                </div>
                <div class="dist-list">
                  ${this.renderDistributionRow(
                    "Fokus / Sangat Fokus (≥70)",
                    stats.optimalCount,
                    Math.round((stats.optimalCount / totalValid) * 100),
                    "optimal",
                  )}
                  ${this.renderDistributionRow(
                    "Cukup Fokus (50–69)",
                    stats.moderateCount,
                    Math.round((stats.moderateCount / totalValid) * 100),
                    "moderate",
                  )}
                  ${this.renderDistributionRow(
                    "Terdistraksi / Kelelahan (<50)",
                    stats.lowCount,
                    Math.round((stats.lowCount / totalValid) * 100),
                    "alert",
                  )}
                  ${stats.undetectedCount > 0
                    ? html`
                        <div class="meta-line">
                          <span class="mono"
                            >${stats.undetectedCount} sampel</span
                          >
                          <span>tanpa siswa terdeteksi di frame kamera.</span>
                        </div>
                      `
                    : nothing}
                </div>
              </section>

              <section class="panel panel-section">
                <div class="section-head">
                  <h2 class="section-title">Kekuatan Belajar Dominan</h2>
                </div>
                ${stats.topStrengths.length > 0
                  ? html`
                      <ul class="signal-list">
                        ${stats.topStrengths.map(
                          ([label, count]) => html`
                            <li>
                              <span class="signal-marker pos">+</span>
                              <span
                                >${label}
                                <span class="mono" style="color:#64748b;"
                                  >(${count}×)</span
                                ></span
                              >
                            </li>
                          `,
                        )}
                      </ul>
                    `
                  : html`<p class="view-subtitle">
                      Belum cukup sampel untuk merangkum kekuatan belajar.
                    </p>`}
              </section>

              <section class="panel panel-section">
                <div class="section-head">
                  <h2 class="section-title">Pola Distraksi / Perlu Perbaikan</h2>
                </div>
                ${stats.topDistractions.length > 0
                  ? html`
                      <ul class="signal-list">
                        ${stats.topDistractions.map(
                          ([label, count]) => html`
                            <li>
                              <span class="signal-marker neg">!</span>
                              <span
                                >${label}
                                <span class="mono" style="color:#64748b;"
                                  >(${count}×)</span
                                ></span
                              >
                            </li>
                          `,
                        )}
                      </ul>
                    `
                  : html`<p class="view-subtitle">
                      Tidak ada pola distraksi berulang yang tercatat pada sesi
                      ini.
                    </p>`}
              </section>
            </div>
          `}
    `;
  }

  private renderDistributionRow(
    label: string,
    count: number,
    percent: number,
    barTone: "optimal" | "moderate" | "alert",
  ) {
    return html`
      <div class="dist-row">
        <div class="dist-row-head">
          <span class="metric-name">${label}</span>
          <span class="mono" style="font-size: 13px; color: #334155;">
            ${count} sampel · ${percent}%
          </span>
        </div>
        <div class="bar-track">
          <div class="bar-fill ${barTone}" style="width: ${percent}%;"></div>
        </div>
      </div>
    `;
  }

  private renderAppTab() {
    const vercelCmd = `npm install\nnpx vercel --prod`;
    const apkCmd = `chmod +x scripts/build-apk.sh\n./scripts/build-apk.sh`;

    return html`
      <div class="view-header">
        <div>
          <h1 class="view-title">Aplikasi Android, Offline &amp; Deploy Vercel</h1>
          <p class="view-subtitle">
            Pasang PantauBelajar langsung ke HP Android untuk penggunaan offline,
            kompilasi file APK Android, atau deploy ke Vercel untuk akses online.
          </p>
        </div>
      </div>

      <div class="deploy-grid">
        <section class="panel panel-section deploy-card-full">
          <div class="section-head">
            <h2 class="section-title">1. Pasang Langsung di HP Android &amp; Mode Offline (PWA)</h2>
          </div>

          <div class="status-meta-row">
            <span
              >Koneksi:
              <strong class=${this.isOnline ? "tone-optimal" : "tone-moderate"}
                >${this.isOnline ? "Online" : "Offline"}</strong
              ></span
            >
            <span aria-hidden="true">·</span>
            <span
              >Mode Aplikasi:
              <strong
                >${this.isInstalled ? "Terpasang (Standalone)" : "Browser Web"}</strong
              ></span
            >
            <span aria-hidden="true">·</span>
            <span
              >Cache Offline:
              <strong
                >${this.isOfflineCacheReady
                  ? "Siap Tanpa Internet"
                  : "Aktif Otomatis"}</strong
              ></span
            >
            <span aria-hidden="true">·</span>
            <span>Analisis Lokal: <strong>Tersedia 100% Offline</strong></span>
          </div>

          <p class="recommendation-text">
            Aplikasi ini sudah mendukung Progressive Web App (PWA) dengan Service
            Worker dan mesin analisis kamera lokal di perangkat. Setelah
            dipasang ke layar utama HP Android, PantauBelajar dapat dibuka penuh
            seperti aplikasi native, menganalisis fokus dan postur kamera, serta
            mengunduh laporan PDF/CSV tanpa koneksi internet.
          </p>

          <div class="card-actions">
            ${this.isInstalled
              ? html`
                  <button type="button" class="btn btn-secondary" disabled>
                    <span class="material-icons-outlined">check_circle</span>
                    Sudah Terpasang di Perangkat
                  </button>
                `
              : this.deferredInstallPrompt
                ? html`
                    <button
                      type="button"
                      class="btn btn-primary"
                      @click=${this.triggerPwaInstall}
                    >
                      <span class="material-icons-outlined">install_mobile</span>
                      Install Aplikasi Sekarang
                    </button>
                  `
                : nothing}
            <button
              type="button"
              class="btn btn-secondary"
              @click=${() => {
                this.enginePreference = "offline";
                this.activeTab = "monitor";
                this.toastElement?.show(
                  "Mode analisis Offline Lokal diaktifkan. Siap digunakan tanpa internet.",
                  "info",
                  4000,
                );
              }}
            >
              <span class="material-icons-outlined">offline_bolt</span>
              Uji Mode Offline Lokal
            </button>
          </div>

          ${!this.isInstalled && !this.deferredInstallPrompt
            ? html`
                <p class="note-muted">
                  ${this.isIOS
                    ? "Di Safari iPhone/iPad: ketuk tombol Bagikan (Share) di bilah bawah, lalu pilih Tambahkan ke Layar Utama (Add to Home Screen)."
                    : "Di Chrome Android: ketuk menu titik tiga (⋮) di pojok kanan atas, lalu pilih Tambahkan ke layar utama atau Instal aplikasi."}
                </p>
              `
            : nothing}
        </section>

        <section class="panel panel-section">
          <div class="section-head">
            <h2 class="section-title">2. File APK Android (.apk) Offline</h2>
          </div>

          ${this.apkDownloadAvailable
            ? html`
                <p class="recommendation-text">
                  File APK Android terkompilasi tersedia dan siap diunduh untuk
                  dipasang langsung di perangkat Android.
                </p>
                <div class="card-actions">
                  <a
                    class="btn btn-primary"
                    href="/downloads/pantaubelajar.apk"
                    download="pantaubelajar-android.apk"
                    style="text-decoration: none;"
                  >
                    <span class="material-icons-outlined">android</span>
                    Unduh File APK Android
                  </a>
                </div>
              `
            : html`
                <p class="recommendation-text">
                  Proyek ini telah dilengkapi konfigurasi Capacitor Android
                  (<strong>capacitor.config.ts</strong>), skrip build
                  (<strong>scripts/build-apk.sh</strong>), dan workflow otomatis
                  GitHub Actions (<strong>.github/workflows/build-android-apk.yml</strong>)
                  dengan izin kamera dan aset offline terbundel.
                </p>

                <ul class="step-list" style="margin-top: 14px;">
                  <li>
                    <span class="step-num">01</span>
                    <span
                      ><strong>Otomatis tanpa Android Studio (GitHub Actions):</strong>
                      Push proyek ke GitHub, buka tab <em>Actions</em> →
                      <em>Build Android APK (PantauBelajar)</em>, lalu unduh
                      artefak <strong>pantaubelajar-android-apk</strong> berisi
                      file <strong>pantaubelajar-android.apk</strong>.</span
                    >
                  </li>
                  <li>
                    <span class="step-num">02</span>
                    <span
                      ><strong>Kompilasi lokal (Android Studio / JDK 17):</strong>
                      Jalankan skrip di bawah untuk menghasilkan
                      <code>public/downloads/pantaubelajar.apk</code>.</span
                    >
                  </li>
                </ul>

                <pre class="code-block">${apkCmd}</pre>

                <div class="card-actions">
                  <button
                    type="button"
                    class="btn btn-secondary"
                    @click=${() =>
                      void this.copyText(apkCmd, "Perintah build APK")}
                  >
                    <span class="material-icons-outlined">content_copy</span>
                    Salin Perintah Build APK
                  </button>
                </div>

                <p class="note-muted">
                  Catatan: Kompilasi biner .apk membutuhkan Android SDK &amp;
                  Gradle (tersedia otomatis di GitHub Actions atau Android
                  Studio). Setelah hasil .apk disalin ke
                  <code>public/downloads/pantaubelajar.apk</code>, tombol unduh
                  APK langsung aktif di sini.
                </p>
              `}
        </section>

        <section class="panel panel-section">
          <div class="section-head">
            <h2 class="section-title">3. Deploy Web App Online ke Vercel</h2>
          </div>

          <p class="recommendation-text">
            Konfigurasi Vercel sudah disiapkan lengkap dengan
            <strong>vercel.json</strong> dan Serverless Functions
            (<strong>api/analyze-learning.ts</strong> &amp;
            <strong>api/health.ts</strong>) agar analisis AI cloud berjalan
            langsung saat online.
          </p>

          <ul class="step-list" style="margin-top: 14px;">
            <li>
              <span class="step-num">01</span>
              <span
                >Hubungkan repositori proyek ini ke <strong>Vercel</strong>
                (Framework Preset: <em>Vite</em>, Output: <code>dist</code>).</span
              >
            </li>
            <li>
              <span class="step-num">02</span>
              <span
                >Tambahkan Environment Variable
                <code>GEMINI_API_KEY</code> di dashboard Vercel Project
                Settings.</span
              >
            </li>
            <li>
              <span class="step-num">03</span>
              <span
                >Atau jalankan deploy langsung melalui Vercel CLI dari terminal:</span
              >
            </li>
          </ul>

          <pre class="code-block">${vercelCmd}</pre>

          <div class="card-actions">
            <button
              type="button"
              class="btn btn-secondary"
              @click=${() =>
                void this.copyText(vercelCmd, "Perintah deploy Vercel")}
            >
              <span class="material-icons-outlined">content_copy</span>
              Salin Perintah Vercel
            </button>
          </div>
        </section>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "learning-monitor": LearningMonitor;
  }
}
