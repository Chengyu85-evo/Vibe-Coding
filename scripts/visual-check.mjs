import { mkdir } from "node:fs/promises";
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

const findings = { console: [], mobile: {}, wideMobile: {} };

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
  await mobile.screenshot({ path: artifactPath("real-01-empty-calendar.png"), fullPage: true });

  await mobile.getByRole("button", { name: "记录一杯咖啡" }).click();
  await mobile.getByRole("dialog", { name: "记录新咖啡" }).waitFor();
  await mobile.screenshot({ path: artifactPath("real-02-camera.png") });

  await mobile
    .locator("#camera-file-input")
    .setInputFiles(fileURLToPath(new URL("../public/icon-192.png", import.meta.url)));
  await mobile.getByRole("dialog", { name: "确认这一杯" }).waitFor({ timeout: 90000 });
  await mobile.screenshot({ path: artifactPath("real-03-record-review.png"), fullPage: true });

  const beforeOutline = await mobile.locator(".cutout-subject").getAttribute("class");
  await mobile.getByRole("button", { name: /换描边/ }).click();
  const afterOutline = await mobile.locator(".cutout-subject").getAttribute("class");

  await mobile.getByRole("button", { name: "拿铁", exact: true }).click();
  await mobile.getByRole("button", { name: "Manner", exact: true }).click();
  await mobile.getByRole("button", { name: /放进日历/ }).click();
  await mobile.getByText("这杯已经放进咖啡日历啦！").waitFor();

  const finalCount = await mobile.locator(".month-count strong").innerText();
  await mobile.reload({ waitUntil: "networkidle" });
  const persistedCount = await mobile.locator(".month-count strong").innerText();
  const todayRecordVisible = await mobile.getByRole("button", { name: /拿铁/ }).count();
  await mobile.screenshot({ path: artifactPath("real-04-saved-calendar.png"), fullPage: true });

  await mobile.getByRole("button", { name: /回顾/ }).click();
  await mobile.getByText("品类偏好").waitFor();
  const reviewMannerVisible = await mobile.getByText("Manner", { exact: true }).count();
  await mobile.screenshot({ path: artifactPath("real-05-review.png"), fullPage: true });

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
    finalCount,
    persistedCount,
    todayRecordVisible,
    reviewMannerVisible,
    outlineChanged: beforeOutline !== afterOutline,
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
  await wide.screenshot({ path: artifactPath("real-06-wide-empty.png"), fullPage: true });
  await wideContext.close();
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
  findings.mobile.finalCount !== "1" ||
  findings.mobile.persistedCount !== "1" ||
  !findings.mobile.todayRecordVisible ||
  !findings.mobile.reviewMannerVisible ||
  !findings.mobile.outlineChanged ||
  findings.mobile.layout.content > findings.mobile.layout.viewport ||
  !findings.mobile.layout.bottomNavVisible ||
  findings.wideMobile.content > findings.wideMobile.viewport
) {
  process.exitCode = 1;
}
