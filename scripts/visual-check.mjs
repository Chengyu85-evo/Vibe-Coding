import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const artifactsDir = new URL("../artifacts/", import.meta.url);
await mkdir(artifactsDir, { recursive: true });
const artifactPath = (filename) => fileURLToPath(new URL(filename, artifactsDir));

const server = await createServer({
  root,
  server: { host: "127.0.0.1", port: 0 }
});
await server.listen();
const address = server.httpServer.address();
const baseUrl = `http://127.0.0.1:${address.port}/`;

const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]
});

const findings = {
  console: [],
  mobile: {},
  wideMobile: {},
  cameraLayouts: [],
  detailLayouts: []
};

function watch(page, label) {
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) {
      findings.console.push(`${label} ${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => findings.console.push(`${label} pageerror: ${error.message}`));
}

try {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const mobile = await context.newPage();
  watch(mobile, "375");
  await mobile.goto(baseUrl, { waitUntil: "networkidle" });

  const initialCount = await mobile.locator(".month-count strong").innerText();
  const initialRecordCount = await mobile.locator("[data-record-id]").count();
  const sampleCopyCount = await mobile.getByText(/示例|用示例试试|主体已抠好/).count();
  const emptyTodayMarker = await mobile.locator(".calendar-day.is-today .cup-empty").count();
  await mobile.screenshot({ path: artifactPath("real-01-empty-calendar.png"), fullPage: true });

  await mobile.getByRole("button", { name: "下个月" }).click();
  const futureDateState = await mobile.evaluate(() => {
    const futureDays = [...document.querySelectorAll(".calendar-day.is-future")];
    return {
      count: futureDays.length,
      allDisabled: futureDays.every((day) => day.disabled)
    };
  });
  await mobile.getByRole("button", { name: "上个月" }).click();

  const backfillDate = await mobile.evaluate(() => {
    const todayKey = new Date().toLocaleDateString("sv-SE");
    return [...document.querySelectorAll(".calendar-day[data-record-date]")]
      .map((day) => day.dataset.recordDate)
      .filter((date) => date < todayKey)
      .at(-1);
  });
  await mobile.locator(`[data-record-date="${backfillDate}"]`).click();
  const [, backfillMonth, backfillDay] = backfillDate.split("-");
  const backfillTitle = `补记 ${Number(backfillMonth)}月${Number(backfillDay)}日`;
  await mobile.getByRole("dialog", { name: backfillTitle }).waitFor();
  const pastDateBackfill = {
    date: backfillDate,
    title: await mobile.locator("#capture-title").innerText()
  };
  await mobile.getByRole("button", { name: "关闭" }).click();

  await mobile.getByRole("button", { name: "记录一杯咖啡" }).click();
  await mobile.getByRole("dialog", { name: "记录新咖啡" }).waitFor();
  await mobile.waitForFunction(() => {
    const button = document.querySelector('[data-action="flip-camera"]');
    return button && !button.disabled;
  });
  const galleryHasCaptureAttribute = await mobile
    .locator("#camera-gallery-input")
    .evaluate((input) => input.hasAttribute("capture"));
  const rearCameraCaptureMode = await mobile
    .locator("#camera-capture-input")
    .getAttribute("capture");
  await mobile.getByRole("button", { name: "切换到前置摄像头" }).click();
  await mobile.waitForFunction(() => {
    const button = document.querySelector('[data-action="flip-camera"]');
    return button?.getAttribute("aria-label") === "切换到后置摄像头" && !button.disabled;
  });
  const frontCameraActive = await mobile.locator(".camera-stage").evaluate((stage) => ({
    mirrored: stage.classList.contains("is-front"),
    captureMode: document.querySelector("#camera-capture-input")?.getAttribute("capture")
  }));
  await mobile.screenshot({ path: artifactPath("real-02-camera.png") });

  await mobile
    .locator("#camera-gallery-input")
    .setInputFiles(fileURLToPath(new URL("../public/icon-192.png", import.meta.url)));
  await mobile.getByRole("dialog", { name: /正在准备照片|正在识别咖啡主体/ }).waitFor();
  await mobile.waitForFunction(
    () => document.querySelector(".processing-photo img")?.naturalWidth > 0
  );
  const processingImageFit = await mobile.evaluate(() => {
    let frame = document.querySelector(".processing-photo");
    let isStyleProbe = false;
    if (!frame) {
      frame = document.createElement("div");
      frame.className = "processing-photo";
      frame.innerHTML = "<img alt=''>";
      document.body.append(frame);
      isStyleProbe = true;
    }
    const image = frame.querySelector("img");
    const result = {
      objectFit: getComputedStyle(image).objectFit,
      loaded: image.naturalWidth > 0,
      fillsFrame:
        Math.round(image.getBoundingClientRect().width) === frame.clientWidth &&
        Math.round(image.getBoundingClientRect().height) === frame.clientHeight
    };
    if (isStyleProbe) frame.remove();
    return result;
  });
  await mobile.getByRole("dialog", { name: "确认这一杯" }).waitFor({ timeout: 90000 });
  const generatedCutout = await mobile.locator(".cutout-subject img").getAttribute("src");
  if (generatedCutout?.startsWith("data:image/")) {
    const [, encodedCutout] = generatedCutout.split(",");
    await writeFile(artifactPath("real-03-generated-cutout.png"), Buffer.from(encodedCutout, "base64"));
  }
  const generatedContourStyle = await mobile.locator(".sticker-contour").getAttribute("style");
  const generatedContour = generatedContourStyle?.match(/url\('([^']+)'\)/)?.[1];
  if (generatedContour?.startsWith("data:image/")) {
    const [, encodedContour] = generatedContour.split(",");
    await writeFile(
      artifactPath("real-03-closed-contour.png"),
      Buffer.from(encodedContour, "base64")
    );
  }
  const cutoutGeometry = await mobile.evaluate(() => {
    const card = document.querySelector(".cutout-card").getBoundingClientRect();
    const subject = document.querySelector(".cutout-subject").getBoundingClientRect();
    const image = document.querySelector(".cutout-subject img");
    const imageRect = image.getBoundingClientRect();
    return {
      card: { top: card.top, right: card.right, bottom: card.bottom, left: card.left },
      subject: {
        top: subject.top,
        right: subject.right,
        bottom: subject.bottom,
        left: subject.left
      },
      image: {
        top: imageRect.top,
        right: imageRect.right,
        bottom: imageRect.bottom,
        left: imageRect.left,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight
      },
      contained:
        imageRect.top >= card.top &&
        imageRect.right <= card.right &&
        imageRect.bottom <= card.bottom &&
        imageRect.left >= card.left
    };
  });
  await mobile.screenshot({ path: artifactPath("real-03-record-review.png"), fullPage: true });

  const beforeOutline = await mobile.locator(".cutout-subject").getAttribute("class");
  const beforeStickerStyle = await mobile.locator(".cutout-subject").evaluate((subject) => ({
    outlineColor: getComputedStyle(subject.querySelector(".sticker-contour")).backgroundColor,
    filter: getComputedStyle(subject.querySelector("img")).filter,
    contourCount: subject.querySelectorAll(".sticker-contour").length,
    maskImage:
      getComputedStyle(subject.querySelector(".sticker-contour")).webkitMaskImage ||
      getComputedStyle(subject.querySelector(".sticker-contour")).maskImage
  }));
  await mobile.getByRole("button", { name: /换描边/ }).click();
  const afterOutline = await mobile.locator(".cutout-subject").getAttribute("class");
  const afterStickerStyle = await mobile.locator(".cutout-subject").evaluate((subject) => ({
    outlineColor: getComputedStyle(subject.querySelector(".sticker-contour")).backgroundColor,
    filter: getComputedStyle(subject.querySelector("img")).filter,
    contourCount: subject.querySelectorAll(".sticker-contour").length,
    maskImage:
      getComputedStyle(subject.querySelector(".sticker-contour")).webkitMaskImage ||
      getComputedStyle(subject.querySelector(".sticker-contour")).maskImage
  }));

  await mobile.getByRole("button", { name: "拿铁", exact: true }).click();
  await mobile.getByRole("button", { name: "Manner", exact: true }).click();
  await mobile.getByRole("button", { name: /放进日历/ }).click();
  await mobile.getByText("这杯已经放进咖啡日历啦！").waitFor();

  const finalCount = await mobile.locator(".month-count strong").innerText();
  await mobile.reload({ waitUntil: "networkidle" });
  const persistedCount = await mobile.locator(".month-count strong").innerText();
  const todayRecordVisible = await mobile.getByRole("button", { name: /拿铁/ }).count();
  const homepageStickerGeometry = await mobile.evaluate(() => {
    const photo = document.querySelector(".record-photo")?.getBoundingClientRect();
    const media = document.querySelector(".record-photo .sticker-media")?.getBoundingClientRect();
    const image = document.querySelector(".record-photo .sticker-media > img")?.getBoundingClientRect();
    const contour = document
      .querySelector(".record-photo .sticker-contour")
      ?.getBoundingClientRect();
    return {
      contained: Boolean(
        photo &&
          media &&
          image &&
          media.left >= photo.left &&
          media.top >= photo.top &&
          media.right <= photo.right &&
          media.bottom <= photo.bottom &&
          image.left >= photo.left &&
          image.top >= photo.top &&
          image.right <= photo.right &&
          image.bottom <= photo.bottom
      ),
      aligned: Boolean(
        image &&
          contour &&
          Math.abs(image.left - contour.left) < 0.5 &&
          Math.abs(image.top - contour.top) < 0.5 &&
          Math.abs(image.width - contour.width) < 0.5 &&
          Math.abs(image.height - contour.height) < 0.5
      )
    };
  });
  await mobile.screenshot({ path: artifactPath("real-04-saved-calendar.png"), fullPage: true });

  await mobile.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const openRequest = indexedDB.open("bean-day-coffee", 1);
        openRequest.onerror = () => reject(openRequest.error);
        openRequest.onsuccess = () => {
          const database = openRequest.result;
          const readRequest = database.transaction("records", "readonly").objectStore("records").getAll();
          readRequest.onerror = () => reject(readRequest.error);
          readRequest.onsuccess = () => {
            const [record] = readRequest.result;
            const transaction = database.transaction("records", "readwrite");
            transaction.objectStore("records").put({
              ...record,
              id: `${record.id}-second`,
              type: "美式",
              tags: ["美式", record.brand, record.status].filter(Boolean),
              tone: "purple",
              createdAt: record.createdAt + 1
            });
            transaction.oncomplete = () => {
              database.close();
              resolve();
            };
            transaction.onerror = () => reject(transaction.error);
          };
        };
      })
  );
  await mobile.reload({ waitUntil: "networkidle" });
  const multiRecordState = await mobile.evaluate(() => {
    const badge = document.querySelector(".record-count")?.getBoundingClientRect();
    const cup = document.querySelector(".calendar-day.has-coffee .cup-dot")?.getBoundingClientRect();
    return {
      badgeText: document.querySelector(".record-count")?.textContent,
      badgeInUpperRight: Boolean(
        badge &&
          cup &&
          badge.top < cup.top + cup.height / 2 &&
          badge.left > cup.left + cup.width / 2
      )
    };
  });
  await mobile.locator(".calendar-day.has-coffee").click();
  await mobile.getByRole("dialog", { name: /的咖啡记录/ }).waitFor();
  const detailState = await mobile.evaluate(() => {
    const carousel = document.querySelector(".detail-carousel");
    carousel.scrollTo({ left: carousel.clientWidth, behavior: "instant" });
    const visual = document.querySelector(".detail-visual")?.getBoundingClientRect();
    const media = document.querySelector(".detail-visual .sticker-media")?.getBoundingClientRect();
    const image = document.querySelector(".detail-visual .sticker-media > img")?.getBoundingClientRect();
    const contour = document.querySelector(".detail-visual .sticker-contour")?.getBoundingClientRect();
    return {
      slideCount: document.querySelectorAll(".detail-slide").length,
      handleCount: document.querySelectorAll(".sheet-handle").length,
      decorationCount: document.querySelectorAll(".detail-decoration").length,
      hasBackfillAction: Boolean(document.querySelector(".detail-add")),
      deleteInBottomRight: (() => {
        const sheet = document.querySelector(".detail-sheet").getBoundingClientRect();
        const button = document.querySelector(".detail-delete").getBoundingClientRect();
        return button.left > sheet.left + sheet.width / 2 && sheet.bottom - button.bottom < 70;
      })(),
      canScrollHorizontally: carousel.scrollWidth > carousel.clientWidth,
      scrolled: carousel.scrollLeft > 0,
      stickerContained: Boolean(
        visual &&
          media &&
          image &&
          media.left >= visual.left &&
          media.top >= visual.top &&
          media.right <= visual.right &&
          media.bottom <= visual.bottom &&
          image.left >= visual.left &&
          image.top >= visual.top &&
          image.right <= visual.right &&
          image.bottom <= visual.bottom
      ),
      stickerAligned: Boolean(
        image &&
          contour &&
          Math.abs(image.left - contour.left) < 0.5 &&
          Math.abs(image.top - contour.top) < 0.5 &&
          Math.abs(image.width - contour.width) < 0.5 &&
          Math.abs(image.height - contour.height) < 0.5
      )
    };
  });
  await mobile.waitForFunction(() =>
    document.querySelector('[data-action="delete-record"]')?.dataset.deleteRecordId?.endsWith("-second")
  );
  await mobile.screenshot({ path: artifactPath("real-05-multi-record-detail.png") });
  mobile.once("dialog", (dialog) => dialog.accept());
  await mobile.getByRole("button", { name: "删除", exact: true }).click();
  await mobile.waitForFunction(
    () =>
      document.querySelector(".month-count strong")?.textContent === "1" &&
      document.querySelectorAll(".detail-slide").length === 1
  );
  const deleteState = {
    remainingCount: await mobile.locator(".month-count strong").innerText(),
    remainingSlides: await mobile.locator(".detail-slide").count(),
    persistedAfterReload: null
  };
  await mobile.getByRole("button", { name: "关闭" }).click();
  await mobile.reload({ waitUntil: "networkidle" });
  deleteState.persistedAfterReload = await mobile.locator(".month-count strong").innerText();

  await mobile.getByRole("button", { name: /回顾/ }).click();
  await mobile.getByText("品类偏好").waitFor();
  const reviewMannerVisible = await mobile.getByText("Manner", { exact: true }).count();
  await mobile.screenshot({ path: artifactPath("real-06-review.png"), fullPage: true });

  const layout = await mobile.evaluate(() => ({
    viewport: window.innerWidth,
    content: document.documentElement.scrollWidth,
    bottomNavVisible: getComputedStyle(document.querySelector(".bottom-nav")).display !== "none",
    safeBottom: getComputedStyle(document.querySelector(".bottom-nav")).paddingBottom
  }));

  findings.mobile = {
    title: await mobile.title(),
    initialCount,
    initialRecordCount,
    sampleCopyCount,
    emptyTodayMarker,
    futureDateState,
    pastDateBackfill,
    finalCount,
    persistedCount,
    todayRecordVisible,
    homepageStickerGeometry,
    reviewMannerVisible,
    processingImageFit,
    cutoutGeometry,
    multiRecordState,
    detailState,
    deleteState,
    outlineChanged: beforeOutline !== afterOutline,
    stickerStyle: {
      before: beforeStickerStyle,
      after: afterStickerStyle,
      solidColorChanged: beforeStickerStyle.outlineColor !== afterStickerStyle.outlineColor
    },
    galleryHasCaptureAttribute,
    rearCameraCaptureMode,
    frontCameraActive,
    layout
  };
  await context.close();

  const wideContext = await browser.newContext({
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const wide = await wideContext.newPage();
  watch(wide, "430");
  await wide.goto(baseUrl, { waitUntil: "networkidle" });
  findings.wideMobile = await wide.evaluate(() => ({
    viewport: window.innerWidth,
    content: document.documentElement.scrollWidth,
    calendarWidth: Math.round(document.querySelector(".calendar-card").getBoundingClientRect().width)
  }));
  await wide.screenshot({ path: artifactPath("real-07-wide-empty.png"), fullPage: true });
  await wideContext.close();

  for (const viewport of [
    { width: 320, height: 568, scale: 2 },
    { width: 393, height: 852, scale: 3 },
    { width: 430, height: 932, scale: 3 },
    { width: 440, height: 956, scale: 3 }
  ]) {
    const cameraContext = await browser.newContext({
      viewport,
      deviceScaleFactor: viewport.scale,
      isMobile: true,
      hasTouch: true
    });
    const cameraPage = await cameraContext.newPage();
    watch(cameraPage, `camera-${viewport.width}`);
    await cameraPage.goto(baseUrl, { waitUntil: "networkidle" });
    await cameraPage.getByRole("button", { name: "记录一杯咖啡" }).click();
    await cameraPage.getByRole("dialog", { name: "记录新咖啡" }).waitFor();
    await cameraPage.waitForFunction(
      () => !document.querySelector('[data-action="capture-photo"]')?.disabled
    );
    const cameraLayout = await cameraPage.evaluate(() => {
      const screen = document.querySelector(".camera-screen").getBoundingClientRect();
      const stage = document.querySelector(".camera-stage").getBoundingClientRect();
      const actions = document.querySelector(".camera-actions").getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        contentWidth: document.documentElement.scrollWidth,
        screenLeft: Math.round(screen.left),
        screenWidth: Math.round(screen.width),
        screenHeight: Math.round(screen.height),
        stageHeight: Math.round(stage.height),
        actionsBottom: Math.round(actions.bottom),
        galleryButton: Boolean(document.querySelector('[data-action="select-photo"]')),
        flipButton: Boolean(document.querySelector('[data-action="flip-camera"]')),
        shutterReady: !document.querySelector('[data-action="capture-photo"]')?.disabled
      };
    });
    findings.cameraLayouts.push({ ...viewport, ...cameraLayout });
    if (viewport.width === 440) {
      await cameraPage.screenshot({ path: artifactPath("real-08-iphone-17-pro-max-camera.png") });
    }
    await cameraContext.close();
  }

  for (const viewport of [
    { width: 320, height: 568, scale: 2 },
    { width: 440, height: 956, scale: 3 }
  ]) {
    const detailContext = await browser.newContext({
      viewport,
      deviceScaleFactor: viewport.scale,
      isMobile: true,
      hasTouch: true
    });
    const detailPage = await detailContext.newPage();
    watch(detailPage, `detail-${viewport.width}`);
    await detailPage.goto(baseUrl, { waitUntil: "networkidle" });
    await detailPage.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const request = indexedDB.open("bean-day-coffee", 1);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const database = request.result;
            const now = new Date();
            const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
            const transaction = database.transaction("records", "readwrite");
            transaction.objectStore("records").put({
              id: "layout-record",
              date,
              time: "10:30",
              type: "拿铁",
              brand: "Manner",
              status: "上午提神",
              tags: ["拿铁", "Manner", "上午提神"],
              image: "/icon-192.png",
              tone: "purple",
              outlineStyle: "clean",
              createdAt: 1
            });
            transaction.oncomplete = () => {
              database.close();
              resolve();
            };
            transaction.onerror = () => reject(transaction.error);
          };
        })
    );
    await detailPage.reload({ waitUntil: "networkidle" });
    await detailPage.locator(".calendar-day.has-coffee").click();
    await detailPage.locator(".detail-sheet").waitFor();
    await detailPage.waitForTimeout(300);
    const detailLayout = await detailPage.evaluate(() => {
      const sheet = document.querySelector(".detail-sheet").getBoundingClientRect();
      const actions = document.querySelector(".detail-actions").getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        contentWidth: document.documentElement.scrollWidth,
        sheetTop: Math.round(sheet.top),
        sheetBottom: Math.round(sheet.bottom),
        actionsBottom: Math.round(actions.bottom),
        deleteOnRight:
          document.querySelector(".detail-delete").getBoundingClientRect().left >
          document.querySelector(".detail-add").getBoundingClientRect().right
      };
    });
    findings.detailLayouts.push({ ...viewport, ...detailLayout });
    if (viewport.width === 440) {
      await detailPage.screenshot({ path: artifactPath("real-09-iphone-17-pro-max-detail.png") });
    }
    await detailContext.close();
  }
} finally {
  await browser.close();
  await server.close();
}

console.log(JSON.stringify(findings, null, 2));

if (
  findings.console.length ||
  findings.mobile.initialCount !== "0" ||
  findings.mobile.initialRecordCount !== 0 ||
  findings.mobile.sampleCopyCount !== 0 ||
  findings.mobile.emptyTodayMarker !== 1 ||
  findings.mobile.futureDateState.count === 0 ||
  !findings.mobile.futureDateState.allDisabled ||
  findings.mobile.pastDateBackfill.title !==
    `补记 ${Number(findings.mobile.pastDateBackfill.date.slice(5, 7))}月${Number(findings.mobile.pastDateBackfill.date.slice(8, 10))}日` ||
  findings.mobile.finalCount !== "1" ||
  findings.mobile.persistedCount !== "1" ||
  !findings.mobile.todayRecordVisible ||
  !findings.mobile.homepageStickerGeometry.contained ||
  !findings.mobile.homepageStickerGeometry.aligned ||
  !findings.mobile.reviewMannerVisible ||
  !findings.mobile.cutoutGeometry.contained ||
  findings.mobile.processingImageFit.objectFit !== "cover" ||
  !findings.mobile.processingImageFit.loaded ||
  !findings.mobile.processingImageFit.fillsFrame ||
  findings.mobile.multiRecordState.badgeText !== "2" ||
  !findings.mobile.multiRecordState.badgeInUpperRight ||
  findings.mobile.detailState.slideCount !== 2 ||
  findings.mobile.detailState.handleCount !== 0 ||
  findings.mobile.detailState.decorationCount !== 0 ||
  !findings.mobile.detailState.hasBackfillAction ||
  !findings.mobile.detailState.deleteInBottomRight ||
  !findings.mobile.detailState.canScrollHorizontally ||
  !findings.mobile.detailState.scrolled ||
  !findings.mobile.detailState.stickerContained ||
  !findings.mobile.detailState.stickerAligned ||
  findings.mobile.deleteState.remainingCount !== "1" ||
  findings.mobile.deleteState.remainingSlides !== 1 ||
  findings.mobile.deleteState.persistedAfterReload !== "1" ||
  !findings.mobile.outlineChanged ||
  findings.mobile.stickerStyle.before.filter !== "none" ||
  findings.mobile.stickerStyle.after.filter !== "none" ||
  findings.mobile.stickerStyle.before.contourCount !== 1 ||
  findings.mobile.stickerStyle.after.contourCount !== 1 ||
  !findings.mobile.stickerStyle.before.maskImage.includes("data:image/png") ||
  !findings.mobile.stickerStyle.after.maskImage.includes("data:image/png") ||
  !findings.mobile.stickerStyle.solidColorChanged ||
  findings.mobile.galleryHasCaptureAttribute ||
  findings.mobile.rearCameraCaptureMode !== "environment" ||
  !findings.mobile.frontCameraActive.mirrored ||
  findings.mobile.frontCameraActive.captureMode !== "user" ||
  findings.mobile.layout.content > findings.mobile.layout.viewport ||
  !findings.mobile.layout.bottomNavVisible ||
  findings.wideMobile.content > findings.wideMobile.viewport ||
  findings.cameraLayouts.some(
    (layout) =>
      layout.contentWidth > layout.viewportWidth ||
      layout.screenLeft !== 0 ||
      layout.screenWidth !== layout.viewportWidth ||
      layout.screenHeight < layout.viewportHeight ||
      layout.stageHeight < 250 ||
      layout.actionsBottom > layout.viewportHeight ||
      !layout.galleryButton ||
      !layout.flipButton ||
      !layout.shutterReady
  ) ||
  findings.detailLayouts.some(
    (layout) =>
      layout.contentWidth > layout.viewportWidth ||
      layout.sheetTop < 0 ||
      layout.sheetBottom > layout.viewportHeight ||
      layout.actionsBottom > layout.viewportHeight ||
      !layout.deleteOnRight
  )
) {
  process.exitCode = 1;
}
