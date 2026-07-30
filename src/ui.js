import {
  BRAND_OPTIONS,
  CATEGORY_OPTIONS,
  STATUS_OPTIONS,
  WEEKDAYS,
  buildMonthDays,
  buildMonthlySummary,
  countMonthRecords,
  formatMonthLabel
} from "./calendar.js";

export const OUTLINE_STYLES = ["cream-purple", "yellow-pop", "double-brown", "clean"];

const GROUPS = [
  { key: "category", label: "品类", options: CATEGORY_OPTIONS },
  { key: "brand", label: "品牌", options: BRAND_OPTIONS },
  { key: "status", label: "状态", options: STATUS_OPTIONS }
];

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderStickerMedia(image, outlineMask, alt) {
  return `
    <span class="sticker-media">
      ${
        outlineMask
          ? `<span
              class="sticker-contour"
              aria-hidden="true"
              style="--sticker-mask: url('${escapeHtml(outlineMask)}')"
            ></span>`
          : ""
      }
      <img src="${escapeHtml(image)}" alt="${escapeHtml(alt)}" />
    </span>
  `;
}

export function icon(name, size = 24) {
  const paths = {
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    chart: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    camera: '<path d="M14.5 4 16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l1.5-3z"/><circle cx="12" cy="13" r="4"/>',
    gallery: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m5 17 4-4 3 3 2-2 5 5"/>',
    switchCamera: '<path d="M20 11A8 8 0 0 0 5.1 7L3 10"/><path d="M3 4v6h6"/><path d="M4 13a8 8 0 0 0 14.9 4L21 14"/><path d="M21 20v-6h-6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
    bean: '<path d="M18.7 5.3c3.5 3.5 1.9 9.6-2.4 13.2-4.3 3.6-9.2 2.7-11.6.2C1.4 15.4 3 9.3 7.3 5.7c4.3-3.6 9.1-2.7 11.4-.4z"/><path d="M17.2 6.8c-4.8.5-4.1 7.1-10.4 10.4"/>',
    dice: '<path d="M5 3h10l4 4v10l-4 4H5l-4-4V7z"/><circle cx="6.5" cy="8" r="1"/><circle cx="13.5" cy="8" r="1"/><circle cx="10" cy="12" r="1"/><circle cx="6.5" cy="16" r="1"/><circle cx="13.5" cy="16" r="1"/>'
  };
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${paths[name]}</svg>`;
}

function mascot() {
  return `
    <svg class="bean-mascot" viewBox="0 0 82 82" role="img" aria-label="开心的咖啡豆伙伴">
      <path class="bean-body" d="M64 13c15 14 7 42-9 54-16 12-35 8-43-4C1 47 9 25 25 14 40 3 55 4 64 13Z"/>
      <path class="bean-seam" d="M57 18C36 24 45 52 19 61"/>
      <circle class="bean-eye" cx="30" cy="36" r="3"/>
      <circle class="bean-eye" cx="51" cy="33" r="3"/>
      <path class="bean-mouth" d="M33 47c5 5 11 5 16 0"/>
      <path class="bean-arm left" d="M13 42C7 40 6 34 7 30"/>
      <path class="bean-arm right" d="M67 37c7-3 9-9 8-13"/>
    </svg>
  `;
}

export function renderApp(state, now) {
  const content = state.view === "calendar" ? renderCalendar(state, now) : renderInsights(state);
  return `
    <main class="phone-shell">
      <div class="app-content">${content}</div>
      ${renderNav(state.view)}
      ${renderModal(state)}
      <div class="toast" id="toast" role="status" aria-live="polite"></div>
      <div class="confetti-layer" aria-hidden="true"></div>
    </main>
  `;
}

function renderCalendar(state, now) {
  const year = state.visibleDate.getFullYear();
  const month = state.visibleDate.getMonth();
  const monthCount = countMonthRecords(state.records, year, month);
  const days = buildMonthDays(year, month);
  const recordsByDay = new Map();

  state.records.forEach((record) => {
    if (!record.date.startsWith(`${year}-${String(month + 1).padStart(2, "0")}-`)) return;
    const day = Number(record.date.slice(-2));
    if (!recordsByDay.has(day)) recordsByDay.set(day, []);
    recordsByDay.get(day).push(record);
  });

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
  const todayRecords = isCurrentMonth ? recordsByDay.get(now.getDate()) || [] : [];

  return `
    <section class="month-hero" aria-label="${month + 1}月已记录 ${monthCount} 杯">
      <div class="month-hero-copy">
        <h1>${month + 1}月已记录</h1>
        <span class="month-count">${icon("bean", 18)} <strong>${monthCount}</strong></span>
      </div>
      ${mascot()}
      <span class="hero-spark spark-one">✦</span>
      <span class="hero-spark spark-two">✦</span>
    </section>

    <section class="calendar-card" aria-labelledby="month-title">
      <div class="month-switcher">
        <button class="icon-button" data-action="previous-month" type="button" aria-label="上个月">${icon("chevronLeft")}</button>
        <h2 id="month-title">${formatMonthLabel(year, month)}</h2>
        <button class="icon-button" data-action="next-month" type="button" aria-label="下个月">${icon("chevronRight")}</button>
      </div>
      <div class="weekday-row" aria-hidden="true">${WEEKDAYS.map((day) => `<span>${day}</span>`).join("")}</div>
      <div class="calendar-grid">
        ${days
          .map((day) =>
            renderCalendarDay(
              day,
              recordsByDay.get(day) || [],
              isCurrentMonth && day === now.getDate(),
              year,
              month,
              now
            )
          )
          .join("")}
      </div>
    </section>

    <section class="today-section" aria-labelledby="today-title">
      <h2 id="today-title">TODAY（${todayRecords.length}）</h2>
      ${
        todayRecords.length
          ? `${todayRecords.map(renderRecordCard).join("")}
             <button class="today-add-more" data-action="start-record" type="button">${icon("plus", 18)} 再记一杯</button>`
          : `<button class="empty-record" type="button" data-action="start-record">
              <span class="empty-cup">${icon("camera", 26)}</span>
              <strong>今天喝了什么？</strong>
              ${icon("chevronRight", 22)}
            </button>`
      }
    </section>
  `;
}

function renderCalendarDay(day, records, isToday, year, month, now) {
  if (!day) return '<span class="calendar-day is-empty"></span>';
  const record = records[0];
  const dayDate = new Date(year, month, day);
  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const isFuture = dayDate > todayDate;
  const canOpenRecord = Boolean(record) && !isFuture;
  const canAddRecord = !record && !isFuture;
  const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const dayState = isFuture
    ? "，尚未到来"
    : record
      ? `，${escapeHtml(record.type)}`
      : "，无记录，点击补记";

  return `
    <button
      class="calendar-day ${record ? "has-coffee" : ""} ${isToday ? "is-today" : ""} ${isFuture ? "is-future" : ""}"
      type="button"
      ${
        canOpenRecord
          ? `data-record-id="${escapeHtml(record.id)}"`
          : canAddRecord
            ? `data-action="start-record-date" data-record-date="${dateKey}"`
            : "disabled"
      }
      aria-label="${month + 1}月${day}日${dayState}${records.length > 1 ? `，共${records.length}杯` : ""}"
    >
      <span class="day-number">${day}</span>
      ${
        record
          ? `<span class="cup-dot tone-${record.tone || "orange"}"><img src="${escapeHtml(record.image)}" alt="" /></span>`
          : isToday
            ? `<span class="cup-dot cup-empty" aria-hidden="true">${icon("plus", 14)}</span>`
          : ""
      }
      ${records.length > 1 ? `<span class="record-count" aria-hidden="true">${records.length}</span>` : ""}
    </button>
  `;
}

function renderRecordCard(record) {
  const meta = [record.brand, record.status, record.time].filter(Boolean).join(" · ");
  return `
    <button class="record-card" type="button" data-record-id="${escapeHtml(record.id)}">
      <span class="record-photo tone-${record.tone || "orange"} outline-${record.outlineStyle || "clean"} ${record.outlineMask ? "has-sticker-contour" : ""}">
        ${renderStickerMedia(record.image, record.outlineMask, record.type)}
      </span>
      <span class="record-main">
        <strong>${escapeHtml(record.type)}</strong>
        <small>${escapeHtml(meta)}</small>
      </span>
      ${icon("chevronRight", 20)}
    </button>
  `;
}

function renderInsights(state) {
  const year = state.visibleDate.getFullYear();
  const month = state.visibleDate.getMonth();
  const summary = buildMonthlySummary(state.records, year, month);
  const maxCount = Math.max(1, ...summary.categoryRows.map((row) => row.count));
  const tones = ["orange", "lime", "purple"];

  return `
    <section class="review-header">
      <h1>回顾</h1>
      <div class="review-month-switcher">
        <button class="icon-button" data-action="previous-month" type="button" aria-label="上个月">${icon("chevronLeft")}</button>
        <h2>${formatMonthLabel(year, month)}</h2>
        <button class="icon-button" data-action="next-month" type="button" aria-label="下个月">${icon("chevronRight")}</button>
      </div>
    </section>

    <section class="review-hero" aria-label="${month + 1}月共记录 ${summary.total} 杯">
      <div><span>${month + 1}月共记录</span><strong>${summary.total} 杯</strong></div>
      ${mascot()}<i>✦</i>
    </section>

    ${
      summary.total
        ? `
          <section class="preference-card" aria-labelledby="preference-title">
            <h2 id="preference-title">品类偏好</h2>
            ${summary.categoryRows
              .map(
                (row, index) => `
                  <div class="preference-row">
                    <span class="preference-cup tone-${tones[index]}" aria-hidden="true"></span>
                    <div><strong>${escapeHtml(row.label)}</strong><i><b class="bar-${tones[index]}" style="width:${Math.max(20, (row.count / maxCount) * 100)}%"></b></i></div>
                    <em>${row.count}</em>
                  </div>`
              )
              .join("")}
          </section>
          <section class="review-favorites" aria-label="本月常喝品牌和常见状态">
            ${renderFavorite("常喝品牌", summary.favoriteBrand, "shop")}
            ${renderFavorite("常见状态", summary.favoriteStatus, "break")}
          </section>`
        : `
          <section class="review-empty" role="status">
            <span class="empty-bean">${icon("bean", 42)}</span>
            <h2>这个月还没有记录</h2>
            <p>记下第一杯后，这里会根据你的真实记录生成偏好。</p>
            <button data-action="start-record" type="button">${icon("camera", 18)} 记第一杯</button>
          </section>`
    }
  `;
}

function renderFavorite(label, favorite, type) {
  return `
    <article>
      <span>${label}</span>
      <strong>${escapeHtml(favorite?.label || "未标注")}</strong>
      ${favorite ? `<em>${favorite.count} 次</em>` : ""}
      <i class="favorite-illustration favorite-${type}" aria-hidden="true"></i>
    </article>
  `;
}

function renderNav(view) {
  return `
    <nav class="bottom-nav" aria-label="主要导航">
      <button class="${view === "calendar" ? "is-active" : ""}" data-view="calendar" type="button">
        ${icon("calendar", 25)}<span>日历</span>
      </button>
      <button class="capture-fab" data-action="start-record" type="button" aria-label="记录一杯咖啡">
        ${icon("camera", 29)}<span>记一杯</span>
      </button>
      <button class="${view === "insights" ? "is-active" : ""}" data-view="insights" type="button">
        ${icon("chart", 25)}<span>回顾</span>
      </button>
    </nav>
  `;
}

function renderModal(state) {
  if (!state.modal) return "";
  if (state.modal === "capture") {
    return renderCapture(
      state.cameraStatus,
      state.cameraFacingMode || "environment",
      state.pendingRecordDate
    );
  }
  if (state.modal === "processing") return renderProcessing(state);
  if (state.modal === "review") return renderReview(state);
  if (state.modal === "detail") return renderDetail(state.selectedRecords || []);
  return "";
}

function renderCapture(cameraStatus, cameraFacingMode, recordDate) {
  const isFront = cameraFacingMode === "user";
  const isRequesting = cameraStatus === "requesting";
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const isBackfill = recordDate && recordDate !== todayKey;
  const [, recordMonth, recordDay] = (recordDate || todayKey).split("-");
  const captureTitle = isBackfill
    ? `补记 ${Number(recordMonth)}月${Number(recordDay)}日`
    : "记录新咖啡";
  const fallbackCopy = isRequesting
    ? `正在${isFront ? "切换到前置" : "连接后置"}摄像头…`
    : "相机暂不可用，也可以从相册选择";

  return `
    <section class="modal-screen camera-screen" role="dialog" aria-modal="true" aria-labelledby="capture-title">
      <header class="camera-top">
        <button class="camera-close" data-action="close-modal" type="button" aria-label="关闭">${icon("close", 30)}</button>
        <div><h1 id="capture-title">${captureTitle}</h1><p>让杯子完整出现在框内</p></div>
      </header>
      <div class="camera-stage ${cameraStatus === "ready" ? "is-live" : ""} ${isFront ? "is-front" : ""}">
        <video id="camera-preview" autoplay playsinline muted aria-label="相机实时画面"></video>
        <div class="camera-fallback">
          <span>${icon("camera", 54)}</span>
          <p>${fallbackCopy}</p>
        </div>
        <div class="finder-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <p class="camera-tip">✦ 对准咖啡，豆记会自动识别</p>
      </div>
      <div class="camera-actions">
        <button class="camera-tool" data-action="select-photo" type="button" aria-label="从相册选择照片">
          <span>${icon("gallery", 25)}</span><small>相册</small>
        </button>
        <button
          class="shutter"
          data-action="capture-photo"
          type="button"
          aria-label="拍照"
          ${isRequesting ? "disabled" : ""}
        ><span></span></button>
        <button
          class="camera-tool"
          data-action="flip-camera"
          type="button"
          aria-label="切换到${isFront ? "后置" : "前置"}摄像头"
          ${isRequesting ? "disabled" : ""}
        >
          <span>${icon("switchCamera", 25)}</span><small>翻转</small>
        </button>
        <input id="camera-gallery-input" type="file" accept="image/*" />
        <input id="camera-capture-input" type="file" accept="image/*" capture="${cameraFacingMode}" />
      </div>
    </section>
  `;
}

function renderProcessing(state) {
  return `
    <section class="modal-screen processing-screen" role="dialog" aria-modal="true" aria-labelledby="processing-title">
      <div class="processing-photo"><img src="${escapeHtml(state.draft?.sourceUrl || "")}" alt="" /><span></span></div>
      <h1 id="processing-title">${escapeHtml(state.processingLabel)}</h1>
      <p>照片只在你的设备上处理</p>
      <div class="progress-track" aria-label="处理进度"><span style="width:${state.processingProgress}%"></span></div>
    </section>
  `;
}

function renderReview(state) {
  const draft = state.draft;
  const [, recordMonth, recordDay] = draft.recordDate.split("-");
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const reviewTitle =
    draft.recordDate === todayKey
      ? "确认这一杯"
      : `补记 ${Number(recordMonth)}月${Number(recordDay)}日`;
  return `
    <section class="modal-screen record-review-screen" role="dialog" aria-modal="true" aria-labelledby="record-review-title">
      <header class="record-review-top">
        <button class="icon-button" data-action="close-modal" type="button" aria-label="取消记录">${icon("close", 25)}</button>
        <h1 id="record-review-title">${reviewTitle}</h1>
      </header>
      <div class="record-review-content">
        <section class="cutout-card">
          <button class="outline-button" data-action="change-outline" type="button">${icon("dice", 18)} 换描边</button>
          <div class="cutout-subject outline-${draft.outlineStyle} ${draft.outlineMask ? "has-sticker-contour" : ""}">
            ${renderStickerMedia(draft.image, draft.outlineMask, "咖啡主体")}
          </div>
        </section>
        <section class="tag-editor">
          ${GROUPS.map((group) => renderTagGroup(group, draft.selections[group.key])).join("")}
          ${renderCustomTags(state)}
        </section>
        <button class="save-button" data-action="save-record" type="button" ${state.saving ? "disabled" : ""}>
          ${icon("calendar", 19)} ${state.saving ? "正在保存…" : "放进日历"}
        </button>
      </div>
    </section>
  `;
}

function renderTagGroup(group, selectedValue) {
  return `
    <div class="tag-group">
      <strong>${group.label}</strong>
      <div class="tag-scroller" role="group" aria-label="${group.label}">
        ${group.options
          .map(
            (option) => `
              <button
                class="tag-chip ${selectedValue === option ? "is-selected" : ""}"
                data-tag-group="${group.key}"
                data-tag-value="${escapeHtml(option)}"
                type="button"
                aria-pressed="${selectedValue === option}"
              >${escapeHtml(option)}</button>`
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderCustomTags(state) {
  return `
    ${
      state.draft.customTags.length
        ? `<div class="custom-tags">${state.draft.customTags
            .map((tag) => `<button type="button" data-custom-tag="${escapeHtml(tag)}"># ${escapeHtml(tag)} ${icon("close", 12)}</button>`)
            .join("")}</div>`
        : ""
    }
    ${
      state.addingCustomTag
        ? `<form class="custom-tag-form" id="custom-tag-form">
            <input id="custom-tag" maxlength="12" placeholder="输入标签" aria-label="输入自定义标签" />
            <button type="submit">添加</button>
          </form>`
        : `<button class="add-tag-button" data-action="open-custom-tag" type="button">${icon("plus", 17)} 添加标签</button>`
    }
  `;
}

function renderDetail(records) {
  if (!records.length) return "";
  const dateLabel = records[0].date.replaceAll("-", ".");

  return `
    <div class="sheet-backdrop" data-action="close-modal"></div>
    <section class="detail-sheet" role="dialog" aria-modal="true" aria-label="${escapeHtml(dateLabel)}的咖啡记录">
      <button class="sheet-close" data-action="close-modal" type="button" aria-label="关闭">${icon("close", 21)}</button>
      <div class="detail-carousel" ${records.length > 1 ? 'aria-label="左右滑动查看同日记录"' : ""}>
        ${records
          .map((record, index) => {
            const meta = [record.brand, record.status, record.time].filter(Boolean).join(" · ");
            return `
              <article class="detail-slide" data-detail-record-id="${escapeHtml(record.id)}" aria-label="第${index + 1}杯，共${records.length}杯">
                <div class="detail-visual tone-${record.tone || "orange"} outline-${record.outlineStyle || "clean"} ${record.outlineMask ? "has-sticker-contour" : ""}">
                  ${renderStickerMedia(record.image, record.outlineMask, record.type)}
                </div>
                <small>${record.date.replaceAll("-", ".")}</small>
                <h1>${escapeHtml(record.type)}</h1>
                <p>${escapeHtml(meta)}</p>
                <div class="detail-tags">${record.tags.map((tag) => `<span># ${escapeHtml(tag)}</span>`).join("")}</div>
              </article>
            `;
          })
          .join("")}
      </div>
      ${
        records.length > 1
          ? `<div class="detail-swipe-hint" aria-hidden="true">
              ${records.map((_, index) => `<i class="${index === 0 ? "is-active" : ""}"></i>`).join("")}<span>左右滑动</span>
            </div>`
          : ""
      }
      <div class="detail-actions">
        <button
          class="detail-add"
          data-action="start-record-date"
          data-record-date="${escapeHtml(records[0].date)}"
          type="button"
        >${icon("plus", 17)} 补记一杯</button>
        <button
          class="detail-delete"
          data-action="delete-record"
          data-delete-record-id="${escapeHtml(records[0].id)}"
          type="button"
        >${icon("trash", 17)} 删除</button>
      </div>
    </section>
  `;
}
