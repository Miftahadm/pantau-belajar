/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { AnalysisRecord, MonitoringMode } from "./types";

export interface ReportSummaryStats {
  totalSamples: number;
  validSamples: number;
  avgOverall: number;
  avgAttention: number;
  avgPosture: number;
  avgEngagement: number;
  avgAlertness: number;
  focusRate: number;
  optimalCount: number;
  moderateCount: number;
  lowCount: number;
  undetectedCount: number;
  topStrengths: [string, number][];
  topDistractions: [string, number][];
}

export interface PdfReportInput {
  records: AnalysisRecord[];
  stats: ReportSummaryStats;
  studentLabel: string;
  subject: string;
  monitoringMode: MonitoringMode;
}

function getScoreRgb(score: number): [number, number, number] {
  if (score >= 70) return [5, 150, 105];
  if (score >= 50) return [217, 119, 6];
  return [220, 38, 38];
}

export function downloadLearningReportPdf(input: PdfReportInput): string {
  const { records, stats, studentLabel, subject, monitoringMode } = input;
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const contentW = pageWidth - marginX * 2;
  let y = 16;

  const generatedAt = new Date().toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  // ── Header ──
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text("Laporan Performa Belajar Siswa", marginX, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text("PantauBelajar", pageWidth - marginX, y, { align: "right" });

  y += 6.5;
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const metaItems = [
    `Siswa/Kelas: ${studentLabel.trim() || "Tidak disebutkan"}`,
    `Mata Pelajaran: ${subject.trim() || "Umum"}`,
    `Mode: ${monitoringMode === "classroom" ? "Kelas / Kelompok" : "Individu"}`,
    `Dicetak: ${generatedAt}`,
  ];
  doc.text(metaItems.join("   |   "), marginX, y);

  y += 4;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  // ── 4-Column KPI Summary Strip ──
  const kpis = [
    {
      label: "Rata-Rata Skor",
      value: `${stats.avgOverall} / 100`,
      note: `${stats.validSamples} sampel terdeteksi`,
    },
    {
      label: "Konsentrasi Optimal",
      value: `${stats.focusRate}%`,
      note: `${stats.optimalCount} sampel fokus`,
    },
    {
      label: "Rata-Rata Perhatian",
      value: `${stats.avgAttention}%`,
      note: "Arah pandang materi",
    },
    {
      label: "Rata-Rata Postur",
      value: `${stats.avgPosture}%`,
      note: "Ergonomi duduk",
    },
  ];

  const kpiW = contentW / 4;
  const kpiH = 22;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentW, kpiH, 2.5, 2.5, "FD");

  kpis.forEach((item, idx) => {
    const x = marginX + idx * kpiW;
    if (idx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.line(x, y + 3, x, y + kpiH - 3);
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(item.label, x + 4, y + 6);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    doc.text(item.value, x + 4, y + 13.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(item.note, x + 4, y + 18.5);
  });

  y += kpiH + 9;

  // ── 4 Dimensions & Distribution (2-Column Section) ──
  const colGap = 10;
  const colW = (contentW - colGap) / 2;
  const rightColX = marginX + colW + colGap;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text("Rata-Rata 4 Dimensi Belajar", marginX, y);
  doc.text("Distribusi Kondisi Belajar", rightColX, y);
  y += 6;

  const dimensions = [
    { label: "Perhatian & Arah Pandang", value: stats.avgAttention },
    { label: "Postur & Ergonomi Duduk", value: stats.avgPosture },
    { label: "Keterlibatan Aktif", value: stats.avgEngagement },
    { label: "Kesiagaan & Energi", value: stats.avgAlertness },
  ];

  const validTotal = Math.max(1, stats.validSamples);
  const distributions: {
    label: string;
    count: number;
    pct: number;
    rgb: [number, number, number];
  }[] = [
    {
      label: "Fokus / Sangat Fokus (>=70)",
      count: stats.optimalCount,
      pct: Math.round((stats.optimalCount / validTotal) * 100),
      rgb: [5, 150, 105],
    },
    {
      label: "Cukup Fokus (50-69)",
      count: stats.moderateCount,
      pct: Math.round((stats.moderateCount / validTotal) * 100),
      rgb: [217, 119, 6],
    },
    {
      label: "Terdistraksi / Kelelahan (<50)",
      count: stats.lowCount,
      pct: Math.round((stats.lowCount / validTotal) * 100),
      rgb: [220, 38, 38],
    },
    {
      label: "Tidak Terdeteksi di Frame",
      count: stats.undetectedCount,
      pct:
        stats.totalSamples > 0
          ? Math.round((stats.undetectedCount / stats.totalSamples) * 100)
          : 0,
      rgb: [100, 116, 139],
    },
  ];

  const rowStartY = y;
  dimensions.forEach((dim, idx) => {
    const ry = rowStartY + idx * 10.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(dim.label, marginX, ry);

    doc.setFont("helvetica", "bold");
    doc.text(`${dim.value}%`, marginX + colW, ry, { align: "right" });

    doc.setFillColor(226, 232, 240);
    doc.roundedRect(marginX, ry + 2, colW, 2.6, 1.3, 1.3, "F");

    const fillW = Math.max(0, Math.min(colW, (dim.value / 100) * colW));
    if (fillW > 0) {
      const [r, g, b] = getScoreRgb(dim.value);
      doc.setFillColor(r, g, b);
      doc.roundedRect(marginX, ry + 2, fillW, 2.6, 1.3, 1.3, "F");
    }
  });

  distributions.forEach((dist, idx) => {
    const ry = rowStartY + idx * 10.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(dist.label, rightColX, ry);

    doc.setFont("helvetica", "bold");
    doc.text(`${dist.count} (${dist.pct}%)`, rightColX + colW, ry, {
      align: "right",
    });

    doc.setFillColor(226, 232, 240);
    doc.roundedRect(rightColX, ry + 2, colW, 2.6, 1.3, 1.3, "F");

    const fillW = Math.max(0, Math.min(colW, (dist.pct / 100) * colW));
    if (fillW > 0) {
      const [r, g, b] = dist.rgb;
      doc.setFillColor(r, g, b);
      doc.roundedRect(rightColX, ry + 2, fillW, 2.6, 1.3, 1.3, "F");
    }
  });

  y = rowStartY + dimensions.length * 10.5 + 6;

  // ── Strengths & Distractions (2-Column List) ──
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text("Kekuatan Belajar Dominan", marginX, y);
  doc.text("Pola Distraksi / Perlu Perbaikan", rightColX, y);
  y += 5.5;

  const listStartY = y;
  let leftY = listStartY;
  let rightY = listStartY;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  if (stats.topStrengths.length > 0) {
    stats.topStrengths.forEach(([label, count]) => {
      const lines = doc.splitTextToSize(`+ ${label} (${count}x)`, colW);
      doc.setTextColor(30, 41, 59);
      doc.text(lines, marginX, leftY);
      leftY += lines.length * 4.2 + 1.2;
    });
  } else {
    doc.setTextColor(100, 116, 139);
    doc.text("Belum ada indikator positif dominan.", marginX, leftY);
    leftY += 5;
  }

  if (stats.topDistractions.length > 0) {
    stats.topDistractions.forEach(([label, count]) => {
      const lines = doc.splitTextToSize(`! ${label} (${count}x)`, colW);
      doc.setTextColor(30, 41, 59);
      doc.text(lines, rightColX, rightY);
      rightY += lines.length * 4.2 + 1.2;
    });
  } else {
    doc.setTextColor(100, 116, 139);
    doc.text("Tidak ada pola distraksi berulang.", rightColX, rightY);
    rightY += 5;
  }

  y = Math.max(leftY, rightY) + 4;

  // ── Latest Recommendation Callout ──
  const latest = records[records.length - 1];
  if (latest?.recommendation) {
    const recLines = doc.splitTextToSize(latest.recommendation, contentW - 8);
    const boxH = recLines.length * 4.2 + 10;
    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(186, 230, 253);
    doc.roundedRect(marginX, y, contentW, boxH, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(3, 105, 161);
    doc.text("Rekomendasi Terakhir", marginX + 4, y + 5.2);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(recLines, marginX + 4, y + 10);

    y += boxH + 7;
  }

  // ── Detailed Chronological Log Table ──
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text("Rincian Log Pemantauan", marginX, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [
      [
        "Waktu",
        "Kategori",
        "Skor",
        "Perhatian",
        "Postur",
        "Aktif",
        "Aktivitas & Catatan",
      ],
    ],
    body: records.map((r) => [
      r.timeLabel,
      r.performanceLevel,
      String(r.overallScore ?? 0),
      `${r.metrics?.attentionScore ?? 0}%`,
      `${r.metrics?.postureScore ?? 0}%`,
      `${r.metrics?.engagementScore ?? 0}%`,
      (r.detectedActivity || "-") +
        ((r.distractionSignals || []).length > 0
          ? ` — Distraksi: ${(r.distractionSignals || []).join(", ")}`
          : ""),
    ]),
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [248, 250, 252],
      fontStyle: "bold",
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 18 },
      1: { cellWidth: 26, fontStyle: "bold" },
      2: { cellWidth: 12, halign: "right" },
      3: { cellWidth: 17, halign: "right" },
      4: { cellWidth: 14, halign: "right" },
      5: { cellWidth: 14, halign: "right" },
      6: { cellWidth: "auto" },
    },
    didParseCell(data) {
      if (data.section === "body" && data.column.index === 1) {
        const val = String(data.cell.raw || "");
        if (val === "Sangat Fokus" || val === "Fokus") {
          data.cell.styles.textColor = [4, 120, 87];
        } else if (val === "Cukup") {
          data.cell.styles.textColor = [180, 83, 9];
        } else if (val === "Terdistraksi" || val === "Kelelahan") {
          data.cell.styles.textColor = [185, 28, 28];
        } else {
          data.cell.styles.textColor = [100, 116, 139];
        }
      }
    },
  });

  // ── Page Footers ──
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `PantauBelajar — Laporan Performa Belajar Siswa`,
      marginX,
      pageHeight - 8,
    );
    doc.text(
      `Halaman ${i} dari ${pageCount}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: "right" },
    );
  }

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const filename = `laporan-performa-belajar-${stamp}.pdf`;
  doc.save(filename);
  return filename;
}
