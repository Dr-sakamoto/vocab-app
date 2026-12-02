import assert from "node:assert/strict";
import test from "node:test";

import {
  hashSyncCode,
  mergeWordStats,
  normalizeSyncCode,
  sanitizeWordStats,
} from "../lib/extensionSync.ts";

// YouTube 拡張機能の端末間同期。合わせ方は拡張機能の src/lib/syncMerge.ts と同じでなければ
// ならない（端末とサーバーで結果が食い違うと、同期のたびに記録が行ったり来たりする）。

test("同期コードは区切り・小文字・読み違えやすい文字を揃える", () => {
  assert.equal(normalizeSyncCode("abcd-efgh-jkmn-pqrs-tvwx"), "ABCDEFGHJKMNPQRSTVWX");
  assert.equal(normalizeSyncCode("0O1I L234 5678 9ABC DEFG".replace(/ /g, "-")), "00111234" + "56789ABCDEFG");
  assert.equal(normalizeSyncCode("ABCD"), null);
  assert.equal(normalizeSyncCode("ABCD-EFGH-JKMN-PQRS-TVWU"), null); // U は使わない
  assert.equal(normalizeSyncCode(123), null);
});

test("DB にはコードそのものを置かない", () => {
  const hash = hashSyncCode("ABCDEFGHJKMNPQRSTVWX");
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hash, hashSyncCode("ABCDEFGHJKMNPQRSTVWX"));
});

test("形の崩れた語だけを捨てる", () => {
  const stats = sanitizeWordStats({
    "abandon:verb": { correct: 2, wrong: 1, lastAnswered: 1000, correctStreak: 2 },
    "bad:adj": { correct: -1, wrong: 0 },
    "str:noun": { correct: "2", wrong: 0 },
    "extra:noun": { correct: 1, wrong: 0, lastAnswered: "x", junk: true },
  });
  assert.deepEqual(stats, {
    "abandon:verb": { correct: 2, wrong: 1, lastAnswered: 1000, correctStreak: 2 },
    "extra:noun": { correct: 1, wrong: 0 },
  });
  assert.equal(sanitizeWordStats(null), null);
  assert.equal(sanitizeWordStats([]), null);
});

test("語ごとに最後に解答したのが新しいほうを残す", () => {
  const pc = {
    a: { correct: 5, wrong: 0, lastAnswered: 100 },
    b: { correct: 1, wrong: 0, lastAnswered: 300 },
  };
  const phone = {
    a: { correct: 1, wrong: 1, lastAnswered: 200, correctStreak: 0 },
    b: { correct: 9, wrong: 0, lastAnswered: 100 },
    c: { correct: 1, wrong: 0, lastAnswered: 50 },
  };
  assert.deepEqual(mergeWordStats(pc, phone), {
    a: phone.a,
    b: pc.b,
    c: phone.c,
  });
});

test("どちらから合わせても、何度合わせても同じ結果になる", () => {
  const x = {
    a: { correct: 2, wrong: 0 },
    b: { correct: 1, wrong: 0, lastAnswered: 10 },
  };
  const y = {
    a: { correct: 3, wrong: 0 },
    b: { correct: 2, wrong: 0, lastAnswered: 10 },
  };
  const xy = mergeWordStats(x, y);
  assert.deepEqual(xy, mergeWordStats(y, x));
  assert.deepEqual(mergeWordStats(xy, x), xy);
  assert.deepEqual(xy.a, y.a);
  assert.deepEqual(xy.b, y.b);
});
