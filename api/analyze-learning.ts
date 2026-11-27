/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

interface VercelRequestLike {
  method?: string;
  body?: any;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (body: any) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

const DEFAULT_ANALYSIS_MODEL = "gemini-4-hydrogen";

const LEARNING_ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    studentDetected: {
      type: Type.BOOLEAN,
      description:
        "True jika minimal satu siswa atau orang terlihat jelas di dalam gambar, false jika tidak ada orang.",
    },
    detectedCount: {
      type: Type.INTEGER,
      description:
        "Jumlah siswa/orang yang terlihat di dalam gambar (0 jika tidak ada).",
    },
    overallScore: {
      type: Type.INTEGER,
      description:
        "Skor performa belajar keseluruhan dari 0 sampai 100. Harus 0 jika studentDetected false.",
    },
    performanceLevel: {
      type: Type.STRING,
      description:
        'Kategori performa belajar. Pilih persis salah satu dari: "Sangat Fokus", "Fokus", "Cukup", "Terdistraksi", "Kelelahan", atau "Tidak Terdeteksi".',
    },
    metrics: {
      type: Type.OBJECT,
      properties: {
        attentionScore: {
          type: Type.INTEGER,
          description:
            "Skor 0-100 untuk tingkat perhatian dan arah pandang ke materi/layar/buku.",
        },
        postureScore: {
          type: Type.INTEGER,
          description:
            "Skor 0-100 untuk postur duduk, posisi kepala, dan ergonomi belajar.",
        },
        engagementScore: {
          type: Type.INTEGER,
          description:
            "Skor 0-100 untuk keterlibatan aktif seperti mencatat, membaca, mengetik, atau menyimak aktif.",
        },
        alertnessScore: {
          type: Type.INTEGER,
          description:
            "Skor 0-100 untuk kesiagaan dan energi visual (tidak mengantuk, tidak lesu).",
        },
      },
      required: [
        "attentionScore",
        "postureScore",
        "engagementScore",
        "alertnessScore",
      ],
    },
    detectedActivity: {
      type: Type.STRING,
      description:
        "Ringkasan singkat (3-8 kata) aktivitas yang sedang dilakukan siswa dalam bahasa Indonesia.",
    },
    emotionalState: {
      type: Type.STRING,
      description:
        "Kondisi ekspresi atau emosi singkat (1-3 kata) dalam bahasa Indonesia.",
    },
    positiveSignals: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Daftar 0-3 indikator belajar positif yang benar-benar terlihat di gambar dalam bahasa Indonesia.",
    },
    distractionSignals: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Daftar 0-3 indikator distraksi, kelelahan, atau postur kurang ideal yang terlihat di gambar.",
    },
    recommendation: {
      type: Type.STRING,
      description:
        "Satu saran pedagogis atau ergonomis yang konkret, singkat, dan sopan dalam bahasa Indonesia (maksimal 2 kalimat).",
    },
  },
  required: [
    "studentDetected",
    "detectedCount",
    "overallScore",
    "performanceLevel",
    "metrics",
    "detectedActivity",
    "emotionalState",
    "positiveSignals",
    "distractionSignals",
    "recommendation",
  ],
};

function clampScore(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

const VALID_LEVELS = new Set([
  "Sangat Fokus",
  "Fokus",
  "Cukup",
  "Terdistraksi",
  "Kelelahan",
  "Tidak Terdeteksi",
]);

function normalizeAnalysisPayload(raw: any) {
  const studentDetected = Boolean(raw?.studentDetected);
  if (!studentDetected) {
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
      detectedActivity:
        typeof raw?.detectedActivity === "string" && raw.detectedActivity.trim()
          ? raw.detectedActivity.trim()
          : "Tidak ada siswa terdeteksi di frame",
      emotionalState: "Tidak Terdeteksi",
      positiveSignals: [],
      distractionSignals: [],
      recommendation:
        typeof raw?.recommendation === "string" && raw.recommendation.trim()
          ? raw.recommendation.trim()
          : "Pastikan siswa berada dalam jangkauan kamera dengan pencahayaan yang cukup.",
    };
  }

  const attentionScore = clampScore(raw?.metrics?.attentionScore);
  const postureScore = clampScore(raw?.metrics?.postureScore);
  const engagementScore = clampScore(raw?.metrics?.engagementScore);
  const alertnessScore = clampScore(raw?.metrics?.alertnessScore);
  const overallScore = clampScore(
    raw?.overallScore ??
      Math.round(
        attentionScore * 0.35 +
          engagementScore * 0.3 +
          alertnessScore * 0.2 +
          postureScore * 0.15,
      ),
  );

  let performanceLevel = String(raw?.performanceLevel || "");
  if (!VALID_LEVELS.has(performanceLevel)) {
    if (overallScore >= 85) performanceLevel = "Sangat Fokus";
    else if (overallScore >= 70) performanceLevel = "Fokus";
    else if (overallScore >= 50) performanceLevel = "Cukup";
    else if (alertnessScore < 45) performanceLevel = "Kelelahan";
    else performanceLevel = "Terdistraksi";
  }

  return {
    studentDetected: true,
    detectedCount: Math.max(1, Math.round(Number(raw?.detectedCount) || 1)),
    overallScore,
    performanceLevel,
    metrics: {
      attentionScore,
      postureScore,
      engagementScore,
      alertnessScore,
    },
    detectedActivity:
      typeof raw?.detectedActivity === "string" && raw.detectedActivity.trim()
        ? raw.detectedActivity.trim()
        : "Sedang belajar",
    emotionalState:
      typeof raw?.emotionalState === "string" && raw.emotionalState.trim()
        ? raw.emotionalState.trim()
        : "Netral",
    positiveSignals: Array.isArray(raw?.positiveSignals)
      ? raw.positiveSignals
          .filter((s: unknown) => typeof s === "string" && s.trim())
          .slice(0, 4)
      : [],
    distractionSignals: Array.isArray(raw?.distractionSignals)
      ? raw.distractionSignals
          .filter((s: unknown) => typeof s === "string" && s.trim())
          .slice(0, 4)
      : [],
    recommendation:
      typeof raw?.recommendation === "string" && raw.recommendation.trim()
        ? raw.recommendation.trim()
        : "Pertahankan posisi duduk nyaman dan fokus pada materi yang sedang dipelajari.",
  };
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.API_KEY ||
      ""
    ).trim();
    if (!apiKey) {
      return res.status(503).json({
        error:
          "GEMINI_API_KEY belum dikonfigurasi pada Environment Variables Vercel.",
      });
    }

    const body =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { imageBase64, mimeType, mode, studentLabel, subject } = body;

    if (
      typeof imageBase64 !== "string" ||
      imageBase64.length < 32 ||
      imageBase64.length > 10 * 1024 * 1024
    ) {
      return res
        .status(400)
        .json({ error: "Data gambar frame kamera tidak valid." });
    }

    const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const safeMimeType =
      typeof mimeType === "string" && allowedMimeTypes.has(mimeType)
        ? mimeType
        : "image/jpeg";

    const safeMode = mode === "classroom" ? "classroom" : "individual";
    const safeStudent =
      typeof studentLabel === "string" ? studentLabel.trim().slice(0, 80) : "";
    const safeSubject =
      typeof subject === "string" ? subject.trim().slice(0, 80) : "";

    const modeContext =
      safeMode === "classroom"
        ? "Mode pengamatan: Kelas / Kelompok (hitung seluruh siswa yang terlihat dan nilai performa belajar rata-rata kelompok)."
        : "Mode pengamatan: Individu (fokus pada satu siswa utama yang paling jelas di depan kamera).";

    const metaContextParts = [modeContext];
    if (safeStudent) metaContextParts.push(`Label siswa/kelas: ${safeStudent}.`);
    if (safeSubject) metaContextParts.push(`Mata pelajaran: ${safeSubject}.`);

    const systemInstruction = [
      "Anda adalah analis performa belajar siswa berbasis visi komputer untuk pendidikan.",
      "Tugas Anda adalah menilai secara objektif indikator visual performa belajar dari satu tangkapan frame kamera/layar dalam bahasa Indonesia.",
      "Evaluasi 4 dimensi utama: (1) Perhatian & arah pandang ke layar/buku/materi, (2) Postur duduk & ergonomi belajar, (3) Keterlibatan aktif seperti membaca/menulis/mencatat/menyimak, dan (4) Kesiagaan & energi (tidak mengantuk, tidak menopang dagu lesu, tidak memejamkan mata).",
      "Jika tidak ada manusia/siswa yang terlihat pada gambar (misalnya ruangan kosong, kursi kosong, atau objek lain), WAJIB set studentDetected=false, detectedCount=0, semua skor=0, dan performanceLevel='Tidak Terdeteksi'.",
      "Jangan mengarang hal yang tidak terlihat. Berikan observasi singkat, suportif, dan saran yang dapat langsung diterapkan siswa atau guru.",
    ].join(" ");

    const userPrompt = `Analisis performa belajar siswa pada gambar ini. ${metaContextParts.join(" ")} Kembalikan hasil strictly dalam format JSON sesuai skema.`;

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const response = await ai.models.generateContent({
      model: DEFAULT_ANALYSIS_MODEL,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMimeType,
              data: imageBase64,
            },
          },
          {
            text: userPrompt,
          },
        ],
      },
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: LEARNING_ANALYSIS_SCHEMA,
      },
    });

    const rawText = (response.text || "").trim();
    if (!rawText) {
      return res.status(502).json({
        error: "Model tidak mengembalikan hasil analisis. Coba lagi.",
      });
    }

    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const cleaned = rawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "");
      parsed = JSON.parse(cleaned);
    }

    return res.status(200).json(normalizeAnalysisPayload(parsed));
  } catch (error: any) {
    console.error("[Vercel /api/analyze-learning] error:", error);
    const status =
      typeof error?.status === "number" && error.status >= 400
        ? error.status
        : 500;
    return res.status(status).json({
      error:
        error?.message || "Gagal menganalisis frame kamera. Silakan coba lagi.",
    });
  }
}
