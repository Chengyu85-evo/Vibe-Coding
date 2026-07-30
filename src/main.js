import "./styles.css";
import {
  BRAND_OPTIONS,
  CATEGORY_OPTIONS,
  STATUS_OPTIONS,
  suggestTags,
  toDateKey
} from "./calendar.js";
import { calculateCaptureSize, calculateCoverCrop } from "./camera.js";
import { makeCleanForegroundWithReference } from "./foreground.js";
import { deletePersistedRecord, loadRecords, persistRecord } from "./records.js";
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
  selectedRecords: [],
  pendingRecordDate: null,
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
    button.addEventListener("click", () => startRecord());
  });
  app.querySelectorAll('[data-action="start-record-date"]').forEach((button) => {
    button.addEventListener("click", () => startRecord(button.dataset.recordDate));
  });
  app.querySelector('[data-action="previous-month"]')?.addEventListener("click", () => changeMonth(-1));
  app.querySelector('[data-action="next-month"]')?.addEventListener("click", () => changeMonth(1));
  app.querySelectorAll("[data-record-id]").forEach((button) => {
    button.addEventListener("click", () => showRecord(button.dataset.recordId));
  });
  app.querySelectorAll('[data-action="close-modal"]').forEach((button) => {
    button.addEventListener("click", closeModal);
  });
  app.querySelector(".detail-carousel")?.addEventListener("scroll", updateDetailPagination, {
    passive: true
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
  app.querySelector('[data-action="delete-record"]')?.addEventListener("click", (event) => {
    deleteRecord(event.currentTarget.dataset.deleteRecordId);
  });
}

function updateDetailPagination(event) {
  const carousel = event.currentTarget;
  const activeIndex = Math.round(carousel.scrollLeft / Math.max(1, carousel.clientWidth));
  app.querySelectorAll(".detail-swipe-hint i").forEach((dot, index) => {
    dot.classList.toggle("is-active", index === activeIndex);
  });
  const activeSlide = carousel.querySelectorAll(".detail-slide")[activeIndex];
  const deleteButton = app.querySelector('[data-action="delete-record"]');
  if (activeSlide && deleteButton) {
    deleteButton.dataset.deleteRecordId = activeSlide.dataset.detailRecordId;
  }
}

async function startRecord(recordDate = toDateKey(new Date())) {
  stopCamera();
  state.pendingRecordDate = recordDate;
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
    const video = app.querySelector("#camera-preview");
    if (!video) throw new Error("Camera preview is unavailable");
    video.srcObject = cameraStream;
    await waitForVideoFrame(video);
    if (requestVersion !== cameraRequestVersion || state.modal !== "capture") return;

    state.cameraStatus = "ready";
    app.querySelector(".camera-stage")?.classList.add("is-live");
    app.querySelector('[data-action="capture-photo"]')?.removeAttribute("disabled");
    app.querySelector('[data-action="flip-camera"]')?.removeAttribute("disabled");
  } catch {
    if (requestVersion !== cameraRequestVersion || state.modal !== "capture") return;
    stopCamera();
    state.cameraStatus = "fallback";
    render();
  }
}

function waitForVideoFrame(video, timeoutMs = 3500) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let frameCallbackId = null;

    const cleanup = () => {
      video.removeEventListener("loadeddata", requestFrame);
      video.removeEventListener("playing", requestFrame);
      window.clearTimeout(timeoutId);
      if (frameCallbackId !== null && video.cancelVideoFrameCallback) {
        video.cancelVideoFrameCallback(frameCallbackId);
      }
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2) {
        resolve();
      } else {
        reject(new Error("Camera did not provide a usable frame"));
      }
    };
    const requestFrame = () => {
      if (settled || video.readyState < 2 || !video.videoWidth) return;
      if (typeof video.requestVideoFrameCallback === "function") {
        frameCallbackId = video.requestVideoFrameCallback(finish);
      } else {
        window.requestAnimationFrame(() => window.requestAnimationFrame(finish));
      }
    };
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Camera frame timed out"));
    }, timeoutMs);

    video.addEventListener("loadeddata", requestFrame);
    video.addEventListener("playing", requestFrame);
    video.play().then(requestFrame).catch((error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    });
    requestFrame();
  });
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
  const stage = app.querySelector(".camera-stage");
  if (cameraStream && state.cameraStatus === "ready" && video?.videoWidth && stage) {
    const crop = calculateCoverCrop(
      video.videoWidth,
      video.videoHeight,
      stage.clientWidth,
      stage.clientHeight
    );
    const captureSize = calculateCaptureSize(crop.width, crop.height);
    const canvas = document.createElement("canvas");
    canvas.width = captureSize.width;
    canvas.height = captureSize.height;
    const context = canvas.getContext("2d");
    if (state.cameraFacingMode === "user") {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(
      video,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      canvas.width,
      canvas.height
    );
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
    state.selectedRecords = [];
    state.pendingRecordDate = null;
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
  state.selectedRecords = state.selectedRecord
    ? [
        state.selectedRecord,
        ...state.records.filter(
          (record) => record.date === state.selectedRecord.date && record.id !== state.selectedRecord.id
        )
      ]
    : [];
  state.modal = state.selectedRecord ? "detail" : null;
  render();
}

async function deleteRecord(recordId) {
  const record = state.records.find((item) => item.id === recordId);
  if (!record) return;
  if (!window.confirm(`删除 ${record.date.replaceAll("-", ".")} 的这杯${record.type}？`)) return;

  const remainingRecords = state.records.filter((item) => item.id !== recordId);
  try {
    await deletePersistedRecord(recordId, remainingRecords);
  } catch {
    showToast("这杯暂时没删除成功，请再试一次");
    return;
  }

  state.records = remainingRecords;
  state.selectedRecords = state.selectedRecords.filter((item) => item.id !== recordId);
  state.selectedRecord = state.selectedRecords[0] || null;
  state.modal = state.selectedRecords.length ? "detail" : null;
  render();
  showToast("这杯已经从日历中删除");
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
    capturedAt,
    recordDate: state.pendingRecordDate || toDateKey(capturedAt)
  };
  state.modal = "processing";
  state.processingProgress = 0;
  state.processingLabel = "正在准备照片…";
  render();
  await waitForProcessingPreview();

  try {
    const { removeBackground } = await import("@imgly/background-removal");
    state.processingLabel = "正在识别咖啡主体…";
    render();
    const result = await removeBackground(file, {
      model: "isnet_quint8",
      device: "cpu",
      proxyToWorker: false,
      output: { format: "image/png", quality: 1, type: "foreground" },
      progress: (_key, current, total) => {
        if (!total || state.modal !== "processing") return;
        state.processingProgress = Math.min(96, Math.max(2, (current / total) * 96));
        const progress = app.querySelector(".progress-track span");
        if (progress) progress.style.width = `${state.processingProgress}%`;
      }
    });
    state.processingLabel = "正在清理背景碎片…";
    render();
    const cleanedForeground = await makeCleanForegroundWithReference(result, file);
    state.draft.image = cleanedForeground.image;
    state.draft.outlineMask = cleanedForeground.outlineMask;
  } catch (error) {
    console.error("Coffee subject extraction failed", error);
    state.draft = null;
    state.modal = "capture";
    state.cameraStatus = "fallback";
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }

  if (!state.draft) {
    render();
    showToast("没有识别出完整的咖啡，请重拍或从相册换一张");
    return;
  }

  state.processingProgress = 100;
  state.modal = "review";
  render();
}

async function waitForProcessingPreview() {
  const preview = app.querySelector(".processing-photo img");
  if (!preview) return;

  try {
    await Promise.race([
      preview.decode(),
      new Promise((resolve) => window.setTimeout(resolve, 1600))
    ]);
  } catch {
    // Image processing below will surface a useful retry state if the source is invalid.
  }

  await new Promise((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
  });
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
  if (subject) {
    OUTLINE_STYLES.forEach((style) => subject.classList.remove(`outline-${style}`));
    subject.classList.add(`outline-${state.draft.outlineStyle}`);
  }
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
  const recordDate = state.draft.recordDate || toDateKey(now);
  const [recordYear, recordMonth] = recordDate.split("-").map(Number);
  const record = {
    id: `record-${now.getTime()}-${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`,
    date: recordDate,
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
    outlineMask: state.draft.outlineMask,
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
  state.visibleDate = new Date(recordYear, recordMonth - 1, 1);
  state.view = "calendar";
  state.modal = null;
  state.draft = null;
  state.pendingRecordDate = null;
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
    navigator.serviceWorker.register("/sw.js?v=10").catch(() => {});
  });
}
