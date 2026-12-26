import assert from "node:assert/strict";
import test from "node:test";

import {
  FACILITIES,
  PICKAXES,
  REFINERY_FLOOR_MAX,
  REFINERY_FLOOR_STEP,
  REFINERY_LEVEL_MAX,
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
  averageAmount,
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
  assert.equal(buildFacility(state, "survey", 1000), null, "足りなければ建たない");
  state = { ...state, resources: { ...state.resources, coal: survey.cost.coal + 160, iron: survey.cost.iron } };
  const built = buildFacility(state, "survey", 1000);
  assert.ok(built);
  assert.equal(built.resources.coal, 160);
  assert.equal(built.resources.iron, 0);
  assert.ok(hasFacility(built, "survey"));
  assert.equal(buildFacility(rich(built), "survey", 1000), null, "建設済みは建たない");
});

test("ツルハシは1段ずつ上がり、最上段の先は無い", () => {
  let state = rich(createMiningState(1));
  for (let level = 1; level < PICKAXES.length; level += 1) {
    assert.equal(nextPickaxe(state).name, PICKAXES[level].name);
    state = upgradePickaxe(state, 1000);
    assert.equal(state.pickaxe, level);
  }
  assert.equal(nextPickaxe(state), null);
  assert.equal(upgradePickaxe(state, 1000), null);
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
    const block = blockAt(8, d, false, {}, 0);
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
      const block = blockAt(3, d, false, {}, level);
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
    assert.equal(omenFor(state, d), omenAt(state.seed, d, false, {}, 1));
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

test("施設・ツルハシは鉱石が足りていても、定着語数に届くまで建たない", () => {
  const state = rich(createMiningState(1));
  for (const f of FACILITIES) {
    assert.ok(f.retained > 0);
    assert.equal(buildFacility(state, f.id, f.retained - 1), null, f.name);
    assert.ok(buildFacility(state, f.id, f.retained), f.name);
  }
  PICKAXES.slice(1).forEach((p, i) => {
    assert.ok(p.retained > PICKAXES[i].retained, "段が上がるほど多く要る");
    assert.equal(upgradePickaxe({ ...state, pickaxe: i }, p.retained - 1), null, p.name);
    assert.ok(upgradePickaxe({ ...state, pickaxe: i }, p.retained), p.name);
  });
});

test("増産所の効き目は1段で約4%、10段で頭打ちになり平均は1.4倍を超えない", () => {
  const base = averageAmount(0);
  assert.ok(Math.abs(averageAmount(REFINERY_FLOOR_STEP) / base - 1.04) < 0.01);
  let state = rich(createMiningState(1));
  for (let i = 0; i < REFINERY_LEVEL_MAX; i += 1) state = upgradeRefinery(rich(state));
  assert.equal(state.amountFloor, REFINERY_FLOOR_MAX);
  assert.equal(upgradeRefinery(rich(state)), null);
  assert.ok(averageAmount(state.amountFloor) / base < 1.4);
});
