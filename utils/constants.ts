/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { IntervalOption } from "./types";

export const MAX_CAPTURE_DIM = 512;
export const IMAGE_MIME_TYPE = "image/jpeg";
export const IMAGE_QUALITY = 0.82;
export const GEMINI_MODEL = "gemini-4-hydrogen";

export const INTERVAL_OPTIONS: IntervalOption[] = [
  { seconds: 5, label: "5 dtk", description: "Cepat" },
  { seconds: 10, label: "10 dtk", description: "Standar" },
  { seconds: 20, label: "20 dtk", description: "Hemat" },
  { seconds: 30, label: "30 dtk", description: "Berkala" },
  { seconds: 0, label: "Manual", description: "Sesuai klik" },
];

export const DEFAULT_INTERVAL_OPTION = INTERVAL_OPTIONS[1];

export const PREFERRED_STREAM_PARAMS = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
};

export const SUBJECT_SUGGESTIONS = [
  "Matematika",
  "Bahasa Inggris",
  "IPA / Fisika",
  "Pemrograman",
  "Membaca Mandiri",
  "Persiapan Ujian",
];
