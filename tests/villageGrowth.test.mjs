import assert from "node:assert/strict";
import test from "node:test";

import { DRILL_LEVEL_MAX, DRILL_SLOTS } from "../lib/drills.js";
import { FACILITY_IDS, PICKAXE_MAX, createMiningState } from "../lib/mining.js";
import {
  HOUSE_MAX,
  HOUSE_THRESHOLDS,
  houseCount,
  industryScore,
  nextHouseProgress,
} from "../lib/villageGrowth.js";

test("はじめは家が無い", () => {
  const state = createMiningState(1);
  assert.equal(industryScore(state), 0);
  assert.equal(houseCount(state), 0);
  assert.equal(nextHouseProgress(state), 0);
});

test("最初の施設で1軒目が建つ", () => {
  const state = { ...createMiningState(1), facilities: ["survey"] };
  assert.equal(houseCount(state), 1);
});

test("増産所は5段で頭打ち、ドリルは10段ごとに1と数える", () => {
  const base = createMiningState(1);
  assert.equal(industryScore({ ...base, refinery: 50 }), 5);
  const drills = Array.from({ length: DRILL_SLOTS }, (_, i) => (i === 0 ? 9 : 0));
  assert.equal(industryScore({ ...base, drillSlots: 1, drills }), 1);
  drills[1] = 1;
  assert.equal(industryScore({ ...base, drillSlots: 2, drills }), 3);
});

test("工業を全部進めると家が全部建つ", () => {
  const state = {
    ...createMiningState(1),
    facilities: [...FACILITY_IDS],
    pickaxe: PICKAXE_MAX,
    refinery: 5,
    drillSlots: DRILL_SLOTS,
    drills: Array.from({ length: DRILL_SLOTS }, () => DRILL_LEVEL_MAX),
  };
  assert.equal(industryScore(state), 31);
  assert.equal(houseCount(state), HOUSE_MAX);
  assert.equal(nextHouseProgress(state), null);
});

test("しきい値は増える一方で、最後の家は最大値までに届く", () => {
  for (let i = 1; i < HOUSE_THRESHOLDS.length; i++) {
    assert.ok(HOUSE_THRESHOLDS[i] > HOUSE_THRESHOLDS[i - 1]);
  }
  assert.ok(HOUSE_THRESHOLDS.at(-1) <= 31);
});

test("次の家までの進み具合は、しきい値の間で 0〜1", () => {
  // 1軒目（1）と2軒目（4）の間：施設1＋ツルハシ1＝2 → (2-1)/(4-1)
  const state = { ...createMiningState(1), facilities: ["survey"], pickaxe: 1 };
  assert.equal(houseCount(state), 1);
  assert.equal(nextHouseProgress(state), 1 / 3);
});
