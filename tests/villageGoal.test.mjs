import assert from "node:assert/strict";
import test from "node:test";

import { DRILL_LEVEL_MAX, DRILL_MAX_HOURS, DRILL_SLOTS } from "../lib/drills.js";
import { FACILITY_IDS, PICKAXE_MAX, createMiningState } from "../lib/mining.js";
import { drillsFullAt, nextVillageGoal, villageHasNews } from "../lib/villageGoal.js";

const HOUR = 3_600_000;
const EMPTY = { coal: 0, iron: 0, copper: 0, silver: 0, gold: 0 };
const RICH = { coal: 9e9, iron: 9e9, copper: 9e9, silver: 9e9, gold: 9e9 };

/** 施設を全部建て、ツルハシを最上段まで上げた状態 */
function endgame(extra = {}) {
  return {
    ...createMiningState(1),
    pickaxe: PICKAXE_MAX,
    facilities: [...FACILITY_IDS],
    resources: { ...EMPTY },
    ...extra,
  };
}

test("ツルハシが残っていれば、次の目標はツルハシ", () => {
  const goal = nextVillageGoal(createMiningState(1), 0);
  assert.equal(goal.kind, "pickaxe");
  assert.equal(goal.level, 1);
  assert.equal(goal.progress, 0);
});

test("ツルハシが最上段になったら、目標はドリルの土地へ続く（集落の話が消えない）", () => {
  const goal = nextVillageGoal(endgame(), 1000);
  assert.equal(goal.kind, "drillLand");
  assert.equal(goal.progress, 0);
});

test("開いた枠に空きがあれば、目標はドリルの建設・強化", () => {
  const built = nextVillageGoal(endgame({ drillSlots: 1 }), 1000);
  assert.equal(built.kind, "drill");
  assert.equal(built.step, 1);
  assert.equal(built.name, "ドリルの建設");
  const drills = Array.from({ length: DRILL_SLOTS }, (_, i) => (i === 0 ? 3 : 0));
  const upgrade = nextVillageGoal(endgame({ drillSlots: 1, drills }), 1000);
  assert.equal(upgrade.step, 4);
  assert.equal(upgrade.name, "ドリルの強化");
});

test("開いた枠が全部最大Lvなら、次の土地が目標", () => {
  const drills = Array.from({ length: DRILL_SLOTS }, (_, i) => (i === 0 ? DRILL_LEVEL_MAX : 0));
  assert.equal(nextVillageGoal(endgame({ drillSlots: 1, drills }), 1000).kind, "drillLand");
});

test("全部済んだら目標は無い", () => {
  const drills = Array.from({ length: DRILL_SLOTS }, () => DRILL_LEVEL_MAX);
  assert.equal(nextVillageGoal(endgame({ drillSlots: DRILL_SLOTS, drills }), 1000), null);
});

test("建てられる物が無ければ点は付かない", () => {
  assert.equal(villageHasNews(endgame(), 0), false);
});

test("施設・ツルハシが建てられれば点が付く（定着語数が足りなければ付かない）", () => {
  const state = { ...createMiningState(1), resources: { ...EMPTY, coal: 9e9, iron: 9e9 } };
  assert.equal(villageHasNews(state, 0), false);
  assert.equal(villageHasNews(state, 1000), true);
});

test("鉱石が足りていても、定着語数が足りなければ目標は100%にならない", () => {
  const state = { ...createMiningState(1), resources: { ...RICH } };
  assert.equal(nextVillageGoal(state, 10).progress, 0.25);
  assert.equal(nextVillageGoal(state, 40).progress, 1);
});

test("増産所だけが強化できても点は付かない（いつも付きっぱなしになるため）", () => {
  // 土地代の金だけ無い。増産所の石炭・鉄は足りている
  const state = endgame({ drillSlots: DRILL_SLOTS, resources: { ...RICH, gold: 0 } });
  state.drills = Array.from({ length: DRILL_SLOTS }, () => DRILL_LEVEL_MAX);
  assert.equal(villageHasNews(state, 1000), false);
});

test("ドリルの土地が買えれば点が付く", () => {
  assert.equal(villageHasNews(endgame({ resources: { ...EMPTY, gold: 9e9 } }), 0), true);
});

test("ドリルは定着語数が足りないと点にならない", () => {
  const state = endgame({ drillSlots: 1, resources: { ...EMPTY, iron: 9e9, copper: 9e9 } });
  assert.equal(villageHasNews(state, 9), false);
  assert.equal(villageHasNews(state, 10), true);
});

test("回収が上限までたまる時刻", () => {
  const drills = Array.from({ length: DRILL_SLOTS }, (_, i) => (i === 0 ? 1 : 0));
  const running = endgame({ drillSlots: 1, drills, drillsAt: 1000, resources: { ...EMPTY, coal: 1 } });
  assert.equal(drillsFullAt(running), 1000 + DRILL_MAX_HOURS * HOUR);
  // ドリルが無い・止まっている・石炭が無いときは数えない
  assert.equal(drillsFullAt(endgame()), null);
  assert.equal(drillsFullAt({ ...running, drillsPausedAt: 2000 }), null);
  assert.equal(drillsFullAt({ ...running, resources: { ...EMPTY } }), null);
});
