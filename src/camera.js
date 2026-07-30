function assertPositiveDimension(value, label) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive number`);
  }
}

export function calculateCoverCrop(sourceWidth, sourceHeight, frameWidth, frameHeight) {
  assertPositiveDimension(sourceWidth, "sourceWidth");
  assertPositiveDimension(sourceHeight, "sourceHeight");
  assertPositiveDimension(frameWidth, "frameWidth");
  assertPositiveDimension(frameHeight, "frameHeight");

  const sourceRatio = sourceWidth / sourceHeight;
  const frameRatio = frameWidth / frameHeight;

  if (sourceRatio > frameRatio) {
    const width = sourceHeight * frameRatio;
    return {
      x: (sourceWidth - width) / 2,
      y: 0,
      width,
      height: sourceHeight
    };
  }

  const height = sourceWidth / frameRatio;
  return {
    x: 0,
    y: (sourceHeight - height) / 2,
    width: sourceWidth,
    height
  };
}

export function calculateCaptureSize(cropWidth, cropHeight, maxEdge = 1800) {
  assertPositiveDimension(cropWidth, "cropWidth");
  assertPositiveDimension(cropHeight, "cropHeight");
  assertPositiveDimension(maxEdge, "maxEdge");

  const scale = Math.min(1, maxEdge / Math.max(cropWidth, cropHeight));
  return {
    width: Math.max(1, Math.round(cropWidth * scale)),
    height: Math.max(1, Math.round(cropHeight * scale))
  };
}
