import assert from "node:assert/strict";
import test from "node:test";

import { DISCOVERIES, discoveryMelody, discoveryOf } from "../lib/discovery.js";
import { RESOURCE_ORES, SPECIMENS } from "../lib/mining.js";

const items = [...RESOURCE_ORES, ...SPECIMENS];

test("初発見：すべての鉱石・宝石に演出があり、絵と色・ひとこと・節がそれぞれ違う", () => {
  assert.deepEqual(Object.keys(DISCOVERIES).sort(), items.map((x) => x.id).sort());
  const unique = (values) => assert.equal(new Set(values).size, items.length);
  unique(items.map((x) => `${DISCOVERIES[x.id].motif}${x.color}`));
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
});
