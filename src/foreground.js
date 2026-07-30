const DEFAULT_ALPHA_THRESHOLD = 24;
const DEFAULT_EDGE_EXPANSION = 3;

function colorDistanceSquared(rgba, pixel, color) {
  const offset = pixel * 4;
  const red = rgba[offset] - color.red;
  const green = rgba[offset + 1] - color.green;
  const blue = rgba[offset + 2] - color.blue;
  return red * red + green * green + blue * blue;
}

export function collectBorderPalette(rgba, width, height, { maxColors = 6 } = {}) {
  const borderWidth = Math.max(1, Math.round(Math.min(width, height) * 0.08));
  const buckets = new Map();

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (
        x >= borderWidth &&
        x < width - borderWidth &&
        y >= borderWidth &&
        y < height - borderWidth
      ) {
        continue;
      }
      const pixel = y * width + x;
      const offset = pixel * 4;
      const red = rgba[offset];
      const green = rgba[offset + 1];
      const blue = rgba[offset + 2];
      const key = `${red >> 5}-${green >> 5}-${blue >> 5}`;
      const bucket = buckets.get(key) || { count: 0, red: 0, green: 0, blue: 0 };
      bucket.count += 1;
      bucket.red += red;
      bucket.green += green;
      bucket.blue += blue;
      buckets.set(key, bucket);
    }
  }

  return [...buckets.values()]
    .sort((left, right) => right.count - left.count)
    .slice(0, maxColors)
    .map((bucket) => ({
      red: Math.round(bucket.red / bucket.count),
      green: Math.round(bucket.green / bucket.count),
      blue: Math.round(bucket.blue / bucket.count)
    }));
}

export function clearBorderConnectedBackground(
  foregroundRgba,
  referenceRgba,
  width,
  height,
  {
    colorDistance = 30,
    transparentThreshold = 8,
    maxAlphaToClear = 32
  } = {}
) {
  const pixelCount = width * height;
  const palette = collectBorderPalette(referenceRgba, width, height);
  if (!palette.length) return 0;

  const visited = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let head = 0;
  let tail = 0;
  let cleared = 0;
  const maxDistanceSquared = colorDistance * colorDistance;

  const canEnterBackground = (pixel) => {
    const alpha = foregroundRgba[pixel * 4 + 3];
    if (alpha <= transparentThreshold) return true;
    return (
      alpha <= maxAlphaToClear &&
      palette.some(
        (color) => colorDistanceSquared(referenceRgba, pixel, color) <= maxDistanceSquared
      )
    );
  };

  const enqueueBorderPixel = (pixel) => {
    if (visited[pixel] || !canEnterBackground(pixel)) return;
    visited[pixel] = 1;
    queue[tail] = pixel;
    tail += 1;
    const alphaOffset = pixel * 4 + 3;
    if (foregroundRgba[alphaOffset] > transparentThreshold) {
      foregroundRgba[alphaOffset - 3] = 0;
      foregroundRgba[alphaOffset - 2] = 0;
      foregroundRgba[alphaOffset - 1] = 0;
      foregroundRgba[alphaOffset] = 0;
      cleared += 1;
    }
  };

  for (let x = 0; x < width; x += 1) {
    enqueueBorderPixel(x);
    enqueueBorderPixel((height - 1) * width + x);
  }
  for (let y = 1; y + 1 < height; y += 1) {
    enqueueBorderPixel(y * width);
    enqueueBorderPixel(y * width + width - 1);
  }

  while (head < tail) {
    const pixel = queue[head];
    head += 1;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    const startX = Math.max(0, x - 1);
    const endX = Math.min(width - 1, x + 1);
    const startY = Math.max(0, y - 1);
    const endY = Math.min(height - 1, y + 1);

    for (let neighborY = startY; neighborY <= endY; neighborY += 1) {
      for (let neighborX = startX; neighborX <= endX; neighborX += 1) {
        const neighbor = neighborY * width + neighborX;
        if (visited[neighbor]) continue;

        const alphaOffset = neighbor * 4 + 3;
        const isTransparent = foregroundRgba[alphaOffset] <= transparentThreshold;
        const matchesBackground =
          !isTransparent &&
          foregroundRgba[alphaOffset] <= maxAlphaToClear &&
          palette.some(
            (color) =>
              colorDistanceSquared(referenceRgba, neighbor, color) <= maxDistanceSquared
          );
        if (!isTransparent && !matchesBackground) continue;

        visited[neighbor] = 1;
        queue[tail] = neighbor;
        tail += 1;
        if (matchesBackground) {
          foregroundRgba[alphaOffset - 3] = 0;
          foregroundRgba[alphaOffset - 2] = 0;
          foregroundRgba[alphaOffset - 1] = 0;
          foregroundRgba[alphaOffset] = 0;
          cleared += 1;
        }
      }
    }
  }

  return cleared;
}

export function isolateLargestAlphaComponent(
  rgba,
  width,
  height,
  {
    alphaThreshold = DEFAULT_ALPHA_THRESHOLD,
    edgeExpansion = DEFAULT_EDGE_EXPANSION,
    minNearbyComponentRatio = 0.0025,
    nearbyPaddingRatio = 0.2
  } = {}
) {
  const pixelCount = width * height;
  if (!pixelCount || rgba.length < pixelCount * 4) {
    throw new Error("Invalid foreground image data");
  }

  const labels = new Int32Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  const components = [];
  let nextLabel = 0;

  for (let start = 0; start < pixelCount; start += 1) {
    if (labels[start] || rgba[start * 4 + 3] < alphaThreshold) continue;

    nextLabel += 1;
    labels[start] = nextLabel;
    queue[0] = start;
    let head = 0;
    let tail = 1;
    let componentPixels = 0;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    while (head < tail) {
      const pixel = queue[head];
      head += 1;
      componentPixels += 1;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      const startX = Math.max(0, x - 1);
      const endX = Math.min(width - 1, x + 1);
      const startY = Math.max(0, y - 1);
      const endY = Math.min(height - 1, y + 1);

      for (let neighborY = startY; neighborY <= endY; neighborY += 1) {
        for (let neighborX = startX; neighborX <= endX; neighborX += 1) {
          const neighbor = neighborY * width + neighborX;
          if (
            neighbor === pixel ||
            labels[neighbor] ||
            rgba[neighbor * 4 + 3] < alphaThreshold
          ) {
            continue;
          }
          labels[neighbor] = nextLabel;
          queue[tail] = neighbor;
          tail += 1;
        }
      }
    }

    components.push({
      label: nextLabel,
      pixelCount: componentPixels,
      bounds: { minX, minY, maxX, maxY }
    });
  }

  if (!components.length) return null;

  components.sort((left, right) => right.pixelCount - left.pixelCount);
  const primary = components[0];
  const primaryWidth = primary.bounds.maxX - primary.bounds.minX + 1;
  const primaryHeight = primary.bounds.maxY - primary.bounds.minY + 1;
  const nearbyPadding = Math.max(
    3,
    Math.round(Math.max(primaryWidth, primaryHeight) * nearbyPaddingRatio)
  );
  const minimumNearbyPixels = Math.max(
    2,
    Math.ceil(primary.pixelCount * minNearbyComponentRatio)
  );
  const keptLabels = new Set([primary.label]);

  for (const component of components.slice(1)) {
    if (component.pixelCount < minimumNearbyPixels) continue;

    const horizontalGap = Math.max(
      0,
      primary.bounds.minX - component.bounds.maxX - 1,
      component.bounds.minX - primary.bounds.maxX - 1
    );
    const verticalGap = Math.max(
      0,
      primary.bounds.minY - component.bounds.maxY - 1,
      component.bounds.minY - primary.bounds.maxY - 1
    );
    if (Math.hypot(horizontalGap, verticalGap) <= nearbyPadding) {
      keptLabels.add(component.label);
    }
  }

  let keep = new Uint8Array(pixelCount);
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    keep[pixel] = keptLabels.has(labels[pixel]) ? 1 : 0;
  }

  for (let pass = 0; pass < edgeExpansion; pass += 1) {
    const expanded = keep.slice();
    for (let pixel = 0; pixel < pixelCount; pixel += 1) {
      if (!keep[pixel]) continue;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      const startX = Math.max(0, x - 1);
      const endX = Math.min(width - 1, x + 1);
      const startY = Math.max(0, y - 1);
      const endY = Math.min(height - 1, y + 1);

      for (let neighborY = startY; neighborY <= endY; neighborY += 1) {
        for (let neighborX = startX; neighborX <= endX; neighborX += 1) {
          const neighbor = neighborY * width + neighborX;
          if (rgba[neighbor * 4 + 3] > 0) expanded[neighbor] = 1;
        }
      }
    }
    keep = expanded;
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let retainedPixelCount = 0;
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if (!keep[pixel]) {
      const offset = pixel * 4;
      rgba[offset] = 0;
      rgba[offset + 1] = 0;
      rgba[offset + 2] = 0;
      rgba[offset + 3] = 0;
      continue;
    }
    retainedPixelCount += 1;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }

  return {
    bounds: { minX, minY, maxX, maxY },
    componentPixelCount: primary.pixelCount,
    retainedPixelCount,
    keptComponentCount: keptLabels.size,
    retainedRatio: retainedPixelCount / pixelCount
  };
}

export function isUsableForegroundSelection(
  selection,
  { minRatio = 0.001, maxRatio = 0.995 } = {}
) {
  return Boolean(
    selection &&
      selection.bounds &&
      selection.retainedRatio >= minRatio &&
      selection.retainedRatio <= maxRatio
  );
}

function chamferDistance(mask, width, height, distanceToForeground) {
  const pixelCount = width * height;
  const infinity = 1_000_000;
  const distance = new Int32Array(pixelCount);
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    const isSeed = distanceToForeground ? mask[pixel] : !mask[pixel];
    distance[pixel] = isSeed ? 0 : infinity;
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      let value = distance[pixel];
      if (x > 0) value = Math.min(value, distance[pixel - 1] + 3);
      if (y > 0) value = Math.min(value, distance[pixel - width] + 3);
      if (x > 0 && y > 0) value = Math.min(value, distance[pixel - width - 1] + 4);
      if (x + 1 < width && y > 0) {
        value = Math.min(value, distance[pixel - width + 1] + 4);
      }
      distance[pixel] = value;
    }
  }

  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const pixel = y * width + x;
      let value = distance[pixel];
      if (x + 1 < width) value = Math.min(value, distance[pixel + 1] + 3);
      if (y + 1 < height) value = Math.min(value, distance[pixel + width] + 3);
      if (x + 1 < width && y + 1 < height) {
        value = Math.min(value, distance[pixel + width + 1] + 4);
      }
      if (x > 0 && y + 1 < height) {
        value = Math.min(value, distance[pixel + width - 1] + 4);
      }
      distance[pixel] = value;
    }
  }

  return distance;
}

function closeMask(mask, width, height, radius) {
  if (radius <= 0) return mask.slice();
  const limit = radius * 3;
  const distanceToForeground = chamferDistance(mask, width, height, true);
  const dilated = new Uint8Array(mask.length);
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    dilated[pixel] = distanceToForeground[pixel] <= limit ? 1 : 0;
  }

  const distanceToBackground = chamferDistance(dilated, width, height, false);
  const closed = new Uint8Array(mask.length);
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    closed[pixel] = dilated[pixel] && distanceToBackground[pixel] > limit ? 1 : 0;
  }
  return closed;
}

export function fillEnclosedMaskHoles(mask, width, height) {
  const exterior = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  let head = 0;
  let tail = 0;

  const enqueue = (pixel) => {
    if (mask[pixel] || exterior[pixel]) return;
    exterior[pixel] = 1;
    queue[tail] = pixel;
    tail += 1;
  };

  for (let x = 0; x < width; x += 1) {
    enqueue(x);
    enqueue((height - 1) * width + x);
  }
  for (let y = 1; y + 1 < height; y += 1) {
    enqueue(y * width);
    enqueue(y * width + width - 1);
  }

  while (head < tail) {
    const pixel = queue[head];
    head += 1;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    if (x > 0) enqueue(pixel - 1);
    if (x + 1 < width) enqueue(pixel + 1);
    if (y > 0) enqueue(pixel - width);
    if (y + 1 < height) enqueue(pixel + width);
  }

  const filled = mask.slice();
  for (let pixel = 0; pixel < filled.length; pixel += 1) {
    if (!mask[pixel] && !exterior[pixel]) filled[pixel] = 1;
  }
  return filled;
}

export function createClosedContourMask(
  rgba,
  width,
  height,
  { alphaThreshold = DEFAULT_ALPHA_THRESHOLD, outerWidth = 8, innerWidth = 2 } = {}
) {
  const subject = new Uint8Array(width * height);
  for (let pixel = 0; pixel < subject.length; pixel += 1) {
    subject[pixel] = rgba[pixel * 4 + 3] >= alphaThreshold ? 1 : 0;
  }

  const closeRadius = Math.max(1, Math.round(outerWidth * 0.3));
  const closed = fillEnclosedMaskHoles(
    closeMask(subject, width, height, closeRadius),
    width,
    height
  );
  const distanceToSubject = chamferDistance(closed, width, height, true);
  const distanceToExterior = chamferDistance(closed, width, height, false);
  const contour = new Uint8Array(subject.length);
  const outerLimit = Math.max(1, outerWidth) * 3;
  const innerLimit = Math.max(1, innerWidth) * 3;

  for (let pixel = 0; pixel < contour.length; pixel += 1) {
    const isOuterStroke = !closed[pixel] && distanceToSubject[pixel] <= outerLimit;
    const isInnerStroke = closed[pixel] && distanceToExterior[pixel] <= innerLimit;
    contour[pixel] = isOuterStroke || isInnerStroke ? 255 : 0;
  }
  return contour;
}

export async function makeCleanForeground(blob, { maxEdge = 960, minEdge = 640 } = {}) {
  return makeCleanForegroundWithReference(blob, null, { maxEdge, minEdge });
}

async function loadBlobImage(blob) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  image.src = url;
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  return image;
}

export async function makeCleanForegroundWithReference(
  blob,
  referenceBlob,
  { maxEdge = 960, minEdge = 640 } = {}
) {
  const [image, referenceImage] = await Promise.all([
    loadBlobImage(blob),
    referenceBlob ? loadBlobImage(referenceBlob) : Promise.resolve(null)
  ]);

  const sourceMaxEdge = Math.max(image.width, image.height);
  const targetMaxEdge = Math.min(
    maxEdge,
    Math.max(Math.min(minEdge, maxEdge), sourceMaxEdge)
  );
  const scale = targetMaxEdge / sourceMaxEdge;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const modelPixels = pixels.data.slice();
  if (referenceImage) {
    const referenceCanvas = document.createElement("canvas");
    referenceCanvas.width = canvas.width;
    referenceCanvas.height = canvas.height;
    const referenceContext = referenceCanvas.getContext("2d", { willReadFrequently: true });
    referenceContext.imageSmoothingEnabled = true;
    referenceContext.imageSmoothingQuality = "high";
    referenceContext.drawImage(referenceImage, 0, 0, canvas.width, canvas.height);
    const referencePixels = referenceContext.getImageData(0, 0, canvas.width, canvas.height);
    clearBorderConnectedBackground(
      pixels.data,
      referencePixels.data,
      canvas.width,
      canvas.height
    );
  }
  let selection = isolateLargestAlphaComponent(pixels.data, canvas.width, canvas.height);
  if (!isUsableForegroundSelection(selection)) {
    pixels.data.set(modelPixels);
    selection = isolateLargestAlphaComponent(pixels.data, canvas.width, canvas.height);
  }
  if (!isUsableForegroundSelection(selection)) {
    throw new Error("No complete foreground subject found");
  }
  const subjectMaxEdge = Math.max(
    selection.bounds.maxX - selection.bounds.minX + 1,
    selection.bounds.maxY - selection.bounds.minY + 1
  );
  const outlineWidth = Math.max(4, Math.round(subjectMaxEdge * 0.024));
  const contourAlpha = createClosedContourMask(pixels.data, canvas.width, canvas.height, {
    outerWidth: outlineWidth,
    innerWidth: Math.max(1, Math.round(outlineWidth * 0.3))
  });
  context.putImageData(pixels, 0, 0);

  const subjectWidth = selection.bounds.maxX - selection.bounds.minX + 1;
  const subjectHeight = selection.bounds.maxY - selection.bounds.minY + 1;
  const padding = Math.min(
    36,
    Math.max(8, Math.round(Math.max(subjectWidth, subjectHeight) * 0.04))
  );
  const cropX = Math.max(0, selection.bounds.minX - padding);
  const cropY = Math.max(0, selection.bounds.minY - padding);
  const cropRight = Math.min(canvas.width, selection.bounds.maxX + padding + 1);
  const cropBottom = Math.min(canvas.height, selection.bounds.maxY + padding + 1);
  const cropped = document.createElement("canvas");
  cropped.width = cropRight - cropX;
  cropped.height = cropBottom - cropY;
  const croppedContext = cropped.getContext("2d");
  croppedContext.imageSmoothingEnabled = true;
  croppedContext.imageSmoothingQuality = "high";
  croppedContext.drawImage(
    canvas,
    cropX,
    cropY,
    cropped.width,
    cropped.height,
    0,
    0,
    cropped.width,
    cropped.height
  );

  const contourCanvas = document.createElement("canvas");
  contourCanvas.width = canvas.width;
  contourCanvas.height = canvas.height;
  const contourContext = contourCanvas.getContext("2d");
  const contourPixels = contourContext.createImageData(canvas.width, canvas.height);
  for (let pixel = 0; pixel < contourAlpha.length; pixel += 1) {
    if (!contourAlpha[pixel]) continue;
    const offset = pixel * 4;
    contourPixels.data[offset] = 255;
    contourPixels.data[offset + 1] = 255;
    contourPixels.data[offset + 2] = 255;
    contourPixels.data[offset + 3] = contourAlpha[pixel];
  }
  contourContext.putImageData(contourPixels, 0, 0);

  const croppedContour = document.createElement("canvas");
  croppedContour.width = cropped.width;
  croppedContour.height = cropped.height;
  croppedContour
    .getContext("2d")
    .drawImage(
      contourCanvas,
      cropX,
      cropY,
      cropped.width,
      cropped.height,
      0,
      0,
      cropped.width,
      cropped.height
    );

  return {
    image: cropped.toDataURL("image/png"),
    outlineMask: croppedContour.toDataURL("image/png")
  };
}
