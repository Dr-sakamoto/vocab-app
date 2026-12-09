import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_ECONOMY, normalizeEconomy } from "../lib/economySettings.js";

test("施設・経済は既定でオン。壊れた保存値もオンに倒し、明示的な false だけがオフ", () => {
  assert.deepEqual(DEFAULT_ECONOMY, { enabled: true });
  assert.deepEqual(normalizeEconomy(null), DEFAULT_ECONOMY);
  assert.deepEqual(normalizeEconomy("x"), DEFAULT_ECONOMY);
  assert.deepEqual(normalizeEconomy({ enabled: "no" }), DEFAULT_ECONOMY);
  assert.deepEqual(normalizeEconomy({ enabled: false }), { enabled: false });
  assert.deepEqual(normalizeEconomy({ enabled: true }), { enabled: true });
});
