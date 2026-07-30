import { mkdir, stat, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const inputPath = process.argv[2] ? resolve(process.argv[2]) : "";
if (!inputPath) {
  throw new Error("Usage: npm run check:recognition -- /absolute/path/to/photo.jpg");
}
await stat(inputPath);

const artifactsDir = resolve("artifacts");
await mkdir(artifactsDir, { recursive: true });
const server = await createServer({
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
const findings = { console: [], photo: basename(inputPath), review: null };

try {
  const context = await browser.newContext({
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) {
      findings.console.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => findings.console.push(`pageerror: ${error.message}`));

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "记录一杯咖啡" }).click();
  await page.getByRole("dialog", { name: "记录新咖啡" }).waitFor();
  await page.locator("#camera-gallery-input").setInputFiles(inputPath);
  await page.getByRole("dialog", { name: "确认这一杯" }).waitFor({ timeout: 120_000 });

  const cutoutSource = await page.locator(".cutout-subject img").getAttribute("src");
  const contourStyle = await page.locator(".sticker-contour").getAttribute("style");
  const contourSource = contourStyle?.match(/url\('([^']+)'\)/)?.[1];
  findings.review = await page.locator(".cutout-subject img").evaluate((image) => ({
    width: image.naturalWidth,
    height: image.naturalHeight,
    isGeneratedCutout: image.src.startsWith("data:image/png")
  }));

  if (cutoutSource?.startsWith("data:image/png;base64,")) {
    await writeFile(
      resolve(artifactsDir, "recognition-real-photo-cutout.png"),
      Buffer.from(cutoutSource.split(",")[1], "base64")
    );
  }
  if (contourSource?.startsWith("data:image/png;base64,")) {
    await writeFile(
      resolve(artifactsDir, "recognition-real-photo-contour.png"),
      Buffer.from(contourSource.split(",")[1], "base64")
    );
  }
  await page.screenshot({
    path: resolve(artifactsDir, "recognition-real-photo-review.png"),
    fullPage: true
  });
  await context.close();
} finally {
  await browser.close();
  await server.close();
}

console.log(JSON.stringify(findings, null, 2));
if (findings.console.length || !findings.review?.isGeneratedCutout) process.exitCode = 1;
