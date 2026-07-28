import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMonthDays,
  countMonthRecords,
  estimateCaffeine,
  suggestTags,
  toDateKey
} from "../src/calendar.js";

test("month grid starts on Monday and contains every day", () => {
  const days = buildMonthDays(2026, 6);
  assert.equal(days.filter(Boolean).length, 31);
  assert.equal(days.indexOf(1), 2);
  assert.equal(days.at(-1), 31);
});

test("date key is stable in local time", () => {
  assert.equal(toDateKey(new Date(2026, 6, 8, 9, 30)), "2026-07-08");
});

test("month count ignores records outside the visible month", () => {
  const records = [
    { date: "2026-07-01" },
    { date: "2026-07-24" },
    { date: "2026-08-01" }
  ];
  assert.equal(countMonthRecords(records, 2026, 6), 2);
});

test("tag suggestions use simple filename hints", () => {
  assert.deepEqual(suggestTags("morning-luckin-americano.jpg"), [
    "美式",
    "瑞幸咖啡",
    "下午咖啡"
  ]);
  assert.equal(suggestTags("flat-white.png")[0], "澳白");
});

test("caffeine estimate has a safe default", () => {
  assert.equal(estimateCaffeine("冷萃"), 140);
  assert.equal(estimateCaffeine("其他"), 90);
});
