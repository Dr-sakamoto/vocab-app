import assert from "node:assert/strict";
import test from "node:test";

import { formatAmount, formatCompact } from "../lib/amountFormat.js";

test("1つの数は3桁区切りで出す（999,999）", () => {
  assert.equal(formatAmount(0), "0");
  assert.equal(formatAmount(532), "532");
  assert.equal(formatAmount(9_999), "9,999");
  assert.equal(formatAmount(999_999), "999,999");
  assert.equal(formatAmount(12_345_678), "12,345,678");
});

test("短い表記は k・M・B で、切り捨てる（費用に届いていないのに届いて見えない）", () => {
  assert.equal(formatCompact(0), "0");
  assert.equal(formatCompact(9_999), "9,999");
  assert.equal(formatCompact(10_000), "10k");
  assert.equal(formatCompact(12_345), "12.3k");
  assert.equal(formatCompact(123_456), "123k");
  assert.equal(formatCompact(999_999), "999k");
  assert.equal(formatCompact(1_000_000), "1M");
  assert.equal(formatCompact(1_250_000), "1.2M");
  assert.equal(formatCompact(1_299_999), "1.2M");
  assert.equal(formatCompact(660_000_000), "660M");
  assert.equal(formatCompact(3_400_000_000), "3.4B");
  assert.equal(formatCompact(-12_345), "-12.3k");
});
