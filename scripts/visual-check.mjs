import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const artifactsDir = new URL("../artifacts/", import.meta.url);
await mkdir(artifactsDir, { recursive: true });
const artifactPath = (filename) => fileURLToPath(new URL(filename, artifactsDir));

const server = await createServer({
  root: fileURLToPath(new URL("../", import.meta.url)),
  server: { host: "127.0.0.1", port: 0 }
});
await server.listen();
const address = server.httpServer.address();
const baseUrl = `http://127.0.0.1:${address.port}/`;

const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
});

const findings = {
  console: [],
  mobile: {},
  wideMobile: {}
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
  const mobile = await browser.newPage({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  await watch(mobile, "375");
  await mobile.goto(baseUrl, { waitUntil: "networkidle" });
  await mobile.screenshot({ path: artifactPath("01-calendar.png"), fullPage: true });
  await mobile.screenshot({ path: artifactPath("01-calendar-viewport.png") });

  const initialCount = await mobile.locator(".streak-pill span").innerText();
  await mobile.getByRole("button", { name: "记录一杯咖啡" }).click();
  await mobile.getByRole("dialog", { name: "记录新咖啡" }).waitFor();
  await mobile.screenshot({ path: artifactPath("02-camera.png"), fullPage: true });
  await mobile.getByRole("button", { name: "用示例试试" }).click();
  await mobile.getByText("正在找到咖啡主角…").waitFor();
  await mobile.getByRole("dialog", { name: "确认这一杯" }).waitFor({ timeout: 5000 });
  await mobile.screenshot({ path: artifactPath("03-review.png"), fullPage: true });

  await mobile.getByRole("button", { name: "澳白", exact: true }).click();
  await mobile.getByLabel("添加更多标签").fill("周一续命");
  await mobile.getByRole("button", { name: "添加标签" }).click();
  await mobile.getByPlaceholder("比如：奶泡很绵，今天的惊喜。").fill("酸甜平衡，今天很喜欢。");
  await mobile.getByRole("button", { name: /放进咖啡日历/ }).click();
  await mobile.getByText("这杯已经放进咖啡日历啦！").waitFor();
  await mobile.screenshot({ path: artifactPath("04-saved.png"), fullPage: true });

  const finalCount = await mobile.locator(".streak-pill span").innerText();
  const todayRecordVisible = await mobile.getByRole("button", { name: /澳白/ }).count();
  const layout = await mobile.evaluate(() => ({
    viewport: window.innerWidth,
    content: document.documentElement.scrollWidth,
    h1: document.querySelectorAll("h1").length,
    bottomNavVisible: getComputedStyle(document.querySelector(".bottom-nav")).display !== "none",
    bottomNavOffset: Math.round(
      window.innerHeight - document.querySelector(".bottom-nav").getBoundingClientRect().bottom
    )
  }));

  await mobile.getByRole("button", { name: /回顾/ }).click();
  await mobile.getByText("口味分布").waitFor();
  await mobile.screenshot({ path: artifactPath("05-insights.png"), fullPage: true });
  findings.mobile = {
    title: await mobile.title(),
    initialCount,
    finalCount,
    countIncremented: Number(finalCount) === Number(initialCount) + 1,
    todayRecordVisible,
    layout
  };

  const wide = await browser.newPage({
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  await watch(wide, "430");
  await wide.goto(baseUrl, { waitUntil: "networkidle" });
  await wide.screenshot({ path: artifactPath("06-wide-mobile.png"), fullPage: true });
  findings.wideMobile = await wide.evaluate(() => ({
    viewport: window.innerWidth,
    content: document.documentElement.scrollWidth,
    calendarWidth: Math.round(document.querySelector(".calendar-card").getBoundingClientRect().width)
  }));
} finally {
  await browser.close();
  await server.close();
}

console.log(JSON.stringify(findings, null, 2));

if (
  findings.console.length ||
  !findings.mobile.countIncremented ||
  !findings.mobile.todayRecordVisible ||
  findings.mobile.layout.content > findings.mobile.layout.viewport ||
  !findings.mobile.layout.bottomNavVisible ||
  Math.abs(findings.mobile.layout.bottomNavOffset) > 1 ||
  findings.wideMobile.content > findings.wideMobile.viewport
) {
  process.exitCode = 1;
}
