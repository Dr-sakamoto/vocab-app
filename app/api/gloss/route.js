import { glossWithAi, isContextGlossConfigured, parseGlossRequest } from "@/lib/contextGloss";
import { preflightResponse, withCors } from "@/lib/cors";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

// -----------------------------------------------------
// 字幕の文脈に合わせた訳語（YouTube 拡張機能用、lib/contextGloss.ts）。
//
// 認証なしの公開エンドポイント。AI の従量課金を守るため IP ごとに制限する。
// 1リクエストは最大30行。動画1本（10分で150行前後）を数回に分けて送ってくる想定。
// 字幕の本文はその場で訳すためだけに使い、保存もログ出力もしない。
// -----------------------------------------------------

const RATE_LIMIT = { limit: 30, windowMs: 60_000 };

function getClientIp(req) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export function OPTIONS(req) {
  return preflightResponse(req.headers.get("origin"));
}

export async function POST(req) {
  return withCors(await gloss(req), req.headers.get("origin"));
}

async function gloss(req) {
  try {
    const { allowed, retryAfterMs } = checkRateLimit(`gloss:${getClientIp(req)}`, RATE_LIMIT);
    if (!allowed) {
      return Response.json(
        { glosses: null, error: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }

    const lines = parseGlossRequest(await req.json().catch(() => null));
    if (!lines) {
      return Response.json({ glosses: null, error: "INVALID_REQUEST" }, { status: 400 });
    }
    if (!isContextGlossConfigured()) {
      return Response.json({ glosses: null, error: "AI_NOT_CONFIGURED" }, { status: 503 });
    }

    const glosses = await glossWithAi(lines);
    if (!glosses) {
      return Response.json({ glosses: null, error: "AI_UNAVAILABLE" }, { status: 502 });
    }
    return Response.json({ glosses });
  } catch (error) {
    console.error("gloss request failed", error);
    return Response.json({ glosses: null, error: "GLOSS_FAILED" }, { status: 500 });
  }
}
