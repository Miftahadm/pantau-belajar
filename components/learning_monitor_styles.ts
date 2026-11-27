/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { css } from "lit";

export default css`
  :host {
    display: block;
    min-height: 100vh;
    background: #f8fafc;
    color: #0f172a;
    font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
  }

  * {
    box-sizing: border-box;
  }

  .material-icons-outlined {
    font-family: "Material Icons Outlined";
  }

  .material-icons-round {
    font-family: "Material Icons Round";
  }

  .material-icons-outlined,
  .material-icons-round {
    font-weight: normal;
    font-style: normal;
    font-size: 20px;
    line-height: 1;
    letter-spacing: normal;
    text-transform: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
    word-wrap: normal;
    direction: ltr;
    -webkit-font-feature-settings: "liga";
    -webkit-font-smoothing: antialiased;
    flex-shrink: 0;
  }

  button,
  input {
    font-family: inherit;
  }

  button:focus-visible,
  input:focus-visible {
    outline: 2px solid #0284c7;
    outline-offset: 2px;
  }

  .mono {
    font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace;
    font-variant-numeric: tabular-nums;
  }

  /* ── Top Bar (3-Zone Contract) ── */
  .topbar {
    position: sticky;
    top: 0;
    z-index: 40;
    background: #ffffff;
    border-bottom: 1px solid #e2e8f0;
  }

  .topbar-inner {
    max-width: 1440px;
    margin: 0 auto;
    padding: 0 28px;
    height: 64px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 32px;
  }

  .brand {
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #0f172a;
    white-space: nowrap;
    flex-shrink: 0;
    margin: 0;
  }

  .nav-links {
    display: flex;
    align-items: center;
    gap: 28px;
    height: 100%;
  }

  .nav-link {
    background: transparent;
    border: none;
    padding: 0 2px;
    height: 100%;
    font-size: 14px;
    font-weight: 500;
    color: #475569;
    cursor: pointer;
    position: relative;
    white-space: nowrap;
    flex-shrink: 0;
    transition: color 0.15s ease;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .nav-link:hover {
    color: #0f172a;
  }

  .nav-link.active {
    color: #0f172a;
    font-weight: 600;
  }

  .nav-link.active::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 2px;
    background: #0284c7;
  }

  .nav-count {
    font-family: "IBM Plex Mono", monospace;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: #64748b;
  }

  .topbar-action {
    flex-shrink: 0;
  }

  /* ── Buttons ── */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 40px;
    padding: 8px 18px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    border: 1px solid transparent;
    white-space: nowrap;
    flex-shrink: 0;
    transition:
      background-color 0.16s cubic-bezier(0.16, 1, 0.3, 1),
      border-color 0.16s cubic-bezier(0.16, 1, 0.3, 1),
      color 0.16s cubic-bezier(0.16, 1, 0.3, 1),
      transform 0.12s ease;
  }

  .btn:active:not(:disabled) {
    transform: scale(0.98);
  }

  .btn:disabled {
    opacity: 0.48;
    cursor: not-allowed;
  }

  .btn-primary {
    background: #0284c7;
    color: #ffffff;
  }

  .btn-primary:hover:not(:disabled) {
    background: #0369a1;
  }

  .btn-danger {
    background: #dc2626;
    color: #ffffff;
  }

  .btn-danger:hover:not(:disabled) {
    background: #b91c1c;
  }

  .btn-secondary {
    background: #ffffff;
    color: #0f172a;
    border-color: #cbd5e1;
  }

  .btn-secondary:hover:not(:disabled) {
    background: #f1f5f9;
    border-color: #94a3b8;
  }

  .btn-subtle {
    background: transparent;
    color: #334155;
    border-color: transparent;
    padding: 8px 12px;
  }

  .btn-subtle:hover:not(:disabled) {
    background: #f1f5f9;
    color: #0f172a;
  }

  .btn-on-dark {
    background: rgba(15, 23, 42, 0.72);
    color: #f8fafc;
    border: 1px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(8px);
    min-height: 36px;
    padding: 6px 14px;
    font-size: 13px;
  }

  .btn-on-dark:hover:not(:disabled) {
    background: rgba(15, 23, 42, 0.9);
    border-color: rgba(255, 255, 255, 0.36);
  }

  .btn-on-dark.active {
    background: #0284c7;
    border-color: #38bdf8;
    color: #ffffff;
  }

  /* ── Main Layout Container ── */
  .page-shell {
    max-width: 1440px;
    margin: 0 auto;
    padding: 24px 28px 48px;
  }

  /* ── Two-Zone Monitoring Workspace ── */
  .monitor-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(360px, 1fr);
    gap: 24px;
    align-items: start;
  }

  .panel {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    overflow: hidden;
  }

  .panel-section {
    padding: 20px 24px;
  }

  .panel-section + .panel-section {
    border-top: 1px solid #e2e8f0;
  }

  .left-column {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  .right-column {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  /* ── Camera Stage ── */
  .stage-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    background: #0f172a;
    overflow: hidden;
  }

  .stage-video,
  .stage-image {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .stage-video.contain,
  .stage-image {
    object-fit: contain;
    background: #0b1120;
  }

  .stage-video.hidden,
  .stage-image.hidden {
    display: none;
  }

  .stage-empty {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 32px;
    text-align: center;
    background:
      radial-gradient(
        circle at 50% 35%,
        rgba(2, 132, 199, 0.16),
        rgba(15, 23, 42, 0.96) 70%
      ),
      #0f172a;
    color: #f8fafc;
  }

  .stage-empty-icon {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    border: 1px solid rgba(148, 163, 184, 0.28);
    background: rgba(30, 41, 59, 0.72);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 18px;
    color: #38bdf8;
  }

  .stage-empty-icon .material-icons-outlined {
    font-size: 28px;
  }

  .stage-empty h1 {
    margin: 0 0 8px;
    font-size: clamp(1.35rem, 2.2vw, 1.75rem);
    font-weight: 700;
    letter-spacing: -0.02em;
    text-wrap: balance;
    max-width: 480px;
  }

  .stage-empty p {
    margin: 0 0 24px;
    font-size: 14px;
    line-height: 1.6;
    color: #cbd5e1;
    max-width: 520px;
    text-wrap: balance;
  }

  .source-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }

  .camera-note {
    margin-top: 16px;
    font-size: 13px;
    color: #fbbf24;
    max-width: 480px;
    line-height: 1.5;
  }

  /* Scrims on active video */
  .stage-top-scrim {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    padding: 14px 18px 34px;
    background: linear-gradient(
      to bottom,
      rgba(15, 23, 42, 0.84) 0%,
      rgba(15, 23, 42, 0.36) 62%,
      transparent 100%
    );
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: #f8fafc;
    pointer-events: none;
  }

  .stage-top-scrim > * {
    pointer-events: auto;
  }

  .live-meta {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    font-weight: 500;
    color: #f8fafc;
  }

  .live-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #10b981;
    flex-shrink: 0;
  }

  .live-dot.analyzing {
    background: #38bdf8;
    animation: pulse-dot 1.2s ease-in-out infinite;
  }

  .live-dot.paused {
    background: #94a3b8;
  }

  @keyframes pulse-dot {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.35;
    }
  }

  .meta-sep {
    color: rgba(248, 250, 252, 0.45);
  }

  .stage-top-tools {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .stage-bottom-scrim {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 36px 18px 14px;
    background: linear-gradient(
      to top,
      rgba(15, 23, 42, 0.88) 0%,
      rgba(15, 23, 42, 0.42) 60%,
      transparent 100%
    );
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .stage-bottom-group {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .stage-overlay-score {
    display: flex;
    align-items: baseline;
    gap: 8px;
    color: #f8fafc;
    font-size: 13px;
  }

  .stage-overlay-score strong {
    font-family: "IBM Plex Mono", monospace;
    font-variant-numeric: tabular-nums;
    font-size: 18px;
    font-weight: 600;
  }

  /* ── Session Control Strip (below stage) ── */
  .controls-bar {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px 20px;
  }

  .control-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .control-field.full {
    grid-column: 1 / -1;
  }

  .field-label {
    font-size: 12px;
    font-weight: 600;
    color: #475569;
  }

  .text-input {
    width: 100%;
    height: 40px;
    padding: 0 12px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 14px;
    color: #0f172a;
    background: #ffffff;
    transition: border-color 0.15s ease;
  }

  .text-input::placeholder {
    color: #94a3b8;
  }

  .text-input:hover {
    border-color: #94a3b8;
  }

  .text-input:focus {
    border-color: #0284c7;
    outline: none;
  }

  .controls-row-inline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .segmented {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    background: #f1f5f9;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
  }

  .segmented button {
    border: none;
    background: transparent;
    color: #475569;
    font-size: 13px;
    font-weight: 500;
    padding: 6px 12px;
    min-height: 32px;
    border-radius: 6px;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    transition:
      background-color 0.15s ease,
      color 0.15s ease;
  }

  .segmented button:hover {
    color: #0f172a;
  }

  .segmented button.active {
    background: #ffffff;
    color: #0f172a;
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
  }

  .toggle-inline {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    font-weight: 500;
    color: #334155;
    cursor: pointer;
    user-select: none;
    min-height: 38px;
  }

  .toggle-switch {
    position: relative;
    width: 38px;
    height: 22px;
    border-radius: 999px;
    background: #cbd5e1;
    border: none;
    padding: 0;
    cursor: pointer;
    transition: background-color 0.16s ease;
    flex-shrink: 0;
  }

  .toggle-switch.on {
    background: #0284c7;
  }

  .toggle-switch::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #ffffff;
    transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .toggle-switch.on::after {
    transform: translateX(16px);
  }

  /* ── Trajectory Chart ── */
  .section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }

  .section-title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: #0f172a;
    letter-spacing: -0.01em;
  }

  .section-meta {
    font-size: 13px;
    color: #64748b;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .chart-legend {
    display: flex;
    align-items: center;
    gap: 16px;
    font-size: 12px;
    color: #475569;
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .legend-swatch {
    width: 12px;
    height: 3px;
    border-radius: 2px;
    display: inline-block;
  }

  .chart-wrap {
    width: 100%;
    min-height: 196px;
  }

  .chart-svg {
    width: 100%;
    height: 196px;
    display: block;
    overflow: visible;
  }

  .chart-empty {
    height: 168px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    color: #64748b;
    font-size: 14px;
    gap: 6px;
    border: 1px dashed #cbd5e1;
    border-radius: 8px;
    padding: 20px;
  }

  /* ── Right Deck: Live Performance Assessment ── */
  .score-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
  }

  .score-figure-wrap {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  .score-figure {
    font-family: "IBM Plex Mono", monospace;
    font-variant-numeric: tabular-nums;
    font-size: 44px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.03em;
    color: #0f172a;
  }

  .score-denom {
    font-family: "IBM Plex Mono", monospace;
    font-size: 15px;
    color: #64748b;
  }

  .level-status {
    text-align: right;
  }

  .level-label {
    font-size: 16px;
    font-weight: 700;
    line-height: 1.3;
  }

  .level-sub {
    margin-top: 4px;
    font-size: 13px;
    color: #64748b;
  }

  .tone-optimal {
    color: #047857;
  }

  .tone-moderate {
    color: #b45309;
  }

  .tone-alert {
    color: #b91c1c;
  }

  .tone-neutral {
    color: #475569;
  }

  .activity-summary {
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid #f1f5f9;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .activity-main {
    font-size: 15px;
    font-weight: 600;
    color: #0f172a;
    line-height: 1.4;
  }

  .meta-line {
    font-size: 13px;
    color: #64748b;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  /* ── 4 Dimension Metric Bars ── */
  .metrics-list {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .metric-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .metric-row-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
  }

  .metric-name {
    font-weight: 500;
    color: #1e293b;
  }

  .metric-val {
    font-family: "IBM Plex Mono", monospace;
    font-variant-numeric: tabular-nums;
    font-size: 14px;
    font-weight: 600;
    color: #0f172a;
  }

  .bar-track {
    width: 100%;
    height: 8px;
    border-radius: 999px;
    background: #e2e8f0;
    overflow: hidden;
  }

  .bar-fill {
    height: 100%;
    border-radius: 999px;
    transition: width 0.35s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .bar-fill.optimal {
    background: #059669;
  }

  .bar-fill.moderate {
    background: #d97706;
  }

  .bar-fill.alert {
    background: #dc2626;
  }

  .bar-fill.neutral {
    background: #94a3b8;
  }

  /* ── Signals & Recommendations ── */
  .signal-block {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .signal-group-title {
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 600;
    color: #334155;
  }

  .signal-list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .signal-list li {
    font-size: 14px;
    line-height: 1.5;
    color: #334155;
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  .signal-marker {
    font-family: "IBM Plex Mono", monospace;
    font-size: 13px;
    font-weight: 600;
    flex-shrink: 0;
  }

  .signal-marker.pos {
    color: #059669;
  }

  .signal-marker.neg {
    color: #dc2626;
  }

  .recommendation-text {
    margin: 0;
    font-size: 14px;
    line-height: 1.6;
    color: #1e293b;
  }

  .last-frame-row {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .last-frame-thumb {
    width: 96px;
    height: 54px;
    border-radius: 6px;
    object-fit: cover;
    border: 1px solid #e2e8f0;
    background: #0f172a;
    flex-shrink: 0;
  }

  .last-frame-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .last-frame-title {
    font-size: 13px;
    font-weight: 600;
    color: #0f172a;
  }

  .last-frame-sub {
    font-size: 12px;
    color: #64748b;
  }

  /* ── Empty / Skeleton States ── */
  .empty-deck {
    padding: 36px 24px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }

  .empty-deck h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    color: #0f172a;
  }

  .empty-deck p {
    margin: 0;
    font-size: 14px;
    line-height: 1.6;
    color: #64748b;
    max-width: 320px;
  }

  .analyzing-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    font-weight: 500;
    color: #0369a1;
    background: #f0f9ff;
    padding: 10px 14px;
    border-radius: 8px;
    margin-bottom: 16px;
  }

  .spinner {
    width: 16px;
    height: 16px;
    border: 2px solid #bae6fd;
    border-top-color: #0284c7;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* ── History View ── */
  .view-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 20px;
  }

  .view-title {
    margin: 0 0 4px;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #0f172a;
  }

  .view-subtitle {
    margin: 0;
    font-size: 14px;
    color: #64748b;
  }

  .history-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }

  .history-layout.with-detail {
    grid-template-columns: minmax(0, 1.4fr) minmax(320px, 0.85fr);
    align-items: start;
  }

  .table-wrap {
    width: 100%;
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }

  th {
    text-align: left;
    padding: 12px 16px;
    font-size: 12px;
    font-weight: 600;
    color: #475569;
    border-bottom: 1px solid #e2e8f0;
    background: #f8fafc;
    white-space: nowrap;
  }

  th.num,
  td.num {
    text-align: right;
  }

  td {
    padding: 10px 16px;
    border-bottom: 1px solid #f1f5f9;
    vertical-align: middle;
    color: #1e293b;
  }

  tbody tr {
    cursor: pointer;
    transition: background-color 0.12s ease;
  }

  tbody tr:hover {
    background: #f8fafc;
  }

  tbody tr.selected {
    background: #f0f9ff;
  }

  .row-thumb {
    width: 56px;
    height: 32px;
    border-radius: 4px;
    object-fit: cover;
    display: block;
    border: 1px solid #e2e8f0;
    background: #0f172a;
  }

  /* ── Report View ── */
  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    overflow: hidden;
    margin-bottom: 20px;
  }

  .kpi-cell {
    padding: 20px 24px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .kpi-cell + .kpi-cell {
    border-left: 1px solid #e2e8f0;
  }

  .kpi-label {
    font-size: 13px;
    font-weight: 500;
    color: #64748b;
  }

  .kpi-value {
    font-family: "IBM Plex Mono", monospace;
    font-variant-numeric: tabular-nums;
    font-size: 28px;
    font-weight: 600;
    color: #0f172a;
    line-height: 1.1;
  }

  .kpi-note {
    font-size: 12px;
    color: #64748b;
  }

  .report-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
  }

  .dist-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .dist-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .dist-row-head {
    display: flex;
    justify-content: space-between;
    font-size: 14px;
  }

  .report-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .hidden-input {
    display: none;
  }

  /* ── Responsive Breakpoints ── */
  @media (max-width: 1120px) {
    .monitor-grid {
      grid-template-columns: minmax(0, 1fr);
    }
    .history-layout.with-detail {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 820px) {
    .topbar-inner {
      padding: 0 16px;
      gap: 16px;
      height: 58px;
    }

    .nav-links {
      gap: 14px;
    }

    .page-shell {
      padding: 16px 16px 40px;
    }

    .controls-bar {
      grid-template-columns: minmax(0, 1fr);
    }

    .kpi-strip {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .kpi-cell:nth-child(3) {
      border-left: none;
      border-top: 1px solid #e2e8f0;
    }

    .kpi-cell:nth-child(4) {
      border-top: 1px solid #e2e8f0;
    }

    .report-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 540px) {
    .brand {
      font-size: 16px;
    }

    .nav-link {
      font-size: 13px;
    }

    .btn {
      padding: 8px 12px;
      font-size: 13px;
    }

    .stage-empty {
      padding: 20px;
    }
  }

  /* ── Offline & Install Indicators ── */
  .offline-banner {
    position: fixed;
    bottom: 20px;
    left: 20px;
    z-index: 90;
    background: #92400e;
    color: #fffbeb;
    border: 1px solid #b45309;
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 10px;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.2);
  }

  .offline-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #fbbf24;
    flex-shrink: 0;
  }

  .install-strip {
    margin-bottom: 20px;
    padding: 14px 20px;
    background: #ffffff;
    border: 1px solid #bae6fd;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }

  .install-strip-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .install-strip-title {
    font-size: 14px;
    font-weight: 600;
    color: #0f172a;
  }

  .install-strip-sub {
    font-size: 13px;
    color: #475569;
  }

  .install-strip-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  /* ── App / Android APK / Vercel Tab ── */
  .deploy-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
  }

  .deploy-card-full {
    grid-column: 1 / -1;
  }

  .status-meta-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    font-size: 13px;
    color: #475569;
    margin-bottom: 16px;
  }

  .step-list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .step-list li {
    display: flex;
    align-items: baseline;
    gap: 10px;
    font-size: 14px;
    line-height: 1.55;
    color: #334155;
  }

  .step-num {
    font-family: "IBM Plex Mono", monospace;
    font-size: 12px;
    font-weight: 600;
    color: #0284c7;
    flex-shrink: 0;
  }

  .code-block {
    margin: 14px 0 0;
    padding: 14px 16px;
    background: #0f172a;
    color: #e2e8f0;
    border-radius: 8px;
    font-family: "IBM Plex Mono", monospace;
    font-size: 12.5px;
    line-height: 1.65;
    overflow-x: auto;
    white-space: pre;
  }

  .card-actions {
    margin-top: 16px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .note-muted {
    margin: 12px 0 0;
    font-size: 13px;
    line-height: 1.55;
    color: #64748b;
  }

  @media (max-width: 900px) {
    .deploy-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

