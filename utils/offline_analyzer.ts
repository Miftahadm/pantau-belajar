/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  LearningAnalysisResult,
  MonitoringMode,
  PerformanceLevel,
} from "./types";

interface DetectedFaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface NativeFaceDetector {
  detect: (
    source: CanvasImageSource,
  ) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

declare global {
  interface Window {
    FaceDetector?: new (options?: {
      fastMode?: boolean;
      maxDetectedFaces?: number;
    }) => NativeFaceDetector;
  }
}

/**
 * Mesin analisis performa belajar siswa 100% on-device (offline).
 * Menggabungkan native FaceDetector API (Android Chrome / Chromium WebView)
 * dengan analisis piksel YCbCr (posisi wajah/kepala, framing postur, pencahayaan,
 * dan stabilitas gerak antar-frame).
 */
export class OfflineLearningAnalyzer {
  private analysisCanvas: HTMLCanvasElement;
  private prevGrayFrame: Uint8Array | null = null;
  private nativeDetector: NativeFaceDetector | null = null;

  constructor() {
    this.analysisCanvas = document.createElement("canvas");
    if (typeof window !== "undefined" && typeof window.FaceDetector === "function") {
      try {
        this.nativeDetector = new window.FaceDetector({
          fastMode: true,
          maxDetectedFaces: 8,
        });
      } catch {
        this.nativeDetector = null;
      }
    }
  }

  reset() {
    this.prevGrayFrame = null;
  }

  async analyzeCanvas(
    sourceCanvas: HTMLCanvasElement,
    mode: MonitoringMode,
  ): Promise<LearningAnalysisResult> {
    const sampleW = 160;
    const sampleH = 120;
    this.analysisCanvas.width = sampleW;
    this.analysisCanvas.height = sampleH;
    const ctx = this.analysisCanvas.getContext("2d", {
      willReadFrequently: true,
    });
    if (!ctx) {
      return this.buildNoStudentResult(
        "Kanvas analisis lokal tidak tersedia pada perangkat ini.",
      );
    }

    ctx.drawImage(sourceCanvas, 0, 0, sampleW, sampleH);
    const imgData = ctx.getImageData(0, 0, sampleW, sampleH);
    const data = imgData.data;

    // 1. Compute luminance, contrast, motion stability, and YCbCr skin mask
    const totalPixels = sampleW * sampleH;
    const gray = new Uint8Array(totalPixels);
    let lumSum = 0;
    let lumSqSum = 0;
    let skinCount = 0;
    let skinSumX = 0;
    let skinSumY = 0;
    let minSkinX = sampleW;
    let maxSkinX = 0;
    let minSkinY = sampleH;
    let maxSkinY = 0;

    // Track upper-body edge density for posture & framing cue
    let upperSkinCount = 0;
    let centerSkinCount = 0;

    for (let y = 0; y < sampleH; y++) {
      for (let x = 0; x < sampleW; x++) {
        const i = y * sampleW + x;
        const p = i * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];

        const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
        gray[i] = yVal;
        lumSum += yVal;
        lumSqSum += yVal * yVal;

        // YCbCr skin-tone cluster (broad multi-tone coverage)
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const isSkin =
          yVal > 42 &&
          cb >= 77 &&
          cb <= 127 &&
          cr >= 133 &&
          cr <= 173;

        if (isSkin) {
          skinCount += 1;
          skinSumX += x;
          skinSumY += y;
          if (x < minSkinX) minSkinX = x;
          if (x > maxSkinX) maxSkinX = x;
          if (y < minSkinY) minSkinY = y;
          if (y > maxSkinY) maxSkinY = y;
          if (y < sampleH * 0.65) upperSkinCount += 1;
          if (
            x > sampleW * 0.22 &&
            x < sampleW * 0.78 &&
            y > sampleH * 0.12 &&
            y < sampleH * 0.78
          ) {
            centerSkinCount += 1;
          }
        }
      }
    }

    const avgLum = lumSum / totalPixels;
    const variance = Math.max(0, lumSqSum / totalPixels - avgLum * avgLum);
    const stdDev = Math.sqrt(variance);

    // Frame-to-frame motion delta (0 = static, ~40+ = very rapid movement)
    let motionIndex = 6;
    if (this.prevGrayFrame && this.prevGrayFrame.length === totalPixels) {
      let diffSum = 0;
      for (let i = 0; i < totalPixels; i++) {
        diffSum += Math.abs(gray[i] - this.prevGrayFrame[i]);
      }
      motionIndex = diffSum / totalPixels;
    }
    this.prevGrayFrame = gray;

    // 2. Try native browser FaceDetector if available
    let nativeFaces: DetectedFaceBox[] = [];
    if (this.nativeDetector) {
      try {
        const detected = await this.nativeDetector.detect(this.analysisCanvas);
        nativeFaces = detected.map((f) => ({
          x: f.boundingBox.x,
          y: f.boundingBox.y,
          width: f.boundingBox.width,
          height: f.boundingBox.height,
        }));
      } catch {
        nativeFaces = [];
      }
    }

    // 3. Check visibility / dark camera
    if (avgLum < 22 || stdDev < 8) {
      return this.buildNoStudentResult(
        "Pencahayaan kamera terlalu gelap atau lensa tertutup. Nyalakan lampu ruangan untuk analisis offline yang akurat.",
      );
    }

    const skinRatio = skinCount / totalPixels;
    const hasSubject = nativeFaces.length > 0 || skinRatio >= 0.025;

    if (!hasSubject) {
      return this.buildNoStudentResult(
        "Tidak ada siswa terdeteksi di depan kamera. Pastikan wajah dan bahu siswa masuk ke tengah frame.",
      );
    }

    // 4. Compute normalized subject geometry
    let centerXNorm = 0.5;
    let centerYNorm = 0.42;
    let sizeRatio = Math.min(0.4, skinRatio * 2.2);
    let detectedCount = 1;

    if (nativeFaces.length > 0) {
      detectedCount =
        mode === "classroom" ? nativeFaces.length : Math.min(1, nativeFaces.length);
      const primary = nativeFaces[0];
      centerXNorm = (primary.x + primary.width / 2) / sampleW;
      centerYNorm = (primary.y + primary.height / 2) / sampleH;
      sizeRatio = (primary.width * primary.height) / totalPixels;
    } else {
      centerXNorm = skinSumX / Math.max(1, skinCount) / sampleW;
      centerYNorm = skinSumY / Math.max(1, skinCount) / sampleH;
      const boxArea =
        Math.max(1, maxSkinX - minSkinX) * Math.max(1, maxSkinY - minSkinY);
      sizeRatio = Math.min(0.45, boxArea / totalPixels);
      if (mode === "classroom" && skinRatio > 0.14) {
        detectedCount = Math.min(6, Math.max(2, Math.round(skinRatio / 0.06)));
      }
    }

    // 5. Score the 4 learning dimensions from genuine visual measurements
    // Attention: horizontal centering + framing focus + lighting clarity
    const horizOffset = Math.abs(centerXNorm - 0.5);
    const centeringPenalty = Math.min(48, Math.round(horizOffset * 115));
    const motionPenalty =
      motionIndex > 18 ? Math.min(28, Math.round((motionIndex - 18) * 1.4)) : 0;
    const attentionScore = this.clamp(92 - centeringPenalty - motionPenalty);

    // Posture: vertical head position (ideal 0.25–0.52; slouching > 0.62) & distance
    let postureScore = 88;
    if (centerYNorm > 0.58) {
      postureScore -= Math.round((centerYNorm - 0.55) * 145);
    } else if (centerYNorm < 0.18) {
      postureScore -= 14;
    }
    if (sizeRatio > 0.34) {
      postureScore -= 16; // Too close to screen
    } else if (sizeRatio < 0.03) {
      postureScore -= 12; // Too far from camera
    }
    postureScore = this.clamp(postureScore);

    // Engagement: active calm presence (slight natural motion 2-14 is ideal; excessive jitter hurts)
    const centerPresenceRatio = centerSkinCount / Math.max(1, skinCount);
    let engagementScore = 76 + Math.round(centerPresenceRatio * 14);
    if (motionIndex > 22) engagementScore -= 24;
    else if (motionIndex < 0.6) engagementScore -= 12; // Completely frozen/slumped
    if (horizOffset > 0.24) engagementScore -= 18;
    engagementScore = this.clamp(engagementScore);

    // Alertness: lighting + upright upper-frame presence + non-slumped posture
    const upperPresenceRatio = upperSkinCount / Math.max(1, skinCount);
    let alertnessScore = 72 + Math.round(upperPresenceRatio * 18);
    if (avgLum < 55) alertnessScore -= 10;
    if (centerYNorm > 0.64) alertnessScore -= 26;
    if (motionIndex > 26) alertnessScore -= 14;
    alertnessScore = this.clamp(alertnessScore);

    const overallScore = this.clamp(
      Math.round(
        attentionScore * 0.35 +
          engagementScore * 0.28 +
          postureScore * 0.2 +
          alertnessScore * 0.17,
      ),
    );

    let performanceLevel: PerformanceLevel;
    if (overallScore >= 85) performanceLevel = "Sangat Fokus";
    else if (overallScore >= 70) performanceLevel = "Fokus";
    else if (overallScore >= 50) performanceLevel = "Cukup";
    else if (alertnessScore < 48 || centerYNorm > 0.66)
      performanceLevel = "Kelelahan";
    else performanceLevel = "Terdistraksi";

    const positiveSignals: string[] = [];
    const distractionSignals: string[] = [];

    if (horizOffset <= 0.14) {
      positiveSignals.push("Posisi kepala sejajar dan mengarah ke area belajar");
    } else if (horizOffset > 0.22) {
      distractionSignals.push(
        "Posisi wajah menjauh dari pusat layar / sering berpaling",
      );
    }

    if (centerYNorm >= 0.22 && centerYNorm <= 0.55) {
      positiveSignals.push("Postur duduk terpantau tegak dan stabil");
    } else if (centerYNorm > 0.58) {
      distractionSignals.push(
        "Posisi kepala terlalu menunduk atau tubuh membungkuk",
      );
    }

    if (motionIndex <= 14 && motionIndex >= 0.6) {
      positiveSignals.push("Gerakan tubuh tenang dan konsisten saat menyimak");
    } else if (motionIndex > 18) {
      distractionSignals.push(
        "Terdeteksi pergerakan tinggi atau gelisah di depan kamera",
      );
    }

    if (sizeRatio > 0.34) {
      distractionSignals.push("Jarak wajah terlalu dekat dengan layar");
    }

    if (avgLum < 55) {
      distractionSignals.push("Pencahayaan ruangan agak redup");
    }

    const detectedActivity =
      performanceLevel === "Sangat Fokus" || performanceLevel === "Fokus"
        ? "Menyimak materi dengan posisi stabil (Mode Offline)"
        : performanceLevel === "Cukup"
          ? "Belajar dengan pergerakan atau posisi kurang optimal (Mode Offline)"
          : performanceLevel === "Kelelahan"
            ? "Posisi menunduk / indikasi kelelahan (Mode Offline)"
            : "Perhatian sering berpaling dari area belajar (Mode Offline)";

    const emotionalState =
      performanceLevel === "Sangat Fokus" || performanceLevel === "Fokus"
        ? "Tenang & Stabil"
        : performanceLevel === "Cukup"
          ? "Cukup Terjaga"
          : performanceLevel === "Kelelahan"
            ? "Tampak Lelah"
            : "Kurang Fokus";

    let recommendation =
      "Pertahankan posisi duduk tegak dan pencahayaan nyaman selama sesi belajar.";
    if (centerYNorm > 0.58) {
      recommendation =
        "Tegakkan punggung dan sejajarkan layar dengan pandangan mata agar tidak cepat lelah.";
    } else if (horizOffset > 0.22 || motionIndex > 18) {
      recommendation =
        "Arahkan kembali perhatian ke materi utama dan minimalkan gangguan di sekitar meja belajar.";
    } else if (sizeRatio > 0.34) {
      recommendation =
        "Jaga jarak aman sekitar 45–60 cm dari layar untuk menjaga kesehatan mata.";
    } else if (avgLum < 55) {
      recommendation =
        "Tambahkan pencahayaan meja belajar agar mata tidak cepat tegang dan deteksi lebih akurat.";
    }

    return {
      studentDetected: true,
      detectedCount,
      overallScore,
      performanceLevel,
      metrics: {
        attentionScore,
        postureScore,
        engagementScore,
        alertnessScore,
      },
      detectedActivity,
      emotionalState,
      positiveSignals: positiveSignals.slice(0, 3),
      distractionSignals: distractionSignals.slice(0, 3),
      recommendation,
    };
  }

  private buildNoStudentResult(recommendation: string): LearningAnalysisResult {
    return {
      studentDetected: false,
      detectedCount: 0,
      overallScore: 0,
      performanceLevel: "Tidak Terdeteksi",
      metrics: {
        attentionScore: 0,
        postureScore: 0,
        engagementScore: 0,
        alertnessScore: 0,
      },
      detectedActivity: "Tidak ada siswa terdeteksi di frame (Mode Offline)",
      emotionalState: "Tidak Terdeteksi",
      positiveSignals: [],
      distractionSignals: [],
      recommendation,
    };
  }

  private clamp(v: number): number {
    return Math.max(0, Math.min(100, Math.round(v)));
  }
}
