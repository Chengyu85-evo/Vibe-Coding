import test from "node:test";
import assert from "node:assert/strict";
import { calculateCaptureSize, calculateCoverCrop } from "../src/camera.js";
import { renderApp } from "../src/ui.js";

function captureMarkup(cameraFacingMode = "environment", cameraStatus = "ready") {
  return renderApp(
    {
      view: "calendar",
      visibleDate: new Date(2026, 6, 1),
      records: [],
      modal: "capture",
      cameraStatus,
      cameraFacingMode,
      selectedRecord: null,
      draft: null
    },
    new Date(2026, 6, 30)
  );
}

test("capture screen exposes separate gallery and native camera inputs", () => {
  const markup = captureMarkup();

  assert.match(markup, /data-action="select-photo"/);
  assert.match(markup, /id="camera-gallery-input"/);
  assert.doesNotMatch(markup, /id="camera-gallery-input"[^>]+capture=/);
  assert.match(markup, /id="camera-capture-input"[^>]+capture="environment"/);
});

test("capture screen describes and mirrors the active front camera", () => {
  const rearMarkup = captureMarkup("environment");
  const frontMarkup = captureMarkup("user");

  assert.match(rearMarkup, /aria-label="切换到前置摄像头"/);
  assert.doesNotMatch(rearMarkup, /camera-stage is-live is-front/);
  assert.match(frontMarkup, /aria-label="切换到后置摄像头"/);
  assert.match(frontMarkup, /camera-stage is-live is-front/);
  assert.match(frontMarkup, /id="camera-capture-input"[^>]+capture="user"/);
});

test("camera switch is disabled while a new stream is being requested", () => {
  const markup = captureMarkup("user", "requesting");

  assert.match(markup, /data-action="flip-camera"[^>]+disabled/);
  assert.match(markup, /data-action="capture-photo"[^>]+disabled/);
  assert.match(markup, /正在切换到前置摄像头/);
});

test("native camera fallback keeps the shutter available", () => {
  const markup = captureMarkup("environment", "fallback");

  assert.doesNotMatch(markup, /data-action="capture-photo"[^>]+disabled/);
});

test("camera capture uses the same centered cover crop as the visible preview", () => {
  const landscape = calculateCoverCrop(1920, 1080, 393, 610);
  const portrait = calculateCoverCrop(1080, 1920, 393, 610);

  assert.equal(landscape.y, 0);
  assert.equal(landscape.height, 1080);
  assert.ok(Math.abs(landscape.x - 612.098) < 0.001);
  assert.ok(Math.abs(landscape.width / landscape.height - 393 / 610) < 0.000001);

  assert.equal(portrait.x, 0);
  assert.equal(portrait.width, 1080);
  assert.ok(Math.abs(portrait.y - 121.832) < 0.001);
  assert.ok(Math.abs(portrait.width / portrait.height - 393 / 610) < 0.000001);
});

test("camera capture keeps the preview ratio while limiting output size", () => {
  const crop = calculateCoverCrop(4032, 3024, 430, 690);
  const output = calculateCaptureSize(crop.width, crop.height, 1800);

  assert.equal(Math.max(output.width, output.height), 1800);
  assert.ok(Math.abs(output.width / output.height - 430 / 690) < 0.002);
});
