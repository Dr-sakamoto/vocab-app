import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_PACHINKO, normalizePachinko } from "../lib/pachinkoSettings.js";
import { CEILING_SWINGS, createMiningState, reserveDepth } from "../lib/mining.js";

test("パチンコ演出の設定は既定ですべてオフ。壊れた保存値もオフに倒す", () => {
  assert.deepEqual(DEFAULT_PACHINKO, { omen: false, fever: false, ceiling: false });
  assert.deepEqual(normalizePachinko(null), DEFAULT_PACHINKO);
  assert.deepEqual(normalizePachinko("x"), DEFAULT_PACHINKO);
  assert.deepEqual(normalizePachinko({ omen: "yes", fever: 1 }), DEFAULT_PACHINKO);
  assert.deepEqual(normalizePachinko({ omen: true, fever: false, ceiling: true }), {
    omen: true,
    fever: false,
    ceiling: true,
  });
});

test("天井を切ると、180振りに届いても標本は確定しない", () => {
  let state = createMiningState(99);
  for (let i = 0; i < CEILING_SWINGS + 5; i += 1) {
    const r = reserveDepth(state, { ceiling: false });
    assert.notEqual(r.bonus.ceiling, true);
    state = r.state;
  }
});

test("確変を切ると、途中の確変も終わって上乗せが付かない", () => {
  const state = { ...createMiningState(7), feverLeft: 5, feverChain: 2 };
  const on = reserveDepth(state);
  assert.equal(on.bonus.fever, true, "既定では確変が効く");
  const off = reserveDepth(state, { fever: false });
  assert.notEqual(off.bonus.fever, true);
  assert.equal(off.state.feverLeft, 0);
  assert.equal(off.state.feverChain, 0);
  assert.equal(off.feverEvent, null);
});
