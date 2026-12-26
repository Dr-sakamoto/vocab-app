import assert from "node:assert/strict";
import test from "node:test";

import { DISCOVERIES, GEM_TIMING, ORE_TIMING, discoveryMelody, discoveryOf, discoveryTiming } from "../lib/discovery.js";
import { RESOURCE_ORES, SPECIMENS } from "../lib/mining.js";

const items = [...RESOURCE_ORES, ...SPECIMENS];

test("初発見：すべての鉱石・宝石にひとことがあり、ひとことと節がそれぞれ違う", () => {
  assert.deepEqual(Object.keys(DISCOVERIES).sort(), items.map((x) => x.id).sort());
  const unique = (values) => assert.equal(new Set(values).size, items.length);
  unique(items.map((x) => DISCOVERIES[x.id].line));
  unique(items.map((x) => discoveryMelody(x.id).join()));
  for (const x of items) {
    // 狭い画面でも石板の1行に収まる
    assert.ok(DISCOVERIES[x.id].line.length <= 15, DISCOVERIES[x.id].line);
    assert.ok(discoveryMelody(x.id).every((n) => n >= 0 && n <= 7));
  }
});

test("初発見：2個目以降は出さない", () => {
  const find = (isNew) => ({ kind: "specimen", specimen: SPECIMENS[0], isNew });
  assert.ok(discoveryOf(find(true)));
  assert.equal(discoveryOf(find(false)), null);
  assert.equal(discoveryTiming(find(false)), null);
});

test("初発見：開放は全体の前半に来て、2.1秒以内に終わる。資源は宝石より短い", () => {
  for (const t of [GEM_TIMING, ORE_TIMING]) {
    assert.ok(t.reveal < t.end * 0.3, "溜めは短く");
    assert.ok(t.reveal < t.settle && t.settle < t.end);
    assert.ok(t.end <= 2100);
  }
  assert.ok(ORE_TIMING.end < GEM_TIMING.end);
});
