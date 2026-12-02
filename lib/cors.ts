// =====================================================
// 姉妹プロジェクトの YouTube 拡張機能（youtube-vocab-extension）から
// 採点・文脈訳の API を呼べるようにする CORS 設定。
//
// 拡張機能（Tampermonkey 版）は youtube.com のページの中で動くので、
// ブラウザから見た呼び出し元は https://www.youtube.com になる。
// iPhone の Safari（Tampermonkey などのユーザースクリプト）ではスマホ版の
// https://m.youtube.com になる。許可するのはこの2つの Origin だけ。API はもともと認証なしの公開
// エンドポイントで、レート制限で守っている（信頼境界は変わらない）。
// =====================================================

export const EXTENSION_ORIGINS: readonly string[] = ["https://www.youtube.com", "https://m.youtube.com"];

export function isAllowedOrigin(origin: string | null): boolean {
  return origin !== null && EXTENSION_ORIGINS.includes(origin);
}

/** 呼び出し元に応じた CORS ヘッダー。許可しない Origin には Vary だけ返す */
export function corsHeaders(origin: string | null): Record<string, string> {
  if (!isAllowedOrigin(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin as string,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/** 応答に CORS ヘッダーを足す */
export function withCors(response: Response, origin: string | null): Response {
  for (const [key, value] of Object.entries(corsHeaders(origin))) {
    response.headers.set(key, value);
  }
  return response;
}

/** プリフライト（OPTIONS）への応答 */
export function preflightResponse(origin: string | null): Response {
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}
