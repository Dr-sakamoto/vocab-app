import assert from "node:assert/strict";
import test from "node:test";

import {
  FACILITIES,
  PICKAXES,
  REFINERY_BASE_COST,
  REFINERY_FLOOR_MAX,
  REFINERY_FLOOR_STEP,
  buildFacility,
  canAfford,
  costProgress,
  hasFacility,
  nextPickaxe,
  refineryCost,
  upgradePickaxe,
  upgradeRefinery,
} from "../lib/mineEconomy.js";
import {
  AMOUNT_SCALE,
  ORE_PICKAXE,
  blockAt,
  createMiningState,
  minableOres,
  normalizeMiningState,
  omenAt,
  omenFor,
  peekAt,
} from "../lib/mining.js";

// 鉱石の使い道（経済）。払えるときだけ建てられ、払った分だけ在庫が減る。
// ツルハシが弱いうちは、掘れる鉱石（石炭・鉄など）だけが出る。

const rich = (state) => ({
  ...state,
  resources: { coal: 1e9, iron: 1e9, copper: 1e9, silver: 1e9, gold: 1e9 },
});

test("新しい坑道は石のツルハシで、施設は何も建っていない", () => {
  const state = createMiningState(1);
  assert.equal(state.pickaxe, 0);
  assert.deepEqual(state.facilities, []);
  assert.equal(state.refinery, 0);
  for (const f of FACILITIES) assert.equal(hasFacility(state, f.id), false);
});

test("施設は費用が足りるときだけ建ち、払った分だけ在庫が減る。二度は建たない", () => {
  const survey = FACILITIES.find((f) => f.id === "survey");
  let state = createMiningState(1);
  assert.equal(buildFacility(state, "survey"), null, "足りなければ建たない");
  state = { ...state, resources: { ...state.resources, coal: 520 * AMOUNT_SCALE, iron: 300 * AMOUNT_SCALE } };
  const built = buildFacility(state, "survey");
  assert.ok(built);
  assert.equal(built.resources.coal, 520 * AMOUNT_SCALE - survey.cost.coal);
  assert.equal(built.resources.iron, 0);
  assert.ok(hasFacility(built, "survey"));
  assert.equal(buildFacility(rich(built), "survey"), null, "建設済みは建たない");
});

test("ツルハシは1段ずつ上がり、最上段の先は無い", () => {
  let state = rich(createMiningState(1));
  for (let level = 1; level < PICKAXES.length; level += 1) {
    assert.equal(nextPickaxe(state).name, PICKAXES[level].name);
    state = upgradePickaxe(state);
    assert.equal(state.pickaxe, level);
  }
  assert.equal(nextPickaxe(state), null);
  assert.equal(upgradePickaxe(state), null);
});

test("増産所は何度でも上がり、1段ごとに下限が上がって費用が 1.6 倍になる", () => {
  let state = rich(createMiningState(1));
  const c0 = refineryCost(0);
  const c1 = refineryCost(1);
  assert.ok(Math.abs(c1.coal / c0.coal - 1.6) < 0.02);
  state = upgradeRefinery(state);
  state = upgradeRefinery(state);
  assert.equal(state.refinery, 2);
  assert.equal(state.amountFloor, REFINERY_FLOOR_STEP * 2);
});

test("費用の貯まり具合は足りている分だけを数える（0〜1）", () => {
  const cost = { coal: 100, iron: 100 };
  assert.equal(costProgress({ coal: 0, iron: 0, copper: 0, silver: 0, gold: 0 }, cost), 0);
  assert.equal(costProgress({ coal: 500, iron: 50, copper: 0, silver: 0, gold: 0 }, cost), 0.75);
  assert.equal(canAfford({ coal: 500, iron: 50, copper: 0, silver: 0, gold: 0 }, cost), false);
  assert.equal(costProgress({ coal: 100, iron: 100, copper: 0, silver: 0, gold: 0 }, cost), 1);
});

test("ツルハシが弱いと、掘れる鉱石だけが出る（石：石炭・鉄だけ）", () => {
  const ids = new Set();
  for (let d = 0; d < 600; d += 1) {
    const block = blockAt(8, d, false, false, {}, 0);
    if (block.kind !== "resource") continue;
    assert.ok(ORE_PICKAXE[block.ore.id] <= 0, "石のツルハシで掘れない鉱石は出ない");
    ids.add(block.ore.id);
    // 出たものはそのまま手に入る（岩盤にはならない）
    const state = createMiningState(8);
    assert.equal(peekAt(state, d, 0).ore.id, block.ore.id);
  }
  assert.deepEqual([...ids].sort(), ["coal", "iron"]);
});

test("ツルハシを強くすると掘れる鉱石が増え、金剛ならすべて出る", () => {
  for (let level = 0; level < PICKAXES.length; level += 1) {
    const allowed = new Set(minableOres(level).map((o) => o.id));
    const seen = new Set();
    for (let d = 0; d < 4000; d += 1) {
      const block = blockAt(3, d, false, false, {}, level);
      if (block.kind !== "resource") continue;
      assert.ok(allowed.has(block.ore.id));
      seen.add(block.ore.id);
    }
    assert.equal(seen.size, allowed.size, `段${level}で掘れる鉱石がすべて出る`);
  }
  assert.equal(minableOres(3).length, 5);
});

test("予告もツルハシに合わせた中身から決まる", () => {
  const state = { ...createMiningState(8), pickaxe: 1 };
  for (let d = 0; d < 200; d += 1) {
    assert.equal(omenFor(state, d), omenAt(state.seed, d, false, false, {}, 1));
  }
});

test("ツルハシ・施設・増産所は保存値から復元される（壊れた値は捨てる）", () => {
  const restored = normalizeMiningState({
    seed: 1,
    pickaxe: 9,
    facilities: ["survey", "bogus", 3],
    refinery: 2,
  });
  assert.equal(restored.pickaxe, 3);
  assert.deepEqual(restored.facilities, ["survey"]);
  assert.equal(restored.refinery, 2);
  const legacy = normalizeMiningState({ seed: 1, resources: { coal: 5000 } });
  assert.equal(legacy.pickaxe, 0);
  assert.deepEqual(legacy.facilities, [], "既存の利用者も建設済みにはしない");
  assert.equal(legacy.resources.coal, 5000 * AMOUNT_SCALE, "貯めた在庫で建てられる（今の単位に掛け直す）");
});

test("費用と下限の上げ幅は以前の値の AMOUNT_SCALE 倍（学習量に対する進み方を保つ）", () => {
  const old = {
    pickaxes: [{}, { iron: 3000, coal: 2000 }, { iron: 8000, copper: 3000, coal: 5000 }, { silver: 3000, copper: 8000, iron: 15000 }],
    facilities: { survey: { coal: 500, iron: 300 }, dressing: { coal: 1500, iron: 1000 }, prospect: { iron: 2000, copper: 500 } },
  };
  const scaled = (cost) => Object.fromEntries(Object.entries(cost).map(([id, n]) => [id, n * AMOUNT_SCALE]));
  PICKAXES.forEach((p, i) => assert.deepEqual(p.cost, scaled(old.pickaxes[i]), p.name));
  for (const f of FACILITIES) assert.deepEqual(f.cost, scaled(old.facilities[f.id]), f.name);
  assert.deepEqual(REFINERY_BASE_COST, scaled({ coal: 1000, iron: 800 }));
  assert.equal(REFINERY_FLOOR_STEP, 10 * AMOUNT_SCALE);
  assert.equal(REFINERY_FLOOR_MAX, 500 * AMOUNT_SCALE);
});
