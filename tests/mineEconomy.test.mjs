import assert from "node:assert/strict";
import test from "node:test";

import {
  FACILITIES,
  PICKAXES,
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
  ORE_PICKAXE,
  blockAt,
  createMiningState,
  mineAt,
  normalizeMiningState,
  omenFor,
  peekAt,
  previewMine,
} from "../lib/mining.js";

// 鉱石の使い道（経済）。払えるときだけ建てられ、払った分だけ在庫が減る。
// まだ掘れない鉱石は「硬い岩盤」になり、少しの石炭だけ手に入る。

const rich = (state) => ({
  ...state,
  resources: { coal: 1e6, iron: 1e6, copper: 1e6, silver: 1e6, gold: 1e6 },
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
  state = { ...state, resources: { ...state.resources, coal: 600, iron: 300 } };
  const built = buildFacility(state, "survey");
  assert.ok(built);
  assert.equal(built.resources.coal, 600 - survey.cost.coal);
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

test("精錬所は何度でも上がり、1段ごとに下限が上がって費用が 1.6 倍になる", () => {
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

test("まだ掘れない鉱石は硬い岩盤になり、少しの石炭だけ手に入る", () => {
  const state = createMiningState(8);
  let blocked = 0;
  for (let d = 0; d < 400; d += 1) {
    const raw = peekAt(state, d, 0);
    const seen = previewMine(state, d, 0);
    if (raw.kind !== "resource") {
      assert.deepEqual(seen, raw);
      continue;
    }
    if (ORE_PICKAXE[raw.ore.id] === 0) {
      assert.deepEqual(seen, raw, "石のツルハシで掘れる鉱石はそのまま");
      continue;
    }
    blocked += 1;
    assert.equal(seen.ore.id, "coal");
    assert.equal(seen.blocked.ore.id, raw.ore.id);
    assert.equal(seen.blocked.pickaxe, ORE_PICKAXE[raw.ore.id]);
    assert.ok(seen.amount >= 1 && seen.amount <= Math.max(1, Math.round(raw.amount * 0.1)));
    assert.equal(seen.tier, "small", "岩盤は当たりの演出を出さない");
    assert.equal(omenFor(state, d), "none", "岩盤には予告を出さない");
    const dug = mineAt(state, d, 0);
    assert.equal(dug.state.resources.coal, seen.amount);
    assert.equal(dug.state.resources[raw.ore.id], 0);
  }
  assert.ok(blocked > 0);

  // 金剛のツルハシならすべて掘れる
  const top = { ...state, pickaxe: 3 };
  for (let d = 0; d < 200; d += 1) {
    const block = blockAt(top.seed, d);
    if (block.kind === "resource") assert.deepEqual(previewMine(top, d, 0), peekAt(top, d, 0));
  }
});

test("ツルハシ・施設・精錬所は保存値から復元される（壊れた値は捨てる）", () => {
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
  assert.equal(legacy.resources.coal, 5000, "貯めた在庫で建てられる");
});
