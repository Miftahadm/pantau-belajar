/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type FacingMode = "user" | "environment";

export type MediaSourceType = "none" | "camera" | "screen" | "image" | "video";

export type MonitoringMode = "individual" | "classroom";

export type AnalysisEnginePreference = "auto" | "offline";

export type AnalysisEngineUsed = "cloud" | "offline";

export type ActiveTab = "monitor" | "history" | "report" | "app";

export type HistoryFilter = "all" | "high" | "medium" | "low";

export type PerformanceLevel =
  | "Sangat Fokus"
  | "Fokus"
  | "Cukup"
  | "Terdistraksi"
  | "Kelelahan"
  | "Tidak Terdeteksi";

export interface LearningMetrics {
  attentionScore: number;
  postureScore: number;
  engagementScore: number;
  alertnessScore: number;
}

export interface LearningAnalysisResult {
  studentDetected: boolean;
  detectedCount: number;
  overallScore: number;
  performanceLevel: PerformanceLevel;
  metrics: LearningMetrics;
  detectedActivity: string;
  emotionalState: string;
  positiveSignals: string[];
  distractionSignals: string[];
  recommendation: string;
}

export interface AnalysisRecord extends LearningAnalysisResult {
  id: string;
  timestamp: number;
  timeLabel: string;
  thumbnailDataUrl: string;
  mode: MonitoringMode;
  studentLabel: string;
  subject: string;
  engineUsed?: AnalysisEngineUsed;
}

export interface IntervalOption {
  seconds: number;
  label: string;
  description: string;
}
