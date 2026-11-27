/**
 * @fileoverview Kamera pendeteksi performa belajar siswa secara real-time (online & offline PWA).
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { registerSW } from "virtual:pwa-register";
import { LearningMonitor } from "./components/learning_monitor";

registerSW({
  immediate: true,
  onOfflineReady() {
    window.dispatchEvent(new CustomEvent("pwa-offline-ready"));
  },
});

document.body.appendChild(new LearningMonitor());
