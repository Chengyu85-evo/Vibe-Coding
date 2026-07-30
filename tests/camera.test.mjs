import test from "node:test";
import assert from "node:assert/strict";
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
  assert.match(markup, /正在切换到前置摄像头/);
});
