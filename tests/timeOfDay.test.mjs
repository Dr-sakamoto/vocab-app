import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";

import {
  TIME_OF_DAY_ATTR,
  TIME_OF_DAY_INIT_SCRIPT,
  timeOfDayAt,
  timeOfDayAtHour,
} from "../lib/timeOfDay.js";

// 空の色を変える時間帯の区切り。早朝 4–7・朝 7–11・昼 11–16・夕方 16–19・晩 19–4。

test("時刻から時間帯が決まる（境目は始まりの時刻に含む）", () => {
  const cases = [
    [0, "night"], [3.99, "night"], [4, "dawn"], [6.99, "dawn"], [7, "morning"],
    [10.99, "morning"], [11, "day"], [15.99, "day"], [16, "evening"],
    [18.99, "evening"], [19, "night"], [23.99, "night"],
  ];
  for (const [hour, expected] of cases) {
    assert.equal(timeOfDayAtHour(hour), expected, `${hour}時`);
  }
});

test("端末の現地時刻（時・分）で判定する", () => {
  assert.equal(timeOfDayAt(new Date(2026, 0, 1, 6, 59)), "dawn");
  assert.equal(timeOfDayAt(new Date(2026, 0, 1, 7, 0)), "morning");
  assert.equal(timeOfDayAt(new Date(2026, 0, 1, 18, 30)), "evening");
});

test("描画前のインライン script も同じ表で判定する", () => {
  for (let hour = 0; hour < 24; hour += 1) {
    for (const minute of [0, 59]) {
      const attrs = {};
      const RealDate = Date;
      const sandbox = {
        Date: class extends RealDate {
          constructor() {
            super(2026, 0, 1, hour, minute);
          }
        },
        document: { documentElement: { setAttribute: (k, v) => (attrs[k] = v) } },
      };
      vm.runInNewContext(TIME_OF_DAY_INIT_SCRIPT, sandbox);
      assert.equal(attrs[TIME_OF_DAY_ATTR], timeOfDayAtHour(hour + minute / 60), `${hour}:${minute}`);
    }
  }
});
