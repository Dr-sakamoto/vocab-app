import {
  isExtensionSyncConfigured,
  normalizeSyncCode,
  sanitizeWordStats,
  syncWordStats,
} from "@/lib/extensionSync";
import { preflightResponse, withCors } from "@/lib/cors";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

// -----------------------------------------------------
// YouTube 拡張機能の端末間同期（lib/extensionSync.ts）。
//
// 同期コードと、その端末の習得記録（wordStats）を受け取り、置き場の記録と
// 語ごとに合わせて保存し、合わせた結果を返す。端末はそれを手元の記録と
// もう一度合わせる。送るのも返すのも同じ1往復なので、取得と送信を分けない。
//
// 認証なしの公開エンドポイント。コードは約100ビットの乱数なので推測は
// 現実的でないが、乱用に備えて IP ごとに制限する。
// -----------------------------------------------------

const RATE_LIMIT = { limit: 20, windowMs: 60_000 };
/** 3,000語あまりの記録で 200KB 前後。余裕を見て 2MB まで */
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function getClientIp(req) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export function OPTIONS(req) {
  return preflightResponse(req.headers.get("origin"));
}

export async function POST(req) {
  return withCors(await sync(req), req.headers.get("origin"));
}

async function sync(req) {
  try {
    const { allowed, retryAfterMs } = checkRateLimit(`sync:${getClientIp(req)}`, RATE_LIMIT);
    if (!allowed) {
      return Response.json(
        { wordStats: null, error: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } },
      );
    }
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
      return Response.json({ wordStats: null, error: "TOO_LARGE" }, { status: 413 });
    }

    const body = await req.json().catch(() => null);
    const code = normalizeSyncCode(body?.code);
    const wordStats = sanitizeWordStats(body?.wordStats);
    if (!code || !wordStats) {
      return Response.json({ wordStats: null, error: "INVALID_REQUEST" }, { status: 400 });
    }
    if (!isExtensionSyncConfigured()) {
      return Response.json({ wordStats: null, error: "SYNC_NOT_CONFIGURED" }, { status: 503 });
    }

    const merged = await syncWordStats(code, wordStats);
    if (!merged) {
      return Response.json({ wordStats: null, error: "SYNC_UNAVAILABLE" }, { status: 502 });
    }
    return Response.json({ wordStats: merged });
  } catch (error) {
    console.error("sync request failed", error);
    return Response.json({ wordStats: null, error: "SYNC_FAILED" }, { status: 500 });
  }
}
