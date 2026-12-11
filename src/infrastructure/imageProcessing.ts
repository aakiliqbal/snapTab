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

/** Scales a picture down to fit a transparent square without cropping it. */
export function containImageInSquare(image: LoadedImage, size: number): string {
  if (!image.width || !image.height) {
    throw new Error("Could not read that image.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Could not prepare the image.");
  }

  const scale = Math.min(size / image.width, size / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image.source, (size - drawWidth) / 2, (size - drawHeight) / 2, drawWidth, drawHeight);
  return canvas.toDataURL("image/png");
}

/**
 * Removes the flat background of an icon. Throws a SecurityError when the
 * source is a cross-origin picture whose server forbids reading its pixels.
 */
export async function removeImageBackground(source: string, maxSize = 512): Promise<string> {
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
