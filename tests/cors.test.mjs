import { test } from "node:test";
import assert from "node:assert/strict";
import { corsHeaders, isAllowedOrigin, preflightResponse, withCors } from "../lib/cors.ts";

test("YouTube（拡張機能が動くページ。PC版とスマホ版）だけを許可する", () => {
  assert.equal(isAllowedOrigin("https://www.youtube.com"), true);
  assert.equal(isAllowedOrigin("https://m.youtube.com"), true);
  assert.equal(isAllowedOrigin("https://m.youtube.com.evil.example"), false);
  assert.equal(isAllowedOrigin("https://evil.example"), false);
  assert.equal(isAllowedOrigin("http://www.youtube.com"), false);
  assert.equal(isAllowedOrigin(null), false);
});

test("許可した Origin にはその Origin を返し、他には Vary だけ", () => {
  assert.equal(corsHeaders("https://www.youtube.com")["Access-Control-Allow-Origin"], "https://www.youtube.com");
  assert.deepEqual(corsHeaders("https://evil.example"), { Vary: "Origin" });
});

test("応答とプリフライトにヘッダーを付ける", () => {
  const res = withCors(Response.json({ ok: true }), "https://www.youtube.com");
  assert.equal(res.headers.get("access-control-allow-origin"), "https://www.youtube.com");
  const pre = preflightResponse("https://www.youtube.com");
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get("access-control-allow-methods"), /POST/);
  assert.equal(withCors(Response.json({}), null).headers.get("access-control-allow-origin"), null);
});
