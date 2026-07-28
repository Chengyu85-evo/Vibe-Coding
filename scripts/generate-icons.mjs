import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const svg = await readFile(new URL("../public/sample-cup.svg", import.meta.url), "utf8");
const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
});

try {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  await page.setContent(`
    <style>
      * { box-sizing: border-box; }
      html, body {
        width: 512px;
        height: 512px;
        margin: 0;
        overflow: hidden;
        background: #ffd34e;
      }
      body {
        display: grid;
        place-items: center;
        border: 18px solid #3c2922;
        border-radius: 112px;
      }
      img {
        width: 408px;
        height: 408px;
        object-fit: contain;
      }
    </style>
    <img src="${dataUrl}" alt="" />
  `);
  await page.locator("img").evaluate((image) => image.decode());
  await page.screenshot({
    path: fileURLToPath(new URL("../public/icon-512.png", import.meta.url)),
    omitBackground: false
  });
} finally {
  await browser.close();
}
