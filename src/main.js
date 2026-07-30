import "./styles.css";
import {
  BRAND_OPTIONS,
  CATEGORY_OPTIONS,
  STATUS_OPTIONS,
  suggestTags,
  toDateKey
} from "./calendar.js";
import { loadRecords, persistRecord } from "./records.js";
import { OUTLINE_STYLES, renderApp } from "./ui.js";

const app = document.querySelector("#app");
let cameraStream = null;
let cameraRequestVersion = 0;

const state = {
  view: "calendar",
  visibleDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  records: [],
  modal: null,
  selectedRecord: null,
  draft: null,
  processingProgress: 0,
  processingLabel: "正在准备照片…",
  cameraStatus: "idle",
  cameraFacingMode: "environment",
  addingCustomTag: false,
  saving: false
};

function render() {
  app.innerHTML = renderApp(state, new Date());
  bindEvents();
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
  app.querySelector('[data-action="capture-photo"]')?.addEventListener("click", capturePhoto);
  app.querySelector('[data-action="select-photo"]')?.addEventListener("click", () => {
    app.querySelector("#camera-gallery-input")?.click();
  });
  app.querySelector('[data-action="flip-camera"]')?.addEventListener("click", flipCamera);
  app.querySelectorAll("#camera-gallery-input, #camera-capture-input").forEach((input) => {
    input.addEventListener("change", (event) => {
      const [file] = event.target.files || [];
      event.target.value = "";
      processFile(file);
    });
  });
  app.querySelectorAll("[data-tag-group]").forEach((button) => {
    button.addEventListener("click", () => selectTag(button));
  });
  app.querySelector('[data-action="change-outline"]')?.addEventListener("click", changeOutline);
  app.querySelector('[data-action="open-custom-tag"]')?.addEventListener("click", openCustomTag);
  app.querySelector("#custom-tag-form")?.addEventListener("submit", addCustomTag);
  app.querySelectorAll("[data-custom-tag]").forEach((button) => {
    button.addEventListener("click", () => removeCustomTag(button.dataset.customTag));
  });
  app.querySelector('[data-action="save-record"]')?.addEventListener("click", saveRecord);
}

async function startRecord() {
  stopCamera();
  state.modal = "capture";
  state.draft = null;
  state.cameraFacingMode = "environment";
  state.cameraStatus = "requesting";
  render();
  await startCamera();
}

async function requestCameraStream(facingMode) {
  const video = {
    facingMode: { exact: facingMode },
    width: { ideal: 1920 },
    height: { ideal: 1080 }
  };

  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio: false });
  } catch (error) {
    if (!["NotFoundError", "OverconstrainedError"].includes(error?.name)) throw error;
    return navigator.mediaDevices.getUserMedia({
      video: { ...video, facingMode: { ideal: facingMode } },
      audio: false
    });
  }
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    state.cameraStatus = "fallback";
    render();
    return;
  }

  const requestVersion = ++cameraRequestVersion;
  try {
    const requestedStream = await requestCameraStream(state.cameraFacingMode);
    if (requestVersion !== cameraRequestVersion || state.modal !== "capture") {
      requestedStream.getTracks().forEach((track) => track.stop());
      return;
    }
    cameraStream = requestedStream;
    state.cameraStatus = "ready";
    render();
    const video = app.querySelector("#camera-preview");
    if (video) {
      video.srcObject = cameraStream;
      await video.play().catch(() => {});
    }
  } catch {
    if (requestVersion !== cameraRequestVersion || state.modal !== "capture") return;
    state.cameraStatus = "fallback";
    render();
  }
}

function stopCamera() {
  cameraRequestVersion += 1;
  cameraStream?.getTracks().forEach((track) => track.stop());
  cameraStream = null;
}

async function flipCamera() {
  if (state.cameraStatus === "requesting") return;
  stopCamera();
  state.cameraFacingMode = state.cameraFacingMode === "environment" ? "user" : "environment";
  state.cameraStatus = "requesting";
  render();
  await startCamera();
}

async function capturePhoto() {
  const video = app.querySelector("#camera-preview");
  if (cameraStream && video?.videoWidth) {
    const maxEdge = 1800;
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (state.cameraFacingMode === "user") {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (blob) {
      stopCamera();
      await processFile(new File([blob], `coffee-${Date.now()}.jpg`, { type: "image/jpeg" }));
      return;
    }
  }
  app.querySelector("#camera-capture-input")?.click();
}

function closeModal(event) {
  if (event?.target?.classList.contains("sheet-backdrop") || event?.currentTarget) {
    stopCamera();
    state.modal = null;
    state.selectedRecord = null;
    state.addingCustomTag = false;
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
  state.selectedRecord = state.records.find((record) => record.id === id) || null;
  state.modal = state.selectedRecord ? "detail" : null;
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

  stopCamera();
  const capturedAt = new Date();
  const sourceUrl = URL.createObjectURL(file);
  state.draft = {
    sourceUrl,
    image: sourceUrl,
    selections: suggestTags(file.name, capturedAt),
    customTags: [],
    outlineStyle: "cream-purple",
    capturedAt
  };
  state.modal = "processing";
  state.processingProgress = 0;
  state.processingLabel = "正在准备照片…";
  render();

  try {
    const { removeBackground } = await import("@imgly/background-removal");
    state.processingLabel = "正在识别咖啡主体…";
    render();
    const result = await removeBackground(file, {
      model: "isnet_quint8",
      device: "cpu",
      output: { format: "image/png", quality: 1, type: "foreground" },
      progress: (_key, current, total) => {
        if (!total || state.modal !== "processing") return;
        state.processingProgress = Math.min(96, Math.max(2, (current / total) * 96));
        const progress = app.querySelector(".progress-track span");
        if (progress) progress.style.width = `${state.processingProgress}%`;
      }
    });
    state.draft.image = await makeThumbnail(result);
  } catch {
    state.draft.image = await makeThumbnail(file);
    state.draft.outlineStyle = "clean";
    state.draft.backgroundRemovalFailed = true;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }

  state.processingProgress = 100;
  state.modal = "review";
  render();
  if (state.draft.backgroundRemovalFailed) {
    showToast("自动抠图未完成，已保留原图供你继续记录");
  }
}

async function makeThumbnail(blob) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  image.src = url;
  await image.decode();
  const scale = Math.min(1, 960 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return canvas.toDataURL("image/webp", 0.84);
}

function selectTag(button) {
  const group = button.dataset.tagGroup;
  const value = button.dataset.tagValue;
  const current = state.draft.selections[group];
  state.draft.selections[group] = current === value ? "" : value;

  app.querySelectorAll(`[data-tag-group="${group}"]`).forEach((option) => {
    const selected = option.dataset.tagValue === state.draft.selections[group];
    option.classList.toggle("is-selected", selected);
    option.setAttribute("aria-pressed", String(selected));
  });
}

function changeOutline() {
  const current = state.draft.outlineStyle;
  const alternatives = OUTLINE_STYLES.filter((style) => style !== current);
  state.draft.outlineStyle = alternatives[Math.floor(Math.random() * alternatives.length)];
  const subject = app.querySelector(".cutout-subject");
  if (subject) subject.className = `cutout-subject outline-${state.draft.outlineStyle}`;
}

function openCustomTag() {
  state.addingCustomTag = true;
  render();
  app.querySelector("#custom-tag")?.focus();
}

function addCustomTag(event) {
  event.preventDefault();
  const input = event.currentTarget.querySelector("input");
  const value = input.value.trim().replace(/^#/, "");
  if (!value) return;
  if (!state.draft.customTags.includes(value)) state.draft.customTags.push(value);
  state.addingCustomTag = false;
  render();
}

function removeCustomTag(tag) {
  state.draft.customTags = state.draft.customTags.filter((item) => item !== tag);
  render();
}

async function saveRecord() {
  const { category, brand, status } = state.draft.selections;
  if (!category) {
    showToast("先选一个咖啡品类");
    return;
  }
  if (state.saving) return;

  state.saving = true;
  const now = new Date();
  const record = {
    id: `record-${now.getTime()}-${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`,
    date: toDateKey(now),
    time: new Intl.DateTimeFormat("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(now),
    type: category,
    brand,
    status,
    tags: [category, brand, status, ...state.draft.customTags].filter(Boolean),
    image: state.draft.image,
    tone: ["orange", "lime", "purple", "blue"][state.records.length % 4],
    outlineStyle: state.draft.outlineStyle,
    createdAt: now.getTime()
  };

  state.records.push(record);
  try {
    await persistRecord(record, state.records);
  } catch {
    state.records.pop();
    state.saving = false;
    showToast("这杯暂时没保存成功，请再试一次");
    return;
  }

  state.saving = false;
  state.visibleDate = new Date(now.getFullYear(), now.getMonth(), 1);
  state.view = "calendar";
  state.modal = null;
  state.draft = null;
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
  const colors = ["#ff7544", "#a8db43", "#8a63df", "#25aaa8", "#ffd34e"];
  layer.innerHTML = Array.from(
    { length: 20 },
    (_, index) =>
      `<i style="--x:${(index * 37) % 100}%;--r:${index * 29}deg;--c:${colors[index % colors.length]};--d:${(index % 5) * 0.05}s"></i>`
  ).join("");
  window.setTimeout(() => (layer.innerHTML = ""), 1400);
}

async function initialize() {
  state.records = await loadRecords();
  render();
}

initialize();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js?v=3").catch(() => {});
  });
}
