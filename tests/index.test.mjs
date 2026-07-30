import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("opening index.html directly redirects to the local preview instead of a blank page", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

  assert.match(html, /window\.location\.protocol === "file:"/);
  assert.match(html, /window\.location\.replace\("http:\/\/127\.0\.0\.1:4175\/"\)/);
});
