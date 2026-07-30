import test from "node:test";
import assert from "node:assert/strict";
import {
  clearBorderConnectedBackground,
  collectBorderPalette,
  createClosedContourMask,
  fillEnclosedMaskHoles,
  isolateLargestAlphaComponent
} from "../src/foreground.js";

function imageData(width, height, opaquePixels, softPixels = []) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (const [x, y] of opaquePixels) rgba[(y * width + x) * 4 + 3] = 255;
  for (const [x, y] of softPixels) rgba[(y * width + x) * 4 + 3] = 24;
  return rgba;
}

test("foreground cleanup keeps only the largest continuous subject", () => {
  const rgba = imageData(
    7,
    6,
    [
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2],
      [1, 3],
      [2, 3],
      [5, 0],
      [6, 5]
    ]
  );

  const result = isolateLargestAlphaComponent(rgba, 7, 6, { edgeExpansion: 0 });

  assert.deepEqual(result.bounds, { minX: 1, minY: 1, maxX: 2, maxY: 3 });
  assert.equal(result.componentPixelCount, 6);
  assert.equal(rgba[(0 * 7 + 5) * 4 + 3], 0);
  assert.equal(rgba[(5 * 7 + 6) * 4 + 3], 0);
});

test("foreground cleanup treats diagonal subject pixels as one smooth component", () => {
  const rgba = imageData(4, 4, [
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3]
  ]);

  const result = isolateLargestAlphaComponent(rgba, 4, 4, { edgeExpansion: 0 });

  assert.equal(result.componentPixelCount, 4);
  assert.deepEqual(result.bounds, { minX: 0, minY: 0, maxX: 3, maxY: 3 });
});

test("foreground cleanup preserves nearby soft antialiasing but removes distant fragments", () => {
  const rgba = imageData(
    7,
    5,
    [
      [2, 2],
      [3, 2],
      [2, 3],
      [3, 3]
    ],
    [
      [1, 2],
      [6, 0]
    ]
  );

  const result = isolateLargestAlphaComponent(rgba, 7, 5, { edgeExpansion: 1 });

  assert.deepEqual(result.bounds, { minX: 1, minY: 2, maxX: 3, maxY: 3 });
  assert.equal(rgba[(2 * 7 + 1) * 4 + 3], 24);
  assert.equal(rgba[(0 * 7 + 6) * 4 + 3], 0);
});

test("border palette identifies the background around a centered subject", () => {
  const reference = new Uint8ClampedArray(6 * 6 * 4);
  for (let pixel = 0; pixel < 36; pixel += 1) {
    reference[pixel * 4] = 246;
    reference[pixel * 4 + 1] = 201;
    reference[pixel * 4 + 2] = 70;
    reference[pixel * 4 + 3] = 255;
  }

  assert.deepEqual(collectBorderPalette(reference, 6, 6)[0], {
    red: 246,
    green: 201,
    blue: 70
  });
});

test("background-color flood removes attached edge residue without erasing inner details", () => {
  const width = 7;
  const height = 7;
  const reference = new Uint8ClampedArray(width * height * 4);
  const foreground = new Uint8ClampedArray(width * height * 4);

  for (let pixel = 0; pixel < width * height; pixel += 1) {
    reference[pixel * 4] = 246;
    reference[pixel * 4 + 1] = 201;
    reference[pixel * 4 + 2] = 70;
    reference[pixel * 4 + 3] = 255;
  }

  for (let y = 2; y <= 5; y += 1) {
    for (let x = 2; x <= 4; x += 1) {
      const pixel = y * width + x;
      reference[pixel * 4] = 214;
      reference[pixel * 4 + 1] = 79;
      reference[pixel * 4 + 2] = 42;
      foreground.set(reference.slice(pixel * 4, pixel * 4 + 4), pixel * 4);
    }
  }

  for (const [x, y] of [
    [0, 3],
    [1, 3]
  ]) {
    const pixel = y * width + x;
    foreground.set(reference.slice(pixel * 4, pixel * 4 + 4), pixel * 4);
  }

  const innerDetail = 3 * width + 3;
  reference[innerDetail * 4] = 246;
  reference[innerDetail * 4 + 1] = 201;
  reference[innerDetail * 4 + 2] = 70;
  foreground.set(reference.slice(innerDetail * 4, innerDetail * 4 + 4), innerDetail * 4);

  const cleared = clearBorderConnectedBackground(foreground, reference, width, height);

  assert.equal(cleared, 2);
  assert.equal(foreground[(3 * width + 0) * 4 + 3], 0);
  assert.equal(foreground[(3 * width + 1) * 4 + 3], 0);
  assert.equal(foreground[innerDetail * 4 + 3], 255);
});

test("closed silhouette fills internal transparency before tracing its outer edge", () => {
  const mask = new Uint8Array([
    0, 0, 0, 0, 0,
    0, 1, 1, 1, 0,
    0, 1, 0, 1, 0,
    0, 1, 1, 1, 0,
    0, 0, 0, 0, 0
  ]);

  const filled = fillEnclosedMaskHoles(mask, 5, 5);

  assert.equal(filled[2 * 5 + 2], 1);
  assert.equal(filled[0], 0);
});

test("contour mask is a crisp closed ring even when the photo edge has a small gap", () => {
  const rgba = new Uint8ClampedArray(15 * 15 * 4);
  for (let y = 5; y <= 9; y += 1) {
    for (let x = 5; x <= 9; x += 1) rgba[(y * 15 + x) * 4 + 3] = 255;
  }
  rgba[(5 * 15 + 7) * 4 + 3] = 28;

  const contour = createClosedContourMask(rgba, 15, 15, {
    outerWidth: 2,
    innerWidth: 1
  });

  assert.equal(contour[7 * 15 + 7], 0);
  assert.equal(contour[4 * 15 + 7], 255);
  assert.equal(contour[7 * 15 + 4], 255);
  assert.equal(contour[7 * 15 + 10], 255);
  assert.equal(contour[10 * 15 + 7], 255);
});
