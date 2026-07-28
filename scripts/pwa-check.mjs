import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  preview: { host: "127.0.0.1", port: 0 }
});
const address = server.httpServer.address();
const baseUrl = `http://127.0.0.1:${address.port}/`;

const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
});

const findings = { viewports: [], manifest: null, serviceWorker: null, offline: null, console: [] };

try {
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 393, height: 852 },
    { width: 430, height: 932 }
  ]) {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true
    });
    const page = await context.newPage();
    page.on("console", (message) => {
      if (["error", "warning"].includes(message.type())) {
        findings.console.push(`${viewport.width}px ${message.type()}: ${message.text()}`);
      }
    });
    page.on("pageerror", (error) =>
      findings.console.push(`${viewport.width}px pageerror: ${error.message}`)
    );

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /安装豆记/ }).click();
    const installSheetVisible = await page
      .getByRole("heading", { name: "把豆记装进手机" })
      .isVisible();
    await page.getByRole("button", { name: "关闭安装说明" }).click();

    const layout = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      contentWidth: document.documentElement.scrollWidth,
      manifestHref: document.querySelector('link[rel="manifest"]')?.getAttribute("href"),
      appleTouchIcon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href")
    }));
    findings.viewports.push({ ...viewport, ...layout, installSheetVisible });

    if (viewport.width === 375) {
      findings.manifest = await page.evaluate(async () => {
        const response = await fetch("/manifest.webmanifest?v=1");
        const manifest = await response.json();
        return {
          status: response.status,
          name: manifest.name,
          display: manifest.display,
          startUrl: manifest.start_url,
          icons: manifest.icons.map((icon) => icon.sizes)
        };
      });

      findings.serviceWorker = await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) {
          await new Promise((resolve) => {
            navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true });
          });
        }
        return {
          scope: registration.scope,
          controlled: Boolean(navigator.serviceWorker.controller)
        };
      });

      await page.reload({ waitUntil: "networkidle" });
      await context.setOffline(true);
      await page.reload({ waitUntil: "domcontentloaded" });
      findings.offline = {
        title: await page.title(),
        heading: await page.locator("h1").innerText(),
        controlled: await page.evaluate(() => Boolean(navigator.serviceWorker.controller))
      };
      await context.setOffline(false);
    }

    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}

console.log(JSON.stringify(findings, null, 2));

const hasOverflow = findings.viewports.some(
  (viewport) => viewport.contentWidth > viewport.viewportWidth
);
const invalidSheet = findings.viewports.some((viewport) => !viewport.installSheetVisible);
const invalidManifest =
  findings.manifest?.status !== 200 ||
  findings.manifest?.display !== "standalone" ||
  findings.manifest?.icons.length < 2;

if (
  findings.console.length ||
  hasOverflow ||
  invalidSheet ||
  invalidManifest ||
  !findings.serviceWorker?.controlled ||
  findings.offline?.title !== "豆记 · 咖啡日历"
) {
  process.exitCode = 1;
}
