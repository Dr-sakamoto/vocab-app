import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  MINER_CELL,
  MINER_FRAMES,
  MINER_LEVELS,
  SWING_IMPACT_MS,
  SWING_MS,
  swingTimeline,
} from "../lib/minerSprite.js";
import { PICKAXES } from "../lib/mineEconomy.js";

test("炭鉱夫の絵：コマ数とツルハシの段が、並べた画像と合っている", () => {
  const png = readFileSync(new URL("../public/sprites/miner-dig.png", import.meta.url));
  assert.equal(png.readUInt32BE(16), MINER_CELL.w * MINER_FRAMES.length);
  assert.equal(png.readUInt32BE(20), MINER_CELL.h * MINER_LEVELS);
  assert.equal(MINER_LEVELS, PICKAXES.length);
});

test("炭鉱夫の1振り：順にコマが進み、構えに戻る。当たるのは振りの前半", () => {
  const steps = swingTimeline();
  assert.deepEqual(steps.map((s) => s.frame), [1, 2, 3, 4, 5, 0]);
  assert.equal(steps[0].offset, 0);
  assert.equal(steps.at(-1).offset, 1);
  for (let i = 1; i < steps.length; i += 1) assert.ok(steps[i].offset > steps[i - 1].offset);
  const hit = steps.find((s) => MINER_FRAMES[s.frame].name === "hit");
  assert.ok(Math.abs(hit.offset * SWING_MS - SWING_IMPACT_MS) < 1e-6);
  assert.ok(SWING_IMPACT_MS < SWING_MS / 2);
});
