import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import worker from "../worker/index.js";

const files = [
  "dist/client/index.html",
  "dist/client/manifest.webmanifest",
  "dist/client/sw.js",
  "dist/client/icon-192.png",
  "dist/client/icon-512.png",
  "dist/server/index.js",
  "dist/.openai/hosting.json"
];

for (const file of files) await access(file);

const assets = new Map([
  [
    "/index.html",
    new Response("<!doctype html><title>豆记 · 咖啡日历</title>", {
      headers: { "content-type": "text/html; charset=utf-8" }
    })
  ]
]);

const env = {
  ASSETS: {
    async fetch(request) {
      const path = new URL(request.url).pathname;
      return assets.get(path)?.clone() ?? new Response(null, { status: 404 });
    }
  }
};

const rootResponse = await worker.fetch(
  new Request("https://example.test/", { headers: { accept: "text/html" } }),
  env
);

assert.equal(rootResponse.status, 200);
assert.match(await rootResponse.text(), /豆记/);
assert.equal(rootResponse.headers.get("cross-origin-opener-policy"), "same-origin");
assert.equal(rootResponse.headers.get("cross-origin-embedder-policy"), "require-corp");
assert.equal(rootResponse.headers.get("x-content-type-options"), "nosniff");

const missingAsset = await worker.fetch(
  new Request("https://example.test/assets/missing.js"),
  env
);
assert.equal(missingAsset.status, 404);

console.log("Sites production structure and routing are valid.");
