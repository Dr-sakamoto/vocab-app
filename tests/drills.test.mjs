import assert from "node:assert/strict";
import test from "node:test";

import {
  DRILL_MAX_HOURS,
  DRILL_STEPS,
  collectDrills,
  drillBlockedBy,
  drillLandCost,
  drillReport,
  drillRetainedRequired,
  drillStepCost,
  drillTotalLevel,
  openDrillSlot,
  pauseDrills,
  resumeDrills,
  upgradeDrill,
} from "../lib/drills.js";
import { AMOUNT_SCALE, createMiningState, normalizeMiningState } from "../lib/mining.js";

const HOUR = 3_600_000;

function rich(extra = {}) {
  const base = createMiningState(1);
  return {
    ...base,
    drillSlots: 3,
    resources: {
      coal: 100_000 * AMOUNT_SCALE,
      iron: 1_000_000 * AMOUNT_SCALE,
      copper: 1_000_000 * AMOUNT_SCALE,
      silver: 0,
      gold: 100_000 * AMOUNT_SCALE,
    },
    ...extra,
  };
}

test("費用：段が進むほど3%ずつ上がり、土地代は1.45倍ずつ", () => {
  assert.deepEqual(drillStepCost(1), { iron: 600 * AMOUNT_SCALE, copper: 240 * AMOUNT_SCALE });
  assert.ok(drillStepCost(100).iron > drillStepCost(50).iron);
  assert.deepEqual(drillLandCost(1), { gold: 400 * AMOUNT_SCALE });
  assert.ok(drillLandCost(10).gold > drillLandCost(9).gold);
  assert.equal(drillRetainedRequired(DRILL_STEPS), 1000);
});

test("枠の開放は金を払い、10枠で止まる", () => {
  const s = rich({ drillSlots: 0 });
  const opened = openDrillSlot(s);
  assert.equal(opened.drillSlots, 1);
  assert.equal(opened.resources.gold, 100_000 * AMOUNT_SCALE - 400 * AMOUNT_SCALE);
  assert.equal(openDrillSlot({ ...s, drillSlots: 10 }), null);
  assert.equal(openDrillSlot({ ...s, resources: { ...s.resources, gold: 400 * AMOUNT_SCALE - 1 } }), null);
});

test("建設・強化は定着語数のしきい値（10×n）で止まる", () => {
  const s = rich();
  assert.equal(drillBlockedBy(s, 0, 9), "retained");
  assert.equal(drillBlockedBy(s, 0, 10), "ok");
  assert.equal(drillBlockedBy(s, 5, 1000), "slot");
  const one = upgradeDrill(s, 0, 10, 1000);
  assert.equal(one.drills[0], 1);
  assert.equal(drillBlockedBy(one, 0, 19), "retained");
  assert.equal(drillBlockedBy(one, 0, 20), "ok");
  assert.equal(one.drillsAt, 1000, "最初の1台で数え始める");
});

test("Lvは10で止まり、費用が足りなければ進めない", () => {
  let s = rich();
  for (let i = 0; i < 10; i += 1) s = upgradeDrill(s, 0, 100000, 0);
  assert.equal(s.drills[0], 10);
  assert.equal(drillBlockedBy(s, 0, 100000), "max");
  const poor = rich({ resources: { coal: 0, iron: 0, copper: 0, silver: 0, gold: 0 } });
  assert.equal(drillBlockedBy(poor, 0, 100000), "cost");
  assert.equal(upgradeDrill(poor, 0, 100000, 0), null);
});

test("回収：時間×Lvの産出。石炭は産まず、使った分だけ減る", () => {
  let s = rich();
  s = upgradeDrill(s, 0, 100000, 0);
  s = { ...s, drillsAt: 1 }; // 0 は「まだ動かしていない」
  const now = 1 + 2 * HOUR;
  const report = drillReport(s, now);
  assert.equal(report.fuelNeed, 2 * 2 * AMOUNT_SCALE); // Lv1 × 2×AMOUNT_SCALE/時 × 2時間
  assert.equal(report.yields.coal, undefined);
  const before = s.resources;
  const after = collectDrills(s, now);
  assert.equal(after.resources.coal, before.coal - 2 * 2 * AMOUNT_SCALE);
  assert.ok(after.resources.iron > before.iron);
  assert.equal(after.drillsAt, now);
});

test("回収できる時間は上限まで。時計の巻き戻しは0時間", () => {
  let s = rich();
  s = { ...upgradeDrill(s, 0, 100000, 0), drillsAt: 1000 };
  assert.equal(drillReport(s, 1000 + 100 * HOUR).hours, DRILL_MAX_HOURS);
  assert.equal(drillReport(s, 500).hours, 0);
});

test("石炭が足りないと動く時間が縮む（罰は無い）。石炭が0なら止まるだけ", () => {
  let s = rich();
  s = { ...upgradeDrill(s, 0, 100000, 0), drillsAt: 1 };
  const now = 1 + 4 * HOUR; // 要る石炭 4 × 2 × AMOUNT_SCALE
  const half = { ...s, resources: { ...s.resources, coal: 4 * AMOUNT_SCALE } };
  assert.equal(drillReport(half, now).runRatio, 0.5);
  const none = { ...s, resources: { ...s.resources, coal: 0 } };
  const out = collectDrills(none, now);
  assert.equal(out.resources.iron, none.resources.iron);
  assert.equal(out.resources.coal, 0);
});

test("一時停止の間は時間が進まず、再開すると続きから", () => {
  let s = rich();
  s = { ...upgradeDrill(s, 0, 100000, 0), drillsAt: 1 };
  const paused = pauseDrills(s, 1 + HOUR);
  assert.equal(drillReport(paused, 1 + 50 * HOUR).hours, 1);
  assert.equal(collectDrills(paused, 1 + 50 * HOUR), paused);
  const resumed = resumeDrills(paused, 1 + 50 * HOUR);
  assert.equal(resumed.drillsPausedAt, 0);
  assert.equal(drillReport(resumed, 1 + 51 * HOUR).hours, 2);
});

test("保存値の復元：古い保存値は未開放、壊れた値は丸める", () => {
  const old = normalizeMiningState({ seed: 5 });
  assert.equal(old.drillSlots, 0);
  assert.equal(old.drills.length, 10);
  assert.equal(drillTotalLevel(old), 0);
  const odd = normalizeMiningState({ seed: 5, drillSlots: 99, drills: [99, -1, "x"], drillsAt: -5 });
  assert.equal(odd.drillSlots, 10);
  assert.deepEqual(odd.drills.slice(0, 3), [10, 0, 0]);
  assert.equal(odd.drillsAt, 0);
});

test("費用・産出・燃料は以前の値の AMOUNT_SCALE 倍（学習量に対する進み方を保つ）", () => {
  const near = (a, b) => Math.abs(a / b - 1) < 0.01;
  for (const n of [1, 50, 100]) {
    const factor = 1.03 ** (n - 1);
    assert.ok(near(drillStepCost(n).iron, 600 * factor * AMOUNT_SCALE), `鉄 ${n}段`);
    assert.ok(near(drillStepCost(n).copper, 240 * factor * AMOUNT_SCALE), `銅 ${n}段`);
  }
  for (const k of [1, 10]) assert.ok(near(drillLandCost(k).gold, 400 * 1.45 ** (k - 1) * AMOUNT_SCALE));
  let s = rich();
  s = { ...upgradeDrill(s, 0, 100000, 0), drillsAt: 1 };
  const report = drillReport(s, 1 + HOUR);
  const total = Object.values(report.yields).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 15 * AMOUNT_SCALE) <= 4, `Lv1・1時間の産出 ${total}`);
  assert.equal(report.fuelNeed, 2 * AMOUNT_SCALE);
});
