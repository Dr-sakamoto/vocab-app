import assert from "node:assert/strict";
import test from "node:test";

import {
  AMOUNT_MAX,
  AMOUNT_VERSION,
  digAt,
  peekAt,
  reserveDepth,
  SPECIMENS,
  rollAmount,
  STRATA,
  addSwings,
  blockAt,
  createMiningState,
  digOne,
  normalizeMiningState,
  resolveSpecimen,
  unlockedStrata,
  REVERSAL_CHANCE,
  reversalAt,
  payoutOf,
} from "../lib/mining.js";

// 採掘は「抽選（坑道の中身）」と「射出（正解でツルハシの振りを積む）」を
// ずらしている。中身が答え方で変わらないことと、保留の積み・消化を固定する。

test("坑道の中身はシードと深さだけで決まる（先に抽選済み）", () => {
  for (let depth = 0; depth < 200; depth += 1) {
    assert.deepEqual(blockAt(42, depth), blockAt(42, depth));
  }
  const a = Array.from({ length: 50 }, (_, d) => JSON.stringify(blockAt(1, d)));
  const b = Array.from({ length: 50 }, (_, d) => JSON.stringify(blockAt(2, d)));
  assert.notDeepEqual(a, b, "シードが違えば坑道も違う");
});

test("正解で振りが保留に積まれ、掘るたびに1つ減って1ブロック進む", () => {
  let state = addSwings(createMiningState(7), 3);
  assert.equal(state.pendingSwings, 3);
  for (let i = 0; i < 3; i += 1) {
    const dug = digOne(state, 0);
    assert.ok(dug);
    state = dug.state;
  }
  assert.equal(state.pendingSwings, 0);
  assert.equal(state.depth, 3);
  assert.equal(digOne(state, 0), null, "保留が無ければ掘らない");
});

test("掘ったものは在庫に入る（資源は数、標本は種ごとの数）", () => {
  let state = addSwings(createMiningState(123), 500);
  let resources = 0;
  let specimens = 0;
  while (state.pendingSwings > 0) {
    const dug = digOne(state, 0);
    state = dug.state;
    if (dug.find.kind === "resource") resources += dug.find.amount;
    else specimens += 1;
  }
  const stocked = Object.values(state.resources).reduce((a, b) => a + b, 0);
  const owned = Object.values(state.specimens).reduce((a, b) => a + b, 0);
  assert.equal(stocked, resources);
  assert.equal(owned, specimens);
  assert.ok(specimens > 0 && specimens < 100, `標本はまれに出る: ${specimens}`);
});

test("深い地層の標本は定着語数で岩盤が割れるまで出ない", () => {
  assert.equal(unlockedStrata(0), 1);
  assert.equal(unlockedStrata(STRATA[1].retainedRequired), 2);
  assert.equal(unlockedStrata(1e9), STRATA.length);
  for (let i = 0; i < 100; i += 1) {
    const sp = resolveSpecimen(i / 100, 0, {});
    assert.equal(sp.stratum, 0);
  }
});

test("持っていない標本を優先し、全部持っていれば重複になる", () => {
  const surface = SPECIMENS.filter((sp) => sp.stratum === 0);
  const owned = Object.fromEntries(surface.slice(1).map((sp) => [sp.id, 1]));
  assert.equal(resolveSpecimen(0.99, 0, owned).id, surface[0].id);
  const all = Object.fromEntries(surface.map((sp) => [sp.id, 1]));
  assert.equal(resolveSpecimen(0.5, 0, all).stratum, 0);
});

test("保存値の復元は壊れた値を捨てる", () => {
  const restored = normalizeMiningState({
    seed: 5,
    depth: -3,
    pendingSwings: "x",
    resources: { iron: 4, bogus: 9 },
    specimens: { "gem-ruby": 2, nope: 1 },
    amountVersion: AMOUNT_VERSION,
  });
  assert.equal(restored.seed, 5);
  assert.equal(restored.depth, 0);
  assert.equal(restored.pendingSwings, 0);
  assert.equal(restored.resources.iron, 4);
  assert.deepEqual(restored.specimens, { "gem-ruby": 2 });
  assert.equal(typeof normalizeMiningState(null).seed, "number");
});

test("以前の標本鉱物は、同じ地層の宝石に引き継がれる（集めた数は減らない）", async () => {
  const { LEGACY_SPECIMEN_IDS } = await import("../lib/mining.js");
  assert.equal(LEGACY_SPECIMEN_IDS.length, SPECIMENS.length);
  assert.equal(new Set(LEGACY_SPECIMEN_IDS).size, SPECIMENS.length);
  const all = Object.fromEntries(LEGACY_SPECIMEN_IDS.map((id) => [id, 1]));
  const migrated = normalizeMiningState({ seed: 1, specimens: all });
  assert.deepEqual(migrated.specimens, Object.fromEntries(SPECIMENS.map((sp) => [sp.id, 1])));
  // もう一度読み込んでも増えず、移行の後に掘ったぶんと混ざっていても足し合わせる
  assert.deepEqual(normalizeMiningState(migrated).specimens, migrated.specimens);
  assert.deepEqual(
    normalizeMiningState({ seed: 1, specimens: { quartz: 2, "gem-crystal": 1 } }).specimens,
    { "gem-crystal": 3 },
  );
});

test("レア感：SR 以上は1割ほど、宝石は50問に1回ほど（ツルハシ最上段・上乗せなし）", async () => {
  const { findDisplayRank } = await import("../lib/rarity.js");
  const state = { ...createMiningState(31), pickaxe: 3 };
  const N = 30000;
  let gems = 0;
  let sr = 0;
  for (let d = 0; d < N; d += 1) {
    const find = peekAt(state, d, 0);
    if (find.kind === "specimen") gems += 1;
    if (findDisplayRank(find) >= 3) sr += 1;
  }
  assert.ok(Math.abs(gems / N - 0.02) < 0.004, `宝石 ${gems / N}`);
  assert.ok(sr / N > 0.08 && sr / N < 0.12, `SR以上 ${sr / N}`);
});

test("標本の id は重複しない", () => {
  const ids = SPECIMENS.map((sp) => sp.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("資源は1振りで1種類、数は 1〜9,999 の幅で振れ、初めての1回だけ isNew", () => {
  let state = addSwings(createMiningState(321), 400);
  const seen = new Set();
  const amounts = [];
  while (state.pendingSwings > 0) {
    const { state: next, find } = digOne(state, 0);
    if (find.kind === "resource") {
      assert.ok(find.amount >= 0 && find.amount <= AMOUNT_MAX, `${find.amount}`);
      amounts.push(find.amount);
      assert.equal(find.isNew, !seen.has(find.ore.id));
      seen.add(find.ore.id);
    }
    state = next;
  }
  // 中央値の付近に寄らず、両端まで出る
  assert.ok(Math.min(...amounts) < 100, `最小 ${Math.min(...amounts)}`);
  assert.ok(Math.max(...amounts) >= 5_000, `最大 ${Math.max(...amounts)}`);
});

test("強化で下限が上がると、同じ抽選値でも数が下限以上になる（上限は変わらない）", () => {
  assert.equal(rollAmount(0, 0), 1);
  assert.equal(rollAmount(0.9999, 0), AMOUNT_MAX);
  assert.ok(rollAmount(0, 2_000) >= 2_000 && rollAmount(0, 2_000) < 2_010);
  assert.equal(rollAmount(0.9999, 2_000), AMOUNT_MAX);
  for (let r = 0; r < 1; r += 0.01) {
    assert.ok(rollAmount(r, 2_000) >= rollAmount(r, 0));
  }
});

test("問題が出た瞬間に深さを割り当て、正解なら掘って手に入れ、不正解なら中身を見るだけ", () => {
  const start = createMiningState(55);
  const a = reserveDepth(start);
  const b = reserveDepth(a.state);
  assert.equal(a.depth, 0);
  assert.equal(b.depth, 1);
  assert.equal(b.state.depth, 2);

  // 不正解：中身は見えるが在庫は増えない
  const missed = peekAt(b.state, a.depth, 0);
  assert.deepEqual(b.state.resources, start.resources);
  // 正解：同じブロックを掘れば、見えていたものがそのまま手に入る
  const dug = digAt(b.state, a.depth, 0);
  assert.deepEqual(dug.find, missed);
  if (dug.find.kind === "resource") {
    assert.equal(dug.state.resources[dug.find.ore.id], dug.find.amount);
  }
});

test("苦手な語は数が上に寄る（幅は同じ）", () => {
  let normal = 0;
  let weak = 0;
  const state = createMiningState(9);
  for (let d = 0; d < 600; d += 1) {
    const n = peekAt(state, d, 0, false);
    const w = peekAt(state, d, 0, true);
    if (n.kind === "resource") normal += n.amount;
    if (w.kind === "resource") {
      weak += w.amount;
      assert.ok(w.amount <= AMOUNT_MAX);
    }
  }
  assert.ok(weak > normal, `苦手 ${weak} / 通常 ${normal}`);
});

test("配当表：段ごとの確率どおりに出て、MAX は 9,999 ちょうど", async () => {
  const { PAYOUT_TIERS, payoutOf } = await import("../lib/mining.js");
  const total = PAYOUT_TIERS.reduce((s, t) => s + t.chance, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
  const counts = {};
  const N = 100000;
  for (let i = 0; i < N; i += 1) {
    const { tier, base } = payoutOf(i / N);
    assert.ok(base >= tier.min && base <= tier.max, `${tier.id} ${base}`);
    counts[tier.id] = (counts[tier.id] ?? 0) + 1;
  }
  // 中は3行に分けてあるので、id ごとに確率を足して見る
  const chanceById = {};
  for (const tier of PAYOUT_TIERS) chanceById[tier.id] = (chanceById[tier.id] ?? 0) + tier.chance;
  for (const [id, chance] of Object.entries(chanceById)) {
    assert.ok(Math.abs(counts[id] / N - chance) < 0.001, id);
  }
  assert.equal(payoutOf(0.9999).base, AMOUNT_MAX);
  assert.equal(AMOUNT_MAX, 9_999);
  assert.equal(payoutOf(0).base, 1);
});

test("配当表：1〜9,999 の中で完結し、行の境目は離す", async () => {
  const { PAYOUT_TIERS } = await import("../lib/mining.js");
  assert.deepEqual(
    PAYOUT_TIERS.map((t) => [t.id, t.chance, t.min, t.max]),
    [
      ["small", 0.749, 1, 500],
      ["mid", 0.2, 1_000, 3_000],
      ["big", 0.04, 5_000, 7_500],
      ["huge", 0.01, 9_000, 9_000],
      ["max", 0.001, 9_999, 9_999],
    ],
  );
  for (const t of PAYOUT_TIERS) {
    assert.ok(t.min >= 1 && t.max <= AMOUNT_MAX, `${t.id} は 1〜9,999 に収まる`);
  }
  // 隣り合う行は重ならず、境目を 1.1 倍以上あける（上の段ほど 9,999 に詰まるので小さめ）
  for (let i = 1; i < PAYOUT_TIERS.length; i += 1) {
    const ratio = PAYOUT_TIERS[i].min / PAYOUT_TIERS[i - 1].max;
    assert.ok(ratio >= 1.1, `${PAYOUT_TIERS[i - 1].max} → ${PAYOUT_TIERS[i].min}（${ratio}倍）`);
  }
  // 先頭は普通
  assert.equal(PAYOUT_TIERS[0].id, "small");
});

test("AMOUNT_SCALE は新旧の1振りの期待値の比を丸めたもの", async () => {
  const { AMOUNT_SCALE, LEGACY_PAYOUT_TIERS, PAYOUT_TIERS, expectedPayout } = await import(
    "../lib/mining.js"
  );
  // 期待値の比は約 7.6。AMOUNT_SCALE（8）は丸めた倍率なので 6% までのずれは許す
  const ratio = expectedPayout(PAYOUT_TIERS) / expectedPayout(LEGACY_PAYOUT_TIERS);
  assert.ok(Math.abs(ratio / AMOUNT_SCALE - 1) < 0.06, `比 ${ratio}`);
  // 実際に掘った平均も期待値に近い
  const state = createMiningState(4242);
  let sum = 0;
  let n = 0;
  for (let d = 0; d < 40000; d += 1) {
    const f = peekAt(state, d, 0);
    if (f.kind !== "resource") continue;
    sum += f.amount;
    n += 1;
  }
  assert.ok(Math.abs(sum / n / expectedPayout() - 1) < 0.15, `平均 ${sum / n}`);
});

test("取り返せ：間違えた語と逃したものを覚え、正解すると外れる", async () => {
  const { markRevenge, clearRevenge, lostFindFor, REVENGE_LIMIT } = await import("../lib/mining.js");
  const small = { kind: "resource", ore: "coal", amount: 100, tier: "small" };
  const big = { kind: "resource", ore: "coal", amount: 6000, tier: "big" };
  let state = markRevenge(createMiningState(77), "apple", big);
  state = markRevenge(state, "apple", small);
  assert.deepEqual(state.revenge, ["apple"]);
  assert.deepEqual(lostFindFor(state, "apple"), big, "続けて外してもいいほうが残る");
  assert.deepEqual(normalizeMiningState(JSON.parse(JSON.stringify(state))), state, "保存して戻る");
  const cleared = clearRevenge(state, "apple");
  assert.deepEqual(cleared.revenge, []);
  assert.deepEqual(cleared.revengeFinds, {});
  for (let i = 0; i < REVENGE_LIMIT + 5; i += 1) state = markRevenge(state, `w${i}`, small);
  assert.equal(state.revenge.length, REVENGE_LIMIT);
  assert.equal(Object.keys(state.revengeFinds).length, REVENGE_LIMIT, "捨てた語の記録も消える");
  // 以前の保存値（逃したものの記録なし）・壊れた値
  const old = normalizeMiningState({ seed: 1, revenge: ["a", 3, "a"] });
  assert.deepEqual(old.revenge, ["a"]);
  assert.deepEqual(old.revengeFinds, {});
  const broken = { a: { kind: "resource", ore: "mud", amount: 5, tier: "small" }, b: small };
  assert.deepEqual(normalizeMiningState({ seed: 1, revenge: ["a"], revengeFinds: broken }).revengeFinds, {});
});

test("取り返せ：前に逃したものとブロックの中身の、いいほう1つが手に入る", async () => {
  const { lostFindOf, omenFor, emptyResources } = await import("../lib/mining.js");
  const state = { ...createMiningState(77), pickaxe: 3 };
  const gold = { kind: "resource", ore: "gold", amount: 9000, tier: "huge" };
  const worth = (f) => (f.kind === "specimen" ? Infinity : f.amount * f.ore.value);
  let reclaimed = 0;
  for (let d = 0; d < 300; d += 1) {
    const own = peekAt(state, d, 0);
    const find = peekAt(state, d, 0, false, gold);
    assert.equal(worth(find), Math.max(worth(own), 900_000));
    if (worth(own) < 900_000) {
      reclaimed += 1;
      const dug = digAt(state, d, 0, false, gold).state.resources;
      assert.deepEqual(dug, { ...emptyResources(), gold: 9000 }, "足し合わせず1つだけ");
    }
    // 標本を逃していれば標本が戻り、予告も虹色になる
    assert.equal(peekAt(state, d, 0, false, { kind: "specimen" }).kind, "specimen");
    assert.equal(omenFor(state, d, false, { kind: "specimen" }), "rainbow");
  }
  assert.ok(reclaimed > 200);

  // わざと間違えても得をしない：間違い→正解 ≦ 正解→正解
  let wrongFirst = 0;
  let bothRight = 0;
  for (let d = 0; d < 20000; d += 2) {
    const a = peekAt(state, d, 0);
    const b = peekAt(state, d + 1, 0);
    const c = peekAt(state, d + 1, 0, false, lostFindOf(a));
    if ([a, b].some((f) => f.kind === "specimen")) {
      assert.equal(c.kind, "specimen");
      continue;
    }
    assert.ok(worth(c) <= worth(a) + worth(b));
    wrongFirst += worth(c);
    bothRight += worth(a) + worth(b);
  }
  assert.ok(wrongFirst < bothRight);
});

test("資源鉱石のレア度は石炭・鉄★1〜金★4（★5 は宝石だけ）、価値の倍率は珍しいほど高い", async () => {
  const { RESOURCE_ORES, resourceValue, emptyResources } = await import("../lib/mining.js");
  assert.deepEqual(
    RESOURCE_ORES.map((ore) => ore.rarity),
    [1, 1, 2, 3, 4],
  );
  for (let i = 1; i < RESOURCE_ORES.length; i += 1) {
    assert.ok(RESOURCE_ORES[i].value > RESOURCE_ORES[i - 1].value);
  }
  const resources = { ...emptyResources(), coal: 10, gold: 2 };
  assert.equal(resourceValue(resources), 10 * 1 + 2 * 100);
});

test("天井：標本を手に入れないまま180振りに届いたブロックは標本が確定する", async () => {
  const { CEILING_SWINGS, swingsToCeiling } = await import("../lib/mining.js");
  // 標本が自然に出ないシードを探す手間を省くため、毎回資源だけ掘る（標本を手に入れない）
  let state = createMiningState(99);
  let forcedAt = -1;
  for (let i = 0; i < CEILING_SWINGS; i += 1) {
    const r = reserveDepth(state);
    state = r.state;
    if (r.bonus.ceiling) {
      forcedAt = i;
      const find = peekAt(state, r.depth, 0, false, null, r.bonus);
      assert.equal(find.kind, "specimen", "天井のブロックは標本");
    }
  }
  assert.equal(forcedAt, CEILING_SWINGS - 1, "180振り目で確定する");
  assert.equal(swingsToCeiling(state), 0);

  // 外しても数え直さない：次のブロックも確定のまま
  const again = reserveDepth(state);
  assert.equal(again.bonus.ceiling, true);

  // 手に入れたら0から数え直す
  const dug = digAt(again.state, again.depth, 0, false, null, again.bonus);
  assert.equal(dug.find.kind, "specimen");
  assert.equal(dug.state.sinceSpecimen, 0);
  assert.equal(swingsToCeiling(dug.state), CEILING_SWINGS);
  assert.equal(reserveDepth(dug.state).bonus.ceiling, undefined);
});

test("天井の数えは保存値から復元される", () => {
  assert.equal(normalizeMiningState({ seed: 1, sinceSpecimen: 12 }).sinceSpecimen, 12);
  assert.equal(normalizeMiningState({ seed: 1 }).sinceSpecimen, 0);
});

test("予告：虹色は確定、金色・光る・ヒビの信頼度は 90%・60%・30% 前後", async () => {
  const { omenAt, payoutOf } = await import("../lib/mining.js");
  const counts = { crack: [0, 0], glow: [0, 0], gold: [0, 0], rainbow: [0, 0], none: [0, 0] };
  const N = 400000;
  for (let d = 0; d < N; d += 1) {
    const omen = omenAt(5, d);
    const block = blockAt(5, d);
    const hit =
      block.kind === "specimen" ||
      ["big", "huge", "max"].includes(payoutOf(block.amountRoll).tier.id);
    counts[omen][hit ? 0 : 1] += 1;
    assert.equal(omen, omenAt(5, d), "予告は中身とシード・深さだけで決まる");
  }
  assert.equal(counts.rainbow[1], 0, "虹色は外れない");
  const rel = (o) => counts[o][0] / (counts[o][0] + counts[o][1]);
  assert.ok(Math.abs(rel("gold") - 0.9) < 0.04, `金色 ${rel("gold")}`);
  assert.ok(Math.abs(rel("glow") - 0.6) < 0.04, `光る ${rel("glow")}`);
  assert.ok(Math.abs(rel("crack") - 0.3) < 0.03, `ヒビ ${rel("crack")}`);
  assert.ok(counts.crack[1] > 0 && counts.glow[1] > 0, "ガセがある");
});

test("ステップアップ予告：決定的で、最後の段は omenAt と一致し、下から順に上がる", async () => {
  const { omenAt, omenSteps, omenStepsAt, OMEN_STEP_MS, OMEN_RAINBOW_MS } = await import(
    "../lib/mining.js"
  );
  const rank = { crack: 1, glow: 2, gold: 3, rainbow: 4 };
  const seen = { crack: 0, glow: 0, gold: 0, rainbow: 0, none: 0 };
  let climbed = 0;
  for (let d = 0; d < 60000; d += 1) {
    const final = omenAt(9, d);
    const steps = omenStepsAt(9, d);
    assert.deepEqual(steps, omenStepsAt(9, d), "シードと深さだけで決まる");
    assert.deepEqual(steps, omenSteps(9, d, final));
    seen[final] += 1;
    if (final === "none") {
      assert.equal(steps.length, 0, "予告なしなら何も出さない");
      continue;
    }
    assert.equal(steps.at(-1).omen, final, "止まる段は omenAt の結果");
    assert.equal(steps[0].atMs, 0, "最初の段は問題が出た瞬間");
    for (let i = 1; i < steps.length; i += 1) {
      assert.ok(rank[steps[i].omen] > rank[steps[i - 1].omen], "段は上がるだけ");
      const gap = steps[i].atMs - steps[i - 1].atMs;
      const span = steps[i].omen === "rainbow" ? OMEN_RAINBOW_MS : OMEN_STEP_MS;
      assert.ok(gap >= span.min && gap <= span.min + span.spread, `間 ${gap}`);
    }
    if (final === "rainbow") {
      assert.ok(steps.length >= 2, "虹色はいきなり出さない");
      assert.notEqual(steps.at(-2).omen, "gold", "虹色は金色を飛ばして跳ぶ");
    } else {
      // 途中の段は飛ばさない
      for (let i = 1; i < steps.length; i += 1) {
        assert.equal(rank[steps[i].omen], rank[steps[i - 1].omen] + 1);
      }
    }
    if (steps.length > 1) climbed += 1;
  }
  assert.ok(seen.gold > 0 && seen.rainbow > 0, "金色・虹色も出る");
  assert.ok(climbed > 0, "上がっていく予告がある");
});

test("ステップアップ予告：深さが違えば始まりや間がばらける", async () => {
  const { omenSteps } = await import("../lib/mining.js");
  const starts = new Set();
  const gaps = new Set();
  for (let d = 0; d < 500; d += 1) {
    const steps = omenSteps(4, d, "gold");
    starts.add(steps[0].omen);
    if (steps.length > 1) gaps.add(steps[1].atMs);
  }
  assert.deepEqual([...starts].sort(), ["crack", "glow", "gold"].sort());
  assert.ok(gaps.size > 50, "間は深さごとに変わる");
});

test("熱ゲージ：正解で1たまり減らない。満タンで突入抽選に入り、0から次の周へ", async () => {
  const { gainHeat, HEAT_MAX } = await import("../lib/mining.js");
  const small = { kind: "resource", ore: { id: "coal" }, amount: 10, tier: "small", isNew: false };
  let state = createMiningState(3);
  for (let i = 1; i < HEAT_MAX; i += 1) {
    const r = gainHeat(state, i, small);
    assert.equal(r.feverEvent, null);
    state = r.state;
    assert.equal(state.heat, i);
  }
  const full = gainHeat(state, 999, small);
  assert.ok(full.feverEvent === "enter" || full.feverEvent === "miss");
  assert.equal(full.state.heat, 0);

  // MAX を引いたときも突入抽選に入る
  const max = { ...small, tier: "max", amount: 999_999 };
  assert.notEqual(gainHeat(createMiningState(3), 1, max).feverEvent, null);
});

test("確変：突入抽選は 1/3 前後、確変中の10問は下限 +66,000、終わるたびに 65% 前後で継続", async () => {
  const {
    gainHeat,
    HEAT_MAX,
    FEVER_LENGTH,
    FEVER_FLOOR_BONUS,
  } = await import("../lib/mining.js");
  const small = { kind: "resource", ore: { id: "coal" }, amount: 10, tier: "small", isNew: false };
  let entered = 0;
  const N = 6000;
  for (let d = 0; d < N; d += 1) {
    const s = { ...createMiningState(17), heat: HEAT_MAX - 1 };
    if (gainHeat(s, d, small).feverEvent === "enter") entered += 1;
  }
  assert.ok(Math.abs(entered / N - 1 / 3) < 0.03, `突入率 ${entered / N}`);

  // 突入した状態から10問はすべて確変のブロック（下限 +66,000）
  let state = { ...createMiningState(17), feverLeft: FEVER_LENGTH, feverChain: 1 };
  for (let i = 0; i < FEVER_LENGTH; i += 1) {
    const r = reserveDepth(state);
    assert.equal(r.bonus.fever, true);
    const find = peekAt(r.state, r.depth, 0, false, null, r.bonus);
    if (find.kind === "resource") assert.ok(find.amount >= FEVER_FLOOR_BONUS);
    state = r.state;
  }
  assert.equal(state.feverLeft, 0);
  // 11問目が出た瞬間に継続抽選
  let continued = 0;
  for (let d = 0; d < N; d += 1) {
    const r = reserveDepth({ ...state, depth: d });
    if (r.feverEvent === "continue") {
      continued += 1;
      assert.equal(r.bonus.fever, true);
      assert.equal(r.state.feverChain, 2);
    } else {
      assert.equal(r.feverEvent, "end");
      assert.equal(r.bonus.fever, undefined);
      assert.equal(r.state.feverChain, 0);
    }
  }
  assert.ok(Math.abs(continued / N - 0.65) < 0.03, `継続率 ${continued / N}`);
});

// 逆転（後半昇格）：数え上げが3桁で止まりかけて「!?」のあと本当の段へ跳ね上がる。
// 中身（数）は変えず、見せ方だけを割り当ての時点で決めておく。

const PAYOUT_ROLL_BIG = 0.749 + 0.2 + 0.0001; // 大当たりの段のいちばん下

test("逆転はシードと深さで決まり、止まりかける数は普通の段（3桁）に収まる", () => {
  for (let depth = 0; depth < 300; depth += 1) {
    for (const tier of ["mid", "big", "huge", "max"]) {
      const a = reversalAt(7, depth, tier, 0);
      assert.equal(a, reversalAt(7, depth, tier, 0), "同じシード・深さなら同じ");
      if (a !== null) assert.ok(a >= 1 && a <= 500, `普通の幅: ${a}`);
    }
    assert.equal(reversalAt(7, depth, "small", 0), null, "普通の段は逆転しない");
  }
});

test("逆転の止まりかける数は、下限を上げても本当の数より小さい", () => {
  for (const floor of [0, 2_400, 4_000]) {
    for (let depth = 0; depth < 300; depth += 1) {
      const fake = reversalAt(3, depth, "big", floor);
      if (fake === null) continue;
      assert.ok(fake >= floor, "下限より下は見せない");
      assert.ok(fake < rollAmount(PAYOUT_ROLL_BIG, floor), "跳ね上がる先より小さい");
    }
  }
});

test("逆転の割合はおおむね REVERSAL_CHANCE に合う", () => {
  const n = 20000;
  let hits = 0;
  for (let depth = 0; depth < n; depth += 1) {
    if (reversalAt(11, depth, "big", 0) !== null) hits += 1;
  }
  assert.ok(Math.abs(hits / n - REVERSAL_CHANCE.big) < 0.02, `${hits / n}`);
  assert.equal(payoutOf(PAYOUT_ROLL_BIG).tier.id, "big");
});

test("peekAt と digAt は同じ逆転を返し、数そのものは変えない", () => {
  const state = createMiningState(5);
  let seen = 0;
  for (let depth = 0; depth < 2000; depth += 1) {
    const peek = peekAt(state, depth, 0);
    const dug = digAt(state, depth, 0).find;
    assert.deepEqual(peek, dug);
    if (peek.kind !== "resource") continue;
    const block = blockAt(state.seed, depth, false, {}, state.pickaxe);
    assert.equal(peek.amount, rollAmount(block.amountRoll, state.amountFloor));
    if (peek.fakeAmount !== undefined) {
      seen += 1;
      assert.notEqual(peek.tier, "small");
      assert.ok(peek.fakeAmount < peek.amount);
    }
  }
  assert.ok(seen > 0, "逆転が1度は出る");
});

// 数の幅を変えたときの移行。古い版の在庫と下限を、今の単位へ1回だけ掛け直す
// （何度読み込んでも二重に掛からない）。版 1（幅 0〜1000）は AMOUNT_SCALE 倍、
// 版 2（幅 0〜999,999）は AMOUNT_SCALE / 220 倍。

test("移行：版の印が無い保存値は、在庫と下限を AMOUNT_SCALE 倍に掛け直す", async () => {
  const { AMOUNT_SCALE, AMOUNT_VERSION } = await import("../lib/mining.js");
  const { REFINERY_FLOOR_STEP } = await import("../lib/mineEconomy.js");
  const legacy = {
    seed: 9,
    depth: 120,
    amountFloor: 30,
    refinery: 3,
    resources: { coal: 1234, iron: 500, copper: 0, silver: 7, gold: 1 },
    specimens: { "gem-ruby": 2 },
    sinceSpecimen: 12,
  };
  const migrated = normalizeMiningState(legacy);
  assert.equal(migrated.amountVersion, AMOUNT_VERSION);
  assert.deepEqual(migrated.resources, {
    coal: 1234 * AMOUNT_SCALE,
    iron: 500 * AMOUNT_SCALE,
    copper: 0,
    silver: 7 * AMOUNT_SCALE,
    gold: 1 * AMOUNT_SCALE,
  });
  assert.equal(migrated.amountFloor, 3 * REFINERY_FLOOR_STEP, "増産所3段ぶん");
  // 数ではないものはそのまま
  assert.equal(migrated.refinery, 3);
  assert.equal(migrated.depth, 120);
  assert.deepEqual(migrated.specimens, { "gem-ruby": 2 });
  assert.equal(migrated.sinceSpecimen, 12);
  // 版 1 と明示されていても同じ
  assert.deepEqual(normalizeMiningState({ ...legacy, amountVersion: 1 }), migrated);
});

test("移行：版 2（幅 0〜999,999）の在庫と下限は、今の単位（AMOUNT_SCALE / 220 倍）へ掛け直す", async () => {
  const { AMOUNT_SCALE, AMOUNT_SCALE_V2 } = await import("../lib/mining.js");
  const { REFINERY_FLOOR_STEP } = await import("../lib/mineEconomy.js");
  const v2 = {
    seed: 9,
    amountVersion: 2,
    refinery: 7,
    // 版 2 の下限は 1 段 2,200（10 × 220）
    amountFloor: 7 * 10 * AMOUNT_SCALE_V2,
    resources: { coal: 22_000, iron: 1_100_000, copper: 0, silver: 220, gold: 0 },
  };
  const migrated = normalizeMiningState(v2);
  assert.equal(migrated.amountVersion, AMOUNT_VERSION);
  assert.equal(migrated.resources.coal, Math.round((22_000 * AMOUNT_SCALE) / AMOUNT_SCALE_V2));
  assert.equal(migrated.resources.iron, Math.round((1_100_000 * AMOUNT_SCALE) / AMOUNT_SCALE_V2));
  assert.equal(migrated.resources.silver, AMOUNT_SCALE);
  assert.equal(migrated.resources.copper, 0);
  // 増産所の段と下限の対応は崩れない
  assert.equal(migrated.amountFloor, 7 * REFINERY_FLOOR_STEP);
  assert.deepEqual(normalizeMiningState(JSON.parse(JSON.stringify(migrated))), migrated, "二重に掛からない");
});

test("移行：版 3 は在庫をそのままに、下限だけを今の増産所の上げ幅に合わせる", async () => {
  const { REFINERY_FLOOR_MAX, REFINERY_FLOOR_STEP } = await import("../lib/mineEconomy.js");
  const v3 = (refinery) => ({ seed: 1, amountVersion: 3, refinery, amountFloor: refinery * 80, resources: { iron: 777 } });
  const m = normalizeMiningState(v3(5));
  assert.equal(m.amountFloor, 5 * REFINERY_FLOOR_STEP);
  assert.equal(m.refinery, 5);
  assert.equal(m.resources.iron, 777);
  assert.equal(normalizeMiningState(v3(30)).amountFloor, REFINERY_FLOOR_MAX);
  assert.deepEqual(normalizeMiningState(JSON.parse(JSON.stringify(m))), m, "二重に掛からない");
});

test("移行：何度読み込んでも（保存→読み込みを繰り返しても）二重に掛からない", () => {
  const legacy = { seed: 9, amountFloor: 30, resources: { coal: 1234 } };
  const once = normalizeMiningState(legacy);
  const twice = normalizeMiningState(JSON.parse(JSON.stringify(once)));
  const thrice = normalizeMiningState(normalizeMiningState(twice));
  assert.deepEqual(twice, once);
  assert.deepEqual(thrice, once);
});

test("移行：新しい坑道と今の版の保存値は掛け直さない", async () => {
  const { AMOUNT_VERSION } = await import("../lib/mining.js");
  assert.equal(createMiningState(1).amountVersion, AMOUNT_VERSION);
  const current = normalizeMiningState({ seed: 1, amountVersion: AMOUNT_VERSION, resources: { coal: 5 }, amountFloor: 2200 });
  assert.equal(current.resources.coal, 5);
  assert.equal(current.amountFloor, 2200);
  // 先の版（将来の版）を古い版として掛け直さない
  const future = normalizeMiningState({ seed: 1, amountVersion: AMOUNT_VERSION + 1, resources: { coal: 5 } });
  assert.equal(future.resources.coal, 5);
});

test("移行：増産所の段と下限の対応（段 × 上げ幅）は移行の前後で崩れない", async () => {
  const { REFINERY_FLOOR_STEP, REFINERY_FLOOR_MAX } = await import("../lib/mineEconomy.js");
  for (const refinery of [0, 1, 7, 50]) {
    const oldFloor = Math.min(500, refinery * 10);
    const migrated = normalizeMiningState({ seed: 1, refinery, amountFloor: oldFloor });
    assert.equal(migrated.amountFloor, Math.min(REFINERY_FLOOR_MAX, refinery * REFINERY_FLOOR_STEP));
  }
});

test("4択の正解で標本を掘れるかは深さだけで決まり、おおむね半分", async () => {
  const { choiceDigsSpecimen, CHOICE_SPECIMEN_CHANCE } = await import("../lib/mining.js");
  assert.equal(choiceDigsSpecimen(12345, 7), choiceDigsSpecimen(12345, 7));
  let hits = 0;
  for (let d = 0; d < 2000; d++) if (choiceDigsSpecimen(12345, d)) hits++;
  assert.ok(Math.abs(hits / 2000 - CHOICE_SPECIMEN_CHANCE) < 0.05);
});
