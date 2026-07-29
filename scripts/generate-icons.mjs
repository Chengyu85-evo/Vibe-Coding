import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <path fill="#85452f" stroke="#3c2922" stroke-width="22" stroke-linejoin="round"
      d="M387 78c89 86 42 261-57 335-99 75-215 50-266-27C-4 284 42 145 141 76 232 12 332 23 387 78Z"/>
    <path fill="none" stroke="#c47452" stroke-width="28" stroke-linecap="round"
      d="M342 108c-126 39-74 207-231 280"/>
    <circle cx="190" cy="220" r="19" fill="#fff9e8"/>
    <circle cx="313" cy="201" r="19" fill="#fff9e8"/>
    <path fill="none" stroke="#fff9e8" stroke-width="28" stroke-linecap="round"
      d="M208 286c31 35 75 35 105-4"/>
  </svg>
`;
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
