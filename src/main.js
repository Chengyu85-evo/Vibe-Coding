import "./styles.css";
import {
  WEEKDAYS,
  buildMonthDays,
  countMonthRecords,
  estimateCaffeine,
  formatMonthLabel,
  suggestTags,
  toDateKey
} from "./calendar.js";

const app = document.querySelector("#app");
const today = new Date();
let deferredInstallPrompt = null;

const SAMPLE_RECORDS = [
  { day: 2, type: "美式", brand: "Manner", tone: "orange", caffeine: 110 },
  { day: 5, type: "拿铁", brand: "独立咖啡店", tone: "lime", caffeine: 75 },
  { day: 8, type: "澳白", brand: "M Stand", tone: "purple", caffeine: 85 },
  { day: 12, type: "手冲", brand: "家里", tone: "blue", caffeine: 100 },
  { day: 16, type: "美式", brand: "瑞幸咖啡", tone: "orange", caffeine: 110 },
  { day: 21, type: "冷萃", brand: "Seesaw", tone: "purple", caffeine: 140 },
  { day: 25, type: "拿铁", brand: "独立咖啡店", tone: "lime", caffeine: 75 }
].map((item, index) => ({
  id: `sample-${index}`,
  date: toDateKey(new Date(today.getFullYear(), today.getMonth(), item.day)),
  time: index % 2 ? "14:20" : "10:35",
  note: index === 6 ? "奶泡很绵，今天的惊喜。" : "",
  tags: [item.type, item.brand],
  image: "/sample-cup.svg",
  ...item
}));

const state = {
  view: "calendar",
  visibleDate: new Date(today.getFullYear(), today.getMonth(), 1),
  records: loadRecords(),
  modal: null,
  selectedRecord: null,
  draft: null,
  processingProgress: 0
};

function loadRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem("bean-day-records") || "[]");
    return [...SAMPLE_RECORDS, ...saved];
  } catch {
    return [...SAMPLE_RECORDS];
  }
}

function saveRecords() {
  const personalRecords = state.records.filter((record) => !record.id.startsWith("sample-"));
  try {
    localStorage.setItem("bean-day-records", JSON.stringify(personalRecords));
  } catch {
    // Image thumbnails can exceed constrained private-mode storage; the session still works.
  }
}

function icon(name, size = 24) {
  const paths = {
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    chart: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    camera: '<path d="M14.5 4 16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l1.5-3z"/><circle cx="12" cy="13" r="4"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    sparkle: '<path d="m12 3 1.3 4.2L17 9l-3.7 1.8L12 15l-1.3-4.2L7 9l3.7-1.8z"/><path d="m5 15 .7 2.3L8 18l-2.3.7L5 21l-.7-2.3L2 18l2.3-.7zM19 3l.6 1.4L21 5l-1.4.6L19 7l-.6-1.4L17 5l1.4-.6z"/>',
    droplet: '<path d="M12 3s6 6.1 6 11a6 6 0 0 1-12 0c0-4.9 6-11 6-11z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bean: '<path d="M18.7 5.3c3.5 3.5 1.9 9.6-2.4 13.2-4.3 3.6-9.2 2.7-11.6.2C1.4 15.4 3 9.3 7.3 5.7c4.3-3.6 9.1-2.7 11.4-.4z"/><path d="M17.2 6.8c-4.8.5-4.1 7.1-10.4 10.4"/>',
    edit: '<path d="m14 5 5 5M4 20l3.8-.8L19 8a2.1 2.1 0 0 0-3-3L4.8 16.2z"/>'
    ,
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 19h14"/>',
    share: '<path d="M12 16V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'
  };
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${paths[name]}</svg>`;
}

function mascot(expression = "happy") {
  const mouth =
    expression === "proud"
      ? '<path d="M33 47c5 5 11 5 16 0" />'
      : '<path d="M34 46c3 8 11 8 15 0" />';
  return `
    <svg class="bean-mascot" viewBox="0 0 82 82" role="img" aria-label="开心的咖啡豆伙伴">
      <path class="bean-body" d="M64 13c15 14 7 42-9 54-16 12-35 8-43-4C1 47 9 25 25 14 40 3 55 4 64 13Z"/>
      <path class="bean-seam" d="M57 18C36 24 45 52 19 61"/>
      <circle class="bean-eye" cx="30" cy="36" r="3"/>
      <circle class="bean-eye" cx="51" cy="33" r="3"/>
      <g class="bean-mouth">${mouth}</g>
      <path class="bean-arm left" d="M13 42C7 40 6 34 7 30"/>
      <path class="bean-arm right" d="M67 37c7-3 9-9 8-13"/>
    </svg>
  `;
}

function render() {
  const content = state.view === "calendar" ? renderCalendar() : renderInsights();
  app.innerHTML = `
    <main class="phone-shell">
      <div class="app-content">${content}</div>
      ${renderNav()}
      ${renderModal()}
      <div class="toast" id="toast" role="status" aria-live="polite"></div>
      <div class="confetti-layer" aria-hidden="true"></div>
    </main>
  `;
  bindEvents();
}

function renderHeader() {
  const monthCount = countMonthRecords(
    state.records,
    state.visibleDate.getFullYear(),
    state.visibleDate.getMonth()
  );
  return `
    <header class="topbar">
      <div>
        <p class="eyebrow">BEAN DAY</p>
        <h1>豆记</h1>
      </div>
      <div class="header-actions">
        <button class="install-pill" data-action="install-app" type="button" aria-label="安装豆记到手机">
          ${icon("download", 18)}
        </button>
        <button class="streak-pill" type="button" aria-label="本月已记录 ${monthCount} 杯">
          ${icon("bean", 19)}
          <span>${monthCount}</span>
        </button>
      </div>
    </header>
  `;
}

function renderCalendar() {
  const year = state.visibleDate.getFullYear();
  const month = state.visibleDate.getMonth();
  const days = buildMonthDays(year, month);
  const recordsByDay = new Map();

  state.records.forEach((record) => {
    if (!record.date.startsWith(`${year}-${String(month + 1).padStart(2, "0")}`)) return;
    const day = Number(record.date.slice(-2));
    if (!recordsByDay.has(day)) recordsByDay.set(day, []);
    recordsByDay.get(day).push(record);
  });

  const monthCount = countMonthRecords(state.records, year, month);
  const todayRecords = recordsByDay.get(today.getDate()) || [];

  return `
    ${renderHeader()}
    <section class="mascot-card" aria-label="本月记录进度">
      <div class="mascot-copy">
        <span class="mascot-kicker">${month + 1}月豆力</span>
        <strong>${monthCount} 杯</strong>
        <p>${monthCount >= 8 ? "记录得真香，继续保持！" : "再记一杯，点亮更多日子"}</p>
      </div>
      ${mascot(monthCount >= 8 ? "proud" : "happy")}
      <span class="spark spark-a">✦</span>
      <span class="spark spark-b">✦</span>
    </section>

    <section class="calendar-card" aria-labelledby="month-title">
      <div class="month-switcher">
        <button class="icon-button" data-action="previous-month" type="button" aria-label="上个月">
          ${icon("chevronLeft")}
        </button>
        <div>
          <h2 id="month-title">${formatMonthLabel(year, month)}</h2>
          <p>${monthCount ? `${monthCount} 杯咖啡留下了足迹` : "这个月还没有咖啡足迹"}</p>
        </div>
        <button class="icon-button" data-action="next-month" type="button" aria-label="下个月">
          ${icon("chevronRight")}
        </button>
      </div>
      <div class="weekday-row" aria-hidden="true">
        ${WEEKDAYS.map((weekday) => `<span>${weekday}</span>`).join("")}
      </div>
      <div class="calendar-grid">
        ${days
          .map((day) => {
            if (!day) return '<span class="calendar-day is-empty"></span>';
            const dayRecords = recordsByDay.get(day) || [];
            const isToday =
              year === today.getFullYear() &&
              month === today.getMonth() &&
              day === today.getDate();
            const record = dayRecords[0];
            return `
              <button
                class="calendar-day ${record ? "has-coffee" : ""} ${isToday ? "is-today" : ""}"
                type="button"
                ${record ? `data-record-id="${record.id}"` : ""}
                aria-label="${month + 1}月${day}日${record ? `，${record.type}` : "，无记录"}"
              >
                <span class="day-number">${day}</span>
                ${
                  record
                    ? `<span class="cup-dot tone-${record.tone || "orange"}"><img src="${record.image}" alt="" /></span>`
                    : ""
                }
                ${dayRecords.length > 1 ? `<span class="record-count">+${dayRecords.length - 1}</span>` : ""}
              </button>
            `;
          })
          .join("")}
      </div>
    </section>

    <section class="today-section" aria-labelledby="today-title">
      <div class="section-heading">
        <div>
          <p class="eyebrow">TODAY</p>
          <h2 id="today-title">今天喝了什么？</h2>
        </div>
        <span>${todayRecords.length ? `${todayRecords.length} 杯` : "等你开杯"}</span>
      </div>
      ${
        todayRecords.length
          ? todayRecords.map(renderRecordCard).join("")
          : `
            <button class="empty-record" type="button" data-action="start-record">
              <span class="empty-cup">${icon("camera", 28)}</span>
              <span><strong>拍下今天第一杯</strong><small>一张照片，5 秒记好</small></span>
              ${icon("chevronRight", 20)}
            </button>
          `
      }
    </section>
  `;
}

function renderRecordCard(record) {
  return `
    <button class="record-card" type="button" data-record-id="${record.id}">
      <span class="record-photo tone-${record.tone || "orange"}">
        <img src="${record.image}" alt="${record.type}" />
      </span>
      <span class="record-main">
        <span class="record-title">${record.type}</span>
        <span class="record-meta">${record.brand} · ${record.time}</span>
        <span class="mini-tags">${record.tags.slice(0, 2).map((tag) => `<i># ${tag}</i>`).join("")}</span>
      </span>
      <span class="caffeine-badge">${icon("droplet", 14)} ${record.caffeine}mg</span>
    </button>
  `;
}

function renderInsights() {
  const year = state.visibleDate.getFullYear();
  const month = state.visibleDate.getMonth();
  const monthly = state.records.filter((record) =>
    record.date.startsWith(`${year}-${String(month + 1).padStart(2, "0")}-`)
  );
  const caffeine = monthly.reduce((sum, record) => sum + record.caffeine, 0);
  const typeCounts = monthly.reduce((counts, record) => {
    counts[record.type] = (counts[record.type] || 0) + 1;
    return counts;
  }, {});
  const favorite = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "还没有";
  const maxCount = Math.max(1, ...Object.values(typeCounts));
  const palette = ["orange", "lime", "purple", "blue"];

  return `
    ${renderHeader()}
    <section class="insight-hero">
      <p class="eyebrow">MONTHLY SIP</p>
      <h2>${month + 1} 月咖啡小结</h2>
      <p>你的每一杯，都在慢慢长成独一份口味地图。</p>
      <div class="hero-beans">${mascot("proud")}<span>✦</span></div>
    </section>
    <section class="stat-grid">
      <article class="stat-card stat-yellow"><small>本月杯数</small><strong>${monthly.length}</strong><span>杯</span></article>
      <article class="stat-card stat-purple"><small>咖啡因估算</small><strong>${caffeine}</strong><span>mg</span></article>
      <article class="stat-card stat-wide"><small>你的本命</small><strong>${favorite}</strong><span>最常喝的类型</span></article>
    </section>
    <section class="taste-card">
      <div class="section-heading">
        <div><p class="eyebrow">TASTE MAP</p><h2>口味分布</h2></div>
      </div>
      <div class="taste-bars">
        ${
          Object.entries(typeCounts).length
            ? Object.entries(typeCounts)
                .sort((a, b) => b[1] - a[1])
                .map(
                  ([type, count], index) => `
                    <div class="taste-row">
                      <span>${type}</span>
                      <i><b class="bar-${palette[index % palette.length]}" style="width:${Math.max(18, (count / maxCount) * 100)}%"></b></i>
                      <strong>${count}</strong>
                    </div>
                  `
                )
                .join("")
            : '<p class="empty-insight">先记录一杯咖啡，口味地图就会从这里长出来。</p>'
        }
      </div>
    </section>
  `;
}

function renderNav() {
  return `
    <nav class="bottom-nav" aria-label="主要导航">
      <button class="${state.view === "calendar" ? "is-active" : ""}" data-view="calendar" type="button">
        ${icon("calendar", 23)}<span>日历</span>
      </button>
      <button class="capture-fab" data-action="start-record" type="button" aria-label="记录一杯咖啡">
        ${icon("camera", 27)}<span>记一杯</span>
      </button>
      <button class="${state.view === "insights" ? "is-active" : ""}" data-view="insights" type="button">
        ${icon("chart", 23)}<span>回顾</span>
      </button>
    </nav>
  `;
}

function renderModal() {
  if (!state.modal) return "";
  if (state.modal === "capture") return renderCapture();
  if (state.modal === "processing") return renderProcessing();
  if (state.modal === "review") return renderReview();
  if (state.modal === "detail") return renderDetail();
  if (state.modal === "install") return renderInstall();
  return "";
}

function renderCapture() {
  return `
    <section class="modal-screen camera-screen" role="dialog" aria-modal="true" aria-labelledby="capture-title">
      <div class="camera-top">
        <button class="glass-button" data-action="close-modal" type="button" aria-label="关闭">${icon("close")}</button>
        <div><p id="capture-title">记录新咖啡</p><span>让杯子完整出现在框内</span></div>
        <span class="camera-step">1 / 2</span>
      </div>
      <div class="camera-stage">
        <div class="finder-glow"></div>
        <div class="finder-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <div class="camera-demo">
          <span class="demo-table"></span>
          <img src="/sample-cup.svg" alt="取景框中的咖啡杯示例" />
          <span class="steam steam-one"></span>
          <span class="steam steam-two"></span>
        </div>
        <p class="camera-tip">${icon("sparkle", 18)} 对准咖啡，豆记会自动识别</p>
      </div>
      <div class="camera-actions">
        <button class="sample-link" data-action="use-sample" type="button">
          <span class="sample-thumb"><img src="/sample-cup.svg" alt="" /></span>
          用示例试试
        </button>
        <label class="shutter" aria-label="拍照或选择咖啡照片">
          <input id="photo-input" type="file" accept="image/*" capture="environment" />
          <span></span>
        </label>
        <label class="gallery-button">
          ${icon("camera", 22)}
          <input type="file" accept="image/*" />
          <span>相册</span>
        </label>
      </div>
    </section>
  `;
}

function renderProcessing() {
  return `
    <section class="modal-screen processing-screen" role="dialog" aria-modal="true" aria-labelledby="processing-title">
      <div class="processing-orbit">
        <span class="orbit-ring ring-one"></span>
        <span class="orbit-ring ring-two"></span>
        <div class="processing-cup">
          <img src="${state.draft?.sourceUrl || "/sample-cup.svg"}" alt="" />
        </div>
        <span class="scan-line"></span>
        <i class="scan-spark s1">✦</i><i class="scan-spark s2">✦</i><i class="scan-spark s3">✦</i>
      </div>
      <div class="processing-copy">
        <p class="eyebrow">BEAN VISION</p>
        <h2 id="processing-title">${state.processingProgress < 70 ? "正在找到咖啡主角…" : "正在读懂这一杯…"}</h2>
        <p>${state.processingProgress < 70 ? "自动抠图，杯沿也会仔细照顾" : "品类、品牌和场景标签马上就好"}</p>
        <div class="progress-track"><span style="width:${Math.max(8, state.processingProgress)}%"></span></div>
        <small>${Math.round(state.processingProgress)}%</small>
      </div>
    </section>
  `;
}

function renderReview() {
  const draft = state.draft;
  const groups = [
    { label: "品类", options: ["美式", "拿铁", "澳白", "手冲", "冷萃"] },
    { label: "品牌", options: ["独立咖啡店", "Manner", "M Stand", "瑞幸咖啡"] },
    { label: "场景", options: ["早餐搭子", "下午咖啡", "工作续航", "散步偶遇"] }
  ];
  return `
    <section class="modal-screen review-screen" role="dialog" aria-modal="true" aria-labelledby="review-title">
      <header class="review-top">
        <button class="icon-button" data-action="close-modal" type="button" aria-label="取消记录">${icon("close")}</button>
        <div><span>2 / 2</span><h2 id="review-title">确认这一杯</h2></div>
        <button class="text-button" data-action="save-record" type="button">保存</button>
      </header>
      <div class="review-scroll">
        <div class="cutout-card">
          <div class="cutout-halo"></div>
          <span class="cutout-label">${icon("sparkle", 16)} 主体已抠好</span>
          <img src="${draft.image}" alt="自动抠图后的咖啡主体" />
          <button class="edit-cutout" type="button" data-action="show-prototype-tip">${icon("edit", 16)} 修边</button>
          <span class="doodle doodle-a">✦</span><span class="doodle doodle-b">●</span>
        </div>
        <section class="tag-editor" aria-labelledby="tag-title">
          <div class="tag-title-row">
            <div><p class="eyebrow">AI TAGS</p><h3 id="tag-title">我猜是这些</h3></div>
            <span>${icon("sparkle", 15)} 可修正</span>
          </div>
          ${groups
            .map(
              (group) => `
                <div class="tag-group">
                  <span class="tag-group-label">${group.label}</span>
                  <div class="tag-options">
                    ${group.options
                      .map(
                        (option) => `
                          <button class="tag-chip ${draft.tags.includes(option) ? "is-selected" : ""}" data-tag="${option}" type="button">
                            ${draft.tags.includes(option) ? icon("check", 14) : ""}${option}
                          </button>
                        `
                      )
                      .join("")}
                  </div>
                </div>
              `
            )
            .join("")}
          <form class="custom-tag-form" id="custom-tag-form">
            <input id="custom-tag" maxlength="12" placeholder="添加更多标签" aria-label="添加更多标签" />
            <button type="submit" aria-label="添加标签">${icon("plus", 18)}</button>
          </form>
          ${
            draft.customTags.length
              ? `<div class="custom-tags">${draft.customTags
                  .map((tag) => `<button type="button" data-custom-tag="${tag}"># ${tag} ${icon("close", 12)}</button>`)
                  .join("")}</div>`
              : ""
          }
        </section>
        <label class="note-field">
          <span>给这一杯留句话 <small>可选</small></span>
          <textarea id="note-input" maxlength="60" placeholder="比如：奶泡很绵，今天的惊喜。">${draft.note || ""}</textarea>
        </label>
        <button class="save-button" data-action="save-record" type="button">
          ${icon("calendar", 20)} 放进咖啡日历
        </button>
      </div>
    </section>
  `;
}

function renderDetail() {
  const record = state.selectedRecord;
  if (!record) return "";
  return `
    <div class="sheet-backdrop" data-action="close-modal"></div>
    <section class="detail-sheet" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <span class="sheet-handle"></span>
      <button class="sheet-close" data-action="close-modal" type="button" aria-label="关闭">${icon("close", 20)}</button>
      <div class="detail-visual tone-${record.tone || "orange"}">
        <img src="${record.image}" alt="${record.type}" />
        <span>${icon("sparkle", 17)} ${record.date.slice(5).replace("-", "月")}日</span>
      </div>
      <p class="eyebrow">COFFEE MEMORY</p>
      <h2 id="detail-title">${record.type}</h2>
      <p class="detail-meta">${record.brand} · ${record.time}</p>
      <div class="detail-tags">${record.tags.map((tag) => `<span># ${tag}</span>`).join("")}</div>
      ${record.note ? `<blockquote>“${record.note}”</blockquote>` : ""}
      <div class="detail-caffeine">${icon("droplet", 18)}<span><strong>${record.caffeine} mg</strong>咖啡因估算</span></div>
    </section>
  `;
}

function renderInstall() {
  return `
    <div class="sheet-backdrop" data-action="close-modal"></div>
    <section class="install-sheet" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <span class="sheet-handle"></span>
      <button class="sheet-close" data-action="close-modal" type="button" aria-label="关闭安装说明">${icon("close", 20)}</button>
      <div class="install-mark">${mascot("proud")}<span>${icon("download", 25)}</span></div>
      <p class="eyebrow">HOME SCREEN APP</p>
      <h2 id="install-title">把豆记装进手机</h2>
      <p class="install-lead">装好后会像普通 App 一样从桌面打开，记录保存在这台手机里。</p>
      ${
        deferredInstallPrompt
          ? `<button class="native-install-button" data-action="browser-install" type="button">${icon("download", 19)} 立即安装</button>`
          : ""
      }
      <ol class="install-steps">
        <li><span>1</span><p><strong>iPhone · Safari</strong>点底部的 ${icon("share", 16)} 分享按钮</p></li>
        <li><span>2</span><p>向下找到并点按<strong>“添加到主屏幕”</strong></p></li>
        <li><span>3</span><p>右上角点<strong>“添加”</strong>，以后直接从桌面打开</p></li>
      </ol>
      <p class="android-tip">Android：在 Chrome 菜单中选择“安装应用”或“添加到主屏幕”。</p>
    </section>
  `;
}

function bindEvents() {
  app.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      state.view = button.dataset.view;
      render();
    });
  });
  app.querySelectorAll('[data-action="start-record"]').forEach((button) => {
    button.addEventListener("click", startRecord);
  });
  app.querySelector('[data-action="previous-month"]')?.addEventListener("click", () => changeMonth(-1));
  app.querySelector('[data-action="next-month"]')?.addEventListener("click", () => changeMonth(1));
  app.querySelectorAll("[data-record-id]").forEach((button) => {
    button.addEventListener("click", () => showRecord(button.dataset.recordId));
  });
  app.querySelectorAll('[data-action="close-modal"]').forEach((button) => {
    button.addEventListener("click", closeModal);
  });
  app.querySelector('[data-action="use-sample"]')?.addEventListener("click", useSample);
  app.querySelectorAll('input[type="file"]').forEach((input) => {
    input.addEventListener("change", () => processFile(input.files?.[0]));
  });
  app.querySelectorAll("[data-tag]").forEach((button) => {
    button.addEventListener("click", () => toggleTag(button.dataset.tag));
  });
  app.querySelector("#custom-tag-form")?.addEventListener("submit", addCustomTag);
  app.querySelectorAll("[data-custom-tag]").forEach((button) => {
    button.addEventListener("click", () => removeCustomTag(button.dataset.customTag));
  });
  app.querySelectorAll('[data-action="save-record"]').forEach((button) => {
    button.addEventListener("click", saveRecord);
  });
  app.querySelector('[data-action="show-prototype-tip"]')?.addEventListener("click", () => {
    showToast("修边画笔将在视觉识别服务接入后开放");
  });
  app.querySelector('[data-action="install-app"]')?.addEventListener("click", () => {
    state.modal = "install";
    render();
  });
  app.querySelector('[data-action="browser-install"]')?.addEventListener("click", installFromBrowser);
  app.querySelector("#note-input")?.addEventListener("input", (event) => {
    state.draft.note = event.target.value;
  });
}

async function installFromBrowser() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  state.modal = null;
  render();
  if (outcome === "accepted") showToast("豆记正在安装到手机");
}

function startRecord() {
  state.modal = "capture";
  state.draft = null;
  render();
}

function closeModal(event) {
  if (event?.target?.classList.contains("sheet-backdrop") || event?.currentTarget) {
    state.modal = null;
    state.selectedRecord = null;
    render();
  }
}

function changeMonth(delta) {
  state.visibleDate = new Date(
    state.visibleDate.getFullYear(),
    state.visibleDate.getMonth() + delta,
    1
  );
  render();
}

function showRecord(id) {
  state.selectedRecord = state.records.find((record) => record.id === id);
  state.modal = "detail";
  render();
}

async function useSample() {
  state.draft = {
    sourceUrl: "/sample-cup.svg",
    image: "/sample-cup.svg",
    tags: ["拿铁", "独立咖啡店", "下午咖啡"],
    customTags: [],
    note: "",
    tone: "orange"
  };
  state.modal = "processing";
  state.processingProgress = 12;
  render();
  await animatePrototypeProcessing();
}

async function animatePrototypeProcessing() {
  for (const progress of [28, 47, 68, 84, 100]) {
    await new Promise((resolve) => setTimeout(resolve, 220));
    state.processingProgress = progress;
    if (state.modal !== "processing") return;
    render();
  }
  await new Promise((resolve) => setTimeout(resolve, 180));
  state.modal = "review";
  render();
}

async function processFile(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    showToast("请选择 JPG、PNG 或 WebP 图片");
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    showToast("图片超过 20MB，请换一张小一点的");
    return;
  }

  const sourceUrl = URL.createObjectURL(file);
  state.draft = {
    sourceUrl,
    image: sourceUrl,
    tags: suggestTags(file.name),
    customTags: [],
    note: "",
    tone: "orange"
  };
  state.modal = "processing";
  state.processingProgress = 6;
  render();

  try {
    const { removeBackground } = await import("@imgly/background-removal");
    const result = await removeBackground(file, {
      model: "isnet_quint8",
      device: "cpu",
      output: { format: "image/png", quality: 1, type: "foreground" },
      progress: (_key, current, total) => {
        if (!total) return;
        state.processingProgress = Math.min(82, Math.max(8, (current / total) * 78));
        const bar = app.querySelector(".progress-track span");
        const percent = app.querySelector(".processing-copy small");
        if (bar) bar.style.width = `${state.processingProgress}%`;
        if (percent) percent.textContent = `${Math.round(state.processingProgress)}%`;
      }
    });
    state.draft.image = await makeThumbnail(result);
    state.processingProgress = 88;
    render();
    await new Promise((resolve) => setTimeout(resolve, 420));
    state.processingProgress = 100;
    render();
    await new Promise((resolve) => setTimeout(resolve, 260));
    state.modal = "review";
    render();
  } catch (error) {
    console.error("Background removal failed", error);
    state.draft.image = await makeThumbnail(file);
    state.processingProgress = 100;
    state.modal = "review";
    render();
    showToast("抠图模型暂未完成，已保留原图继续记录");
  }
}

async function makeThumbnail(blob) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  image.src = url;
  await image.decode();
  const scale = Math.min(1, 420 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return canvas.toDataURL("image/webp", 0.82);
}

function toggleTag(tag) {
  const selected = state.draft.tags.includes(tag);
  if (selected) {
    state.draft.tags = state.draft.tags.filter((item) => item !== tag);
  } else {
    const groupLookup = {
      美式: 0, 拿铁: 0, 澳白: 0, 手冲: 0, 冷萃: 0,
      独立咖啡店: 1, Manner: 1, "M Stand": 1, 瑞幸咖啡: 1,
      早餐搭子: 2, 下午咖啡: 2, 工作续航: 2, 散步偶遇: 2
    };
    state.draft.tags = state.draft.tags.filter((item) => groupLookup[item] !== groupLookup[tag]);
    state.draft.tags.push(tag);
  }
  render();
}

function addCustomTag(event) {
  event.preventDefault();
  const input = event.currentTarget.querySelector("input");
  const value = input.value.trim().replace(/^#/, "");
  if (!value || state.draft.customTags.includes(value)) return;
  state.draft.customTags.push(value);
  render();
}

function removeCustomTag(tag) {
  state.draft.customTags = state.draft.customTags.filter((item) => item !== tag);
  render();
}

function saveRecord() {
  const type = state.draft.tags.find((tag) => ["美式", "拿铁", "澳白", "手冲", "冷萃"].includes(tag)) || "咖啡";
  const brand =
    state.draft.tags.find((tag) => ["独立咖啡店", "Manner", "M Stand", "瑞幸咖啡"].includes(tag)) ||
    "未记录品牌";
  const record = {
    id: `record-${Date.now()}`,
    date: toDateKey(today),
    time: new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(today),
    type,
    brand,
    tags: [...state.draft.tags, ...state.draft.customTags],
    note: state.draft.note,
    image: state.draft.image,
    tone: ["orange", "lime", "purple", "blue"][state.records.length % 4],
    caffeine: estimateCaffeine(type)
  };
  state.records.push(record);
  saveRecords();
  state.visibleDate = new Date(today.getFullYear(), today.getMonth(), 1);
  state.view = "calendar";
  state.modal = null;
  render();
  celebrate();
}

function showToast(message) {
  const toast = app.querySelector("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
}

function celebrate() {
  showToast("这杯已经放进咖啡日历啦！");
  const layer = app.querySelector(".confetti-layer");
  if (!layer) return;
  const colors = ["#ff793d", "#a4db38", "#6f5ce7", "#19a7a0", "#ffcf3f"];
  layer.innerHTML = Array.from(
    { length: 22 },
    (_, index) =>
      `<i style="--x:${(index * 37) % 100}%;--r:${index * 29}deg;--c:${colors[index % colors.length]};--d:${(index % 5) * 0.05}s"></i>`
  ).join("");
  window.setTimeout(() => (layer.innerHTML = ""), 1400);
}

render();

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  showToast("豆记已经装好啦！");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
