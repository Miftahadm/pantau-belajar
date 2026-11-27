/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { css, html, LitElement } from "lit";
import { customElement, property } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";

export type ToastTone = "info" | "error" | "warning";

@customElement("toast-message")
export class ToastMessage extends LitElement {
  static override styles = css`
    .toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #0f172a;
      color: #f8fafc;
      padding: 14px 16px;
      border-radius: 10px;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
      width: min(420px, calc(100vw - 32px));
      border: 1px solid #334155;
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.22);
      z-index: 120;
      font-size: 14px;
      line-height: 1.5;
      opacity: 0;
      transform: translateY(16px);
      pointer-events: none;
      transition:
        opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1),
        transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .toast.showing {
      opacity: 1;
      transform: translateY(0);
      pointer-events: auto;
    }

    .toast.error {
      background: #7f1d1d;
      border-color: #b91c1c;
    }

    .toast.warning {
      background: #78350f;
      border-color: #b45309;
    }

    .toast-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .toast-label {
      font-size: 12px;
      font-weight: 600;
      color: rgba(248, 250, 252, 0.78);
    }

    .message {
      word-break: break-word;
    }

    button {
      border-radius: 6px;
      width: 28px;
      height: 28px;
      border: none;
      background: rgba(255, 255, 255, 0.12);
      color: #f8fafc;
      cursor: pointer;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      transition: background-color 0.15s ease;
    }

    button:hover {
      background: rgba(255, 255, 255, 0.24);
    }

    button:focus-visible {
      outline: 2px solid #38bdf8;
      outline-offset: 2px;
    }

    @media (prefers-reduced-motion: reduce) {
      .toast {
        transition: none;
      }
    }
  `;

  @property({ type: String }) message = "";
  @property({ type: String }) tone: ToastTone = "info";
  @property({ type: Boolean }) showing = false;

  private hideTimeout: number | null = null;

  override render() {
    const label =
      this.tone === "error"
        ? "Pemberitahuan Kesalahan"
        : this.tone === "warning"
          ? "Perhatian"
          : "Informasi";

    return html`
      <div
        role="status"
        aria-live="polite"
        class=${classMap({
          toast: true,
          showing: this.showing,
          error: this.tone === "error",
          warning: this.tone === "warning",
        })}
      >
        <div class="toast-body">
          <span class="toast-label">${label}</span>
          <div class="message">${this.message}</div>
        </div>
        <button
          type="button"
          aria-label="Tutup pemberitahuan"
          @click=${this.hide}
        >
          ✕
        </button>
      </div>
    `;
  }

  show(message: string, tone: ToastTone = "error", durationMs = 6000) {
    if (this.hideTimeout) {
      window.clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }
    this.message = message;
    this.tone = tone;
    this.showing = true;
    if (durationMs > 0) {
      this.hideTimeout = window.setTimeout(() => {
        this.hide();
      }, durationMs);
    }
  }

  hide() {
    this.showing = false;
    if (this.hideTimeout) {
      window.clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "toast-message": ToastMessage;
  }
}
