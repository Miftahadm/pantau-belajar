/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (body: any) => void;
}

export default function handler(_req: unknown, res: VercelResponseLike) {
  res.status(200).json({
    status: "ok",
    platform: "vercel",
    hasKey: Boolean(process.env.GEMINI_API_KEY || process.env.API_KEY),
    model: "gemini-4-hydrogen",
  });
}
