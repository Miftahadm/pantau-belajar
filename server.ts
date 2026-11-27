/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";

function createGenAI(apiKey: string, apiVersion?: string): GoogleGenAI {
  const opts: Record<string, any> = {
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
      ...(apiVersion ? { apiVersion } : {}),
    },
  };
  if (apiVersion) {
    opts.apiVersion = apiVersion;
  }
  return new GoogleGenAI(opts);
}

function isAllowedWsOrigin(req: any): boolean {
  const origin = req?.headers?.origin;
  if (!origin || typeof origin !== "string") return false;
  try {
    const parsed = new URL(origin);
    const h = parsed.hostname.toLowerCase();
    const appUrl = (process.env.APP_URL || "").trim();
    if (appUrl) {
      try {
        if (parsed.origin === new URL(appUrl).origin) return true;
      } catch {}
    }
    const xfh = String(req?.headers?.["x-forwarded-host"] || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (xfh && parsed.host.toLowerCase() === xfh) return true;
    const isCloudRun = Boolean(process.env.K_SERVICE || appUrl);
    if (!isCloudRun && (h === "localhost" || h === "127.0.0.1")) return true;
    if (!isCloudRun) {
      const hostHeader = String(req?.headers?.host || "")
        .split(",")[0]
        .trim()
        .toLowerCase();
      if (hostHeader && parsed.host.toLowerCase() === hostHeader) return true;
    }
    return (
      h === "ai.studio" ||
      h.endsWith(".ai.studio") ||
      h === "aistudio.google.com"
    );
  } catch {
    return false;
  }
}

class BoundedMap<K, V> extends Map<K, V> {
  maxEntries: number;
  constructor(maxEntries: number) {
    super();
    this.maxEntries = maxEntries;
  }
  set(key: K, value: V): this {
    if (this.has(key)) {
      this.delete(key);
    } else if (this.size >= this.maxEntries) {
      const oldest = this.keys().next().value;
      if (oldest !== undefined) this.delete(oldest);
    }
    return super.set(key, value);
  }
}

function stripHttpOptions(val: any): any {
  if (!val || typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map(stripHttpOptions);
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(val)) {
    if (
      k === "httpOptions" ||
      k === "http_options" ||
      k === "__proto__" ||
      k === "constructor" ||
      k === "prototype" ||
      k === "cachedContent" ||
      k === "cached_content" ||
      k === "fileSearch" ||
      k === "file_search" ||
      k === "corpora" ||
      k === "semanticRetriever" ||
      k === "semantic_retriever"
    )
      continue;
    if ((k === "fileData" || k === "file_data") && v && typeof v === "object") {
      const rawU = (v as any).fileUri ?? (v as any).file_uri;
      const u = typeof rawU === "string" ? rawU.trim() : "";
      if (!/^https:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(u))
        continue;
    }
    out[k] = stripHttpOptions(v);
  }
  return out;
}

const LIVE_MODEL_RE =
  /^(?!.*\.\.)(?:models\/)?(?:gemini-|lyria-)[a-zA-Z0-9._-]{1,64}$/;
function safeLiveModel(model: unknown, fallback: string): string {
  if (typeof model !== "string" || !model) return fallback;
  if (!LIVE_MODEL_RE.test(model)) throw new Error("Invalid model name.");
  return model;
}

const DEFAULT_ANALYSIS_MODEL = "gemini-4-hydrogen";

const MODEL_UPGRADES: Record<string, string> = {
  "gemini-2.5-flash": DEFAULT_ANALYSIS_MODEL,
  "gemini-2.5-flash-lite": DEFAULT_ANALYSIS_MODEL,
  "gemini-2.5-pro": DEFAULT_ANALYSIS_MODEL,
  "gemini-3-pro-preview": DEFAULT_ANALYSIS_MODEL,
  "gemini-2.0-flash": DEFAULT_ANALYSIS_MODEL,
  "gemini-2.0-flash-exp": DEFAULT_ANALYSIS_MODEL,
  "gemini-3.5-flash": DEFAULT_ANALYSIS_MODEL,
  "gemini-3-flash-preview": DEFAULT_ANALYSIS_MODEL,
};

const ALLOWED_MODEL_RE =
  /^(?!.*\.\.)(?:models\/)?(?:gemini-|imagen-|veo-|lyria-|learnlm-|text-embedding-|gemini-embedding-)[a-zA-Z0-9._-]+$/;

function resolveModel(model?: string): string {
  const candidate = !model
    ? DEFAULT_ANALYSIS_MODEL
    : MODEL_UPGRADES[model] || model;
  if (!ALLOWED_MODEL_RE.test(candidate)) {
    throw new Error(`Disallowed model: ${candidate}`);
  }
  return candidate;
}

function serializeGenerateContentResponse(r: any) {
  return {
    candidates: r?.candidates,
    promptFeedback: r?.promptFeedback,
    usageMetadata: r?.usageMetadata,
    modelVersion: r?.modelVersion,
    responseId: r?.responseId,
    text: r?.text,
    functionCalls: r?.functionCalls,
    data: r?.data,
    executableCode: r?.executableCode,
    codeExecutionResult: r?.codeExecutionResult,
  };
}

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
      description: "Jumlah siswa/orang yang terlihat di dalam gambar (0 jika tidak ada).",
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
        "Kondisi ekspresi atau emosi singkat (1-3 kata) dalam bahasa Indonesia, misal: 'Tenang & Fokus', 'Antusias', 'Bingung', 'Lelah', 'Tidak Terdeteksi'.",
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
        "Daftar 0-3 indikator distraksi, kelelahan, atau postur kurang ideal yang terlihat di gambar. Kosongkan jika tidak ada.",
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

const chats = new BoundedMap<string, any>(200);

function getClientKey(req: any): string {
  const raw = req?.headers?.["x-client-id"];
  if (typeof raw === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(raw.trim())) {
    return `cid:${raw.trim()}`;
  }
  const xffParts = String(req?.headers?.["x-forwarded-for"] || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const xff =
    xffParts.length >= 2 ? xffParts[xffParts.length - 2] : xffParts[0] || "";
  return `ip:${xff || req?.ip || req?.socket?.remoteAddress || "unknown"}`;
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 2);
  const server = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "25mb" }));
  app.use(express.urlencoded({ limit: "25mb", extended: true }));
  app.use((req, _res, next) => {
    if (req.body && typeof req.body === "object") {
      req.body = stripHttpOptions(req.body);
    }
    next();
  });

  for (const dir of ["examples", "assets", "public"]) {
    const dirPath = path.join(process.cwd(), dir);
    if (fs.existsSync(dirPath)) {
      app.use(`/${dir}`, express.static(dirPath));
    }
  }

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      hasKey: Boolean(process.env.GEMINI_API_KEY || process.env.API_KEY),
      model: DEFAULT_ANALYSIS_MODEL,
    });
  });

  // Dedicated endpoint for Student Learning Performance Detection
  app.post("/api/analyze-learning", async (req, res): Promise<any> => {
    try {
      const apiKey = (
        process.env.GEMINI_API_KEY ||
        process.env.API_KEY ||
        ""
      ).trim();
      if (!apiKey) {
        return res.status(503).json({
          error:
            "GEMINI_API_KEY belum dikonfigurasi. Silakan periksa panel Settings > Secrets.",
        });
      }

      const { imageBase64, mimeType, mode, studentLabel, subject } =
        req.body || {};

      if (
        typeof imageBase64 !== "string" ||
        imageBase64.length < 32 ||
        imageBase64.length > 15 * 1024 * 1024
      ) {
        return res
          .status(400)
          .json({ error: "Data gambar frame kamera tidak valid." });
      }

      const allowedMimeTypes = new Set([
        "image/jpeg",
        "image/png",
        "image/webp",
      ]);
      const safeMimeType =
        typeof mimeType === "string" && allowedMimeTypes.has(mimeType)
          ? mimeType
          : "image/jpeg";

      const safeMode = mode === "classroom" ? "classroom" : "individual";
      const safeStudent =
        typeof studentLabel === "string"
          ? studentLabel.trim().slice(0, 80)
          : "";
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

      const ai = createGenAI(apiKey);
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

      return res.json(normalizeAnalysisPayload(parsed));
    } catch (error: any) {
      console.error("[Backend] /api/analyze-learning error:", error);
      const status =
        typeof error?.status === "number" && error.status >= 400
          ? error.status
          : 500;
      return res.status(status).json({
        error:
          error?.message ||
          "Gagal menganalisis frame kamera. Silakan coba lagi.",
      });
    }
  });

  app.post("/api/generate-content", async (req, res): Promise<any> => {
    try {
      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error:
            "API key is not configured. Please add your GEMINI_API_KEY in Settings > Secrets.",
        });
      }
      const ai = createGenAI(apiKey);
      const params = { ...req.body, model: resolveModel(req.body?.model) };
      const response = await ai.models.generateContent(params);
      return res.json(serializeGenerateContentResponse(response));
    } catch (error: any) {
      console.error("[Backend] /api/generate-content error:", error);
      return res
        .status(500)
        .json({ error: error.message || "Failed to generate content." });
    }
  });

  app.post("/api/chat-message", async (req, res): Promise<any> => {
    try {
      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error:
            "API key is not configured. Please add your GEMINI_API_KEY in Settings > Secrets.",
        });
      }
      const { sessionId, model, config, history, message, msgConfig } =
        req.body || {};
      const ai = createGenAI(apiKey);
      const chatKey = sessionId
        ? `${getClientKey(req)}:${String(sessionId).slice(0, 128)}`
        : "";
      let chat = chatKey ? chats.get(chatKey) : undefined;
      if (!chat) {
        chat = ai.chats.create({
          model: resolveModel(model),
          config,
          history,
        });
        if (chatKey) chats.set(chatKey, chat);
      }
      const response = await chat.sendMessage({ message, config: msgConfig });
      return res.json(serializeGenerateContentResponse(response));
    } catch (error: any) {
      console.error("[Backend] /api/chat-message error:", error);
      return res
        .status(500)
        .json({ error: error.message || "Failed to send chat message." });
    }
  });

  // WebSocket Relay kept for compatibility if needed
  const wss = new WebSocketServer({
    server,
    path: "/api/live-ws",
    maxPayload: 16 * 1024 * 1024,
  });

  wss.on("connection", (ws: WebSocket, req: any) => {
    if (!isAllowedWsOrigin(req)) {
      ws.close(1008, "Origin not allowed");
      return;
    }
    let liveSession: any = null;
    const safeSend = (payload: any) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };
    ws.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString());
        if (msg.type === "connect_live") {
          const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
          if (!apiKey) {
            safeSend({
              type: "error",
              message: "GEMINI_API_KEY is not configured on the server.",
            });
            ws.close(1011, "Missing GEMINI_API_KEY");
            return;
          }
          const safeApiVersion =
            msg.apiVersion === "v1alpha" || msg.apiVersion === "v1beta"
              ? msg.apiVersion
              : undefined;
          const ai = createGenAI(apiKey, safeApiVersion);
          liveSession = await ai.live.connect({
            model: resolveModel(safeLiveModel(msg.model, "") || undefined),
            config: stripHttpOptions(msg.config),
            callbacks: {
              onopen: () => {},
              onmessage: (serverMsg: any) =>
                safeSend({ type: "message", data: serverMsg }),
              onerror: (err: any) =>
                safeSend({
                  type: "error",
                  message: err?.message || String(err),
                }),
              onclose: (ev: any) =>
                safeSend({
                  type: "close",
                  code: ev?.code || 1000,
                  reason: ev?.reason || "",
                }),
            },
          });
          safeSend({
            type: "connected",
            setupComplete: liveSession?.setupComplete || {},
          });
        } else if (liveSession && msg.type === "close") {
          liveSession.close();
        }
      } catch (err: any) {
        safeSend({ type: "error", message: err?.message || String(err) });
      }
    });
    ws.on("close", () => {
      try {
        if (liveSession) liveSession.close();
      } catch {}
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(["/server.cjs", "/server.cjs.map"], (_req: any, res: any) =>
      res.status(404).end(),
    );
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[Backend] Server running on http://localhost:${PORT}`);
  });
}

startServer();
