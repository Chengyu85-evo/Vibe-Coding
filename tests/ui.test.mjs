import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderApp } from "../src/ui.js";

function makeRecord(overrides = {}) {
  return {
    id: "record-1",
    date: "2026-07-30",
    time: "10:30",
    type: "拿铁",
    brand: "Manner",
    status: "上午提神",
    tags: ["拿铁", "Manner", "上午提神"],
    image: "data:image/webp;base64,real",
    outlineMask: "data:image/png;base64,closed",
    tone: "orange",
    outlineStyle: "clean",
    createdAt: 1,
    ...overrides
  };
}

function renderCalendar(records = [], now = new Date(2026, 6, 30, 12)) {
  return renderApp(
    {
      view: "calendar",
      visibleDate: new Date(2026, 6, 1),
      records,
      modal: null,
      selectedRecord: null,
      selectedRecords: [],
      draft: null
    },
    now
  );
}

test("calendar distinguishes today's empty marker from future disabled dates", () => {
  const markup = renderCalendar();

  assert.match(markup, /aria-label="7月30日，无记录，点击补记"[\s\S]*cup-dot cup-empty/);
  assert.match(
    markup,
    /data-action="start-record-date" data-record-date="2026-07-29"[\s\S]*aria-label="7月29日，无记录，点击补记"/
  );
  assert.match(markup, /class="calendar-day\s+is-future"[\s\S]*aria-label="7月31日，尚未到来"/);
  assert.doesNotMatch(markup, /data-record-date="2026-07-31"/);
});

test("calendar puts the total record badge on a multi-record day", () => {
  const markup = renderCalendar([
    makeRecord(),
    makeRecord({ id: "record-2", type: "美式", createdAt: 2 })
  ]);

  assert.match(markup, /aria-label="7月30日，拿铁，共2杯"/);
  assert.match(markup, /class="record-count" aria-hidden="true">2</);
});

test("record detail removes the drag handle and exposes horizontal slides", () => {
  const records = [
    makeRecord(),
    makeRecord({ id: "record-2", type: "美式", createdAt: 2 })
  ];
  const markup = renderApp(
    {
      view: "calendar",
      visibleDate: new Date(2026, 6, 1),
      records,
      modal: "detail",
      selectedRecord: records[0],
      selectedRecords: records,
      draft: null
    },
    new Date(2026, 6, 30, 12)
  );

  assert.doesNotMatch(markup, /sheet-handle/);
  assert.match(markup, /class="detail-carousel" aria-label="左右滑动查看同日记录"/);
  assert.equal((markup.match(/class="detail-slide"/g) || []).length, 2);
  assert.match(markup, /aria-label="关闭"/);
  assert.match(markup, /data-action="start-record-date"[\s\S]*data-record-date="2026-07-30"/);
  assert.match(markup, /data-action="delete-record"[\s\S]*data-delete-record-id="record-1"/);
  assert.equal((markup.match(/class="sticker-contour"/g) || []).length, 4);
  assert.equal((markup.match(/class="sticker-media"/g) || []).length, 4);
  assert.doesNotMatch(markup, /detail-decoration/);
});

test("saved photos stay inside dedicated sticker media boxes on the homepage", async () => {
  const markup = renderCalendar([makeRecord()]);
  const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  const recordStyles = styles.slice(
    styles.indexOf(".record-photo"),
    styles.indexOf(".record-main")
  );

  assert.match(
    markup,
    /class="record-photo[\s\S]*class="sticker-media"[\s\S]*class="sticker-contour"/
  );
  assert.match(recordStyles, /\.record-photo[\s\S]*overflow: hidden/);
  assert.match(recordStyles, /\.record-photo \.sticker-media[\s\S]*width: 55px/);
  assert.match(recordStyles, /\.record-photo \.sticker-media[\s\S]*height: 55px/);
});

test("backfill review keeps the selected calendar date visible", () => {
  const markup = renderApp(
    {
      view: "calendar",
      visibleDate: new Date(2026, 6, 1),
      records: [],
      modal: "review",
      pendingRecordDate: "2026-07-15",
      draft: {
        recordDate: "2026-07-15",
        image: "data:image/webp;base64,real",
        outlineMask: "data:image/png;base64,closed",
        outlineStyle: "cream-purple",
        selections: { category: "", brand: "", status: "" },
        customTags: []
      }
    },
    new Date(2026, 6, 30, 12)
  );

  assert.match(markup, /id="record-review-title">补记 7月15日</);
  assert.match(markup, /class="cutout-subject outline-cream-purple has-sticker-contour"/);
  assert.match(markup, /--sticker-mask: url\('data:image\/png;base64,closed'\)/);
});

test("new sticker outlines use a solid closed mask instead of image shadows", async () => {
  const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  const outlineStyles = styles.slice(
    styles.indexOf(".sticker-contour"),
    styles.indexOf(".tag-editor")
  );

  assert.match(outlineStyles, /--sticker-outline: #fffdf7/);
  assert.match(outlineStyles, /--sticker-outline: #4c281d/);
  assert.match(outlineStyles, /--sticker-outline: #c97a4e/);
  assert.match(outlineStyles, /--sticker-outline: #9568df/);
  assert.match(outlineStyles, /\.sticker-contour[\s\S]*background: var\(--sticker-outline\)/);
  assert.match(outlineStyles, /mask-image: var\(--sticker-mask\)/);
  assert.match(
    outlineStyles,
    /\.has-sticker-contour \.sticker-media > img[\s\S]*filter: none/
  );
});

test("review stage keeps the entire cutout inside a bounded safe area", async () => {
  const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  const reviewStyles = styles.slice(
    styles.indexOf(".cutout-card"),
    styles.indexOf(".outline-cream-purple")
  );

  assert.match(reviewStyles, /\.cutout-card[\s\S]*height: 326px/);
  assert.match(reviewStyles, /\.cutout-subject[\s\S]*position: absolute/);
  assert.match(reviewStyles, /inset: 56px 10% 24px/);
  assert.match(reviewStyles, /\.sticker-media[\s\S]*position: relative/);
  assert.match(reviewStyles, /\.sticker-media > img[\s\S]*position: absolute/);
  assert.match(reviewStyles, /\.sticker-media > img[\s\S]*object-fit: contain/);
});
