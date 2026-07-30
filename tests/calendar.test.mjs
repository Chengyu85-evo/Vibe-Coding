import test from "node:test";
import assert from "node:assert/strict";
import {
  BRAND_OPTIONS,
  CATEGORY_OPTIONS,
  STATUS_OPTIONS,
  buildMonthlySummary,
  buildMonthDays,
  countMonthRecords,
  estimateCaffeine,
  suggestTags,
  toDateKey
} from "../src/calendar.js";
import { normalizeRecord } from "../src/records.js";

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

test("tag suggestions only infer explicit filename hints plus the real capture time", () => {
  const afternoon = new Date(2026, 6, 8, 15, 30);
  assert.deepEqual(suggestTags("morning-luckin-americano.jpg", afternoon), {
    category: "美式",
    brand: "瑞幸",
    status: "下午茶小憩"
  });
  assert.deepEqual(suggestTags("IMG_1234.JPG", afternoon), {
    category: "",
    brand: "",
    status: "下午茶小憩"
  });
  assert.equal(suggestTags("flat-white.png", afternoon).category, "澳白");
});

test("caffeine estimate has a safe default", () => {
  assert.equal(estimateCaffeine("冷萃"), 140);
  assert.equal(estimateCaffeine("其他"), 90);
});

test("tag option lists match the confirmed record screen and contain no sample brand", () => {
  assert.deepEqual(CATEGORY_OPTIONS, ["美式", "拿铁", "澳白", "风味奶咖", "Dirty", "冷萃", "手冲"]);
  assert.deepEqual(BRAND_OPTIONS, ["瑞幸", "星巴克", "Manner", "M Stand", "Seesaw", "Tims", "库迪"]);
  assert.deepEqual(STATUS_OPTIONS, [
    "上午提神",
    "下午茶小憩",
    "coffee chat",
    "通勤路上",
    "工作续航",
    "饭后散步",
    "独处放空"
  ]);
  assert.equal(BRAND_OPTIONS.includes("独立咖啡店"), false);
});

test("monthly review is calculated only from saved records", () => {
  const records = [
    { date: "2026-07-01", type: "美式", brand: "Manner", status: "上午提神" },
    { date: "2026-07-02", type: "美式", brand: "Manner", status: "下午茶小憩" },
    { date: "2026-07-03", type: "拿铁", brand: "星巴克", status: "下午茶小憩" },
    { date: "2026-08-01", type: "Dirty", brand: "Tims", status: "工作续航" }
  ];

  assert.deepEqual(buildMonthlySummary(records, 2026, 6), {
    total: 3,
    categoryRows: [
      { label: "美式", count: 2 },
      { label: "拿铁", count: 1 }
    ],
    favoriteBrand: { label: "Manner", count: 2 },
    favoriteStatus: { label: "下午茶小憩", count: 2 }
  });
  assert.deepEqual(buildMonthlySummary([], 2026, 6), {
    total: 0,
    categoryRows: [],
    favoriteBrand: null,
    favoriteStatus: null
  });
});

test("record migration removes every built-in sample while preserving real entries", () => {
  assert.equal(
    normalizeRecord({
      id: "sample-1",
      date: "2026-07-01",
      image: "/sample-cup.svg"
    }),
    null
  );
  assert.equal(
    normalizeRecord({
      id: "record-from-demo",
      date: "2026-07-01",
      image: "/sample-cup.svg"
    }),
    null
  );

  const normalized = normalizeRecord({
    id: "record-real",
    date: "2026-07-02",
    time: "09:30",
    type: "拿铁",
    brand: "Manner",
    tags: ["拿铁", "Manner", "下午咖啡", "自定义"],
    image: "data:image/webp;base64,real",
    outlineMask: "data:image/png;base64,closed"
  });
  assert.equal(normalized.type, "拿铁");
  assert.equal(normalized.brand, "Manner");
  assert.equal(normalized.status, "下午茶小憩");
  assert.equal(normalized.outlineMask, "data:image/png;base64,closed");
  assert.deepEqual(normalized.tags, ["拿铁", "Manner", "下午茶小憩", "自定义"]);
});
