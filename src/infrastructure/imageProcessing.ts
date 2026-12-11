import { removeEdgeBackground } from "../domain/backgroundRemoval";
import {
  ICON_CROP_OUTPUT_SIZE,
  ICON_CROP_STAGE_SIZE,
  iconCropPlacement,
  type IconCropTransform
} from "../domain/iconCrop";

export function isRemoteImageSource(source: string): boolean {
  return /^https?:\/\//i.test(source);
}

export function loadImageSource(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => reject(new Error("Could not read that image. Try a PNG, JPEG, WebP, or GIF.")));
    image.src = source;
  });
}

export type LoadedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
};

export async function loadImageBlob(blob: Blob): Promise<LoadedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return { source: bitmap, width: bitmap.width, height: bitmap.height };
    } catch {
      // Fall back to an <img> for formats createImageBitmap refuses.
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await loadImageSource(objectUrl);
    return { source: image, width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Scales a picture crisply into a transparent square and tightens excess transparent margin. */
export function containImageInSquare(image: LoadedImage, size: number, fillFraction = 0.88): string {
  if (!image.width || !image.height) {
    throw new Error("Could not read that image.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Could not prepare the image.");
  }

  const scale = Math.min(size / image.width, size / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image.source, (size - drawWidth) / 2, (size - drawHeight) / 2, drawWidth, drawHeight);
  return tightenSquareCanvas(canvas, size, fillFraction);
}

/**
 * Crops away transparent padding around an emblem so fetched website icons
 * stay large and crisp inside circular shortcut tiles while leaving full-bleed
 * icons untouched.
 */
export function tightenSquareCanvas(sourceCanvas: HTMLCanvasElement, targetSize: number, fillFraction = 0.88): string {
  const { width, height } = sourceCanvas;
  const context = sourceCanvas.getContext("2d", { willReadFrequently: true });
  if (!context || width <= 0 || height <= 0) {
    return sourceCanvas.toDataURL("image/png");
  }

  let data: Uint8ClampedArray;
  try {
    data = context.getImageData(0, 0, width, height).data;
  } catch {
    return sourceCanvas.toDataURL("image/png");
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return sourceCanvas.toDataURL("image/png");
  }

  const contentWidth = maxX - minX + 1;
  const contentHeight = maxY - minY + 1;
  const isAlreadyFullBleed = contentWidth >= width * 0.92 && contentHeight >= height * 0.92;
  if (isAlreadyFullBleed && width === targetSize && height === targetSize) {
    return sourceCanvas.toDataURL("image/png");
  }

  const output = document.createElement("canvas");
  output.width = targetSize;
  output.height = targetSize;
  const outContext = output.getContext("2d");
  if (!outContext) {
    return sourceCanvas.toDataURL("image/png");
  }

  outContext.imageSmoothingEnabled = true;
  outContext.imageSmoothingQuality = "high";

  if (isAlreadyFullBleed) {
    outContext.drawImage(sourceCanvas, 0, 0, targetSize, targetSize);
    return output.toDataURL("image/png");
  }

  const fitScale = Math.min((targetSize * fillFraction) / contentWidth, (targetSize * fillFraction) / contentHeight);
  const drawWidth = contentWidth * fitScale;
  const drawHeight = contentHeight * fitScale;
  outContext.drawImage(
    sourceCanvas,
    minX,
    minY,
    contentWidth,
    contentHeight,
    (targetSize - drawWidth) / 2,
    (targetSize - drawHeight) / 2,
    drawWidth,
    drawHeight
  );
  return output.toDataURL("image/png");
}

/**
 * Removes the flat background of an icon. Throws a SecurityError when the
 * source is a cross-origin picture whose server forbids reading its pixels.
 */
export async function removeImageBackground(
  source: string,
  maxSize = 1024,
  options?: { tightenSquare?: boolean; outputSize?: number; fillFraction?: number }
): Promise<string> {
  const image = await loadImageSource(source);
  const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Could not prepare the image.");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  removeEdgeBackground(pixels.data, width, height);
  context.putImageData(pixels, 0, 0);

  if (options?.tightenSquare) {
    return tightenSquareCanvas(canvas, options.outputSize ?? 512, options.fillFraction ?? 0.88);
  }

  return canvas.toDataURL("image/png");
}

/** Renders the crop window exactly as the studio showed it. */
export function bakeIconCrop(image: HTMLImageElement, transform: IconCropTransform): string {
  const canvas = document.createElement("canvas");
  canvas.width = ICON_CROP_OUTPUT_SIZE;
  canvas.height = ICON_CROP_OUTPUT_SIZE;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Could not prepare the icon.");
  }

  const placement = iconCropPlacement(
    { width: image.naturalWidth, height: image.naturalHeight },
    transform,
    ICON_CROP_OUTPUT_SIZE,
    ICON_CROP_STAGE_SIZE
  );

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.clearRect(0, 0, ICON_CROP_OUTPUT_SIZE, ICON_CROP_OUTPUT_SIZE);
  context.drawImage(image, placement.x, placement.y, placement.width, placement.height);
  return canvas.toDataURL("image/png");
}
