export type ImageDataUrlConstraints = {
  maxInputBytes: number;
  maxWidth: number;
  maxHeight: number;
  maxOutputCharacters: number;
  quality?: number;
};

// Wallpapers are stored as blobs in IndexedDB, so they no longer compete with
// the small chrome.storage.local quota. Keep enough resolution for 4K displays
// while still bounding the transient data URL used during import.
export const wallpaperImageConstraints: ImageDataUrlConstraints = {
  maxInputBytes: 30 * 1024 * 1024,
  maxWidth: 3840,
  maxHeight: 2160,
  maxOutputCharacters: 12 * 1024 * 1024,
  quality: 0.9
};

export const iconStudioSourceConstraints: ImageDataUrlConstraints = {
  maxInputBytes: 15 * 1024 * 1024,
  maxWidth: 1024,
  maxHeight: 1024,
  maxOutputCharacters: 4 * 1024 * 1024,
  quality: 0.92
};

export async function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(file);
  });
}

export async function readImageFileAsDataUrl(file: File, constraints: ImageDataUrlConstraints): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  if (file.size > constraints.maxInputBytes) {
    throw new Error(`Image is too large. Choose a file under ${formatMegabytes(constraints.maxInputBytes)}.`);
  }

  const source = await readFileAsDataUrl(file);

  // Rasterizing animated GIFs or SVGs would either drop the animation or change
  // how the image renders, so keep them intact and enforce the output budget.
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    assertWithinBudget(source, constraints);
    return source;
  }

  const image = await loadImage(source);
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error("Could not read that image. Try a PNG, JPEG, WebP, or GIF.");
  }

  if (image.naturalWidth * image.naturalHeight > 40_000_000) {
    throw new Error("Image dimensions are too large. Choose a smaller image.");
  }

  const outputType = file.type === "image/png" || file.type === "image/webp" ? "image/webp" : "image/jpeg";
  let scale = Math.min(1, constraints.maxWidth / image.naturalWidth, constraints.maxHeight / image.naturalHeight);
  let result = "";

  for (let resizeAttempt = 0; resizeAttempt < 4; resizeAttempt += 1) {
    result = rasterize(image, scale, outputType, constraints.quality ?? 0.85);
    if (result.length <= constraints.maxOutputCharacters) {
      return result;
    }

    const quality = constraints.quality ?? 0.85;
    for (const nextQuality of [quality - 0.15, quality - 0.3, quality - 0.45]) {
      if (nextQuality < 0.35) {
        break;
      }

      result = rasterize(image, scale, outputType, nextQuality);
      if (result.length <= constraints.maxOutputCharacters) {
        return result;
      }
    }

    scale *= 0.75;
  }

  if (result.length > constraints.maxOutputCharacters) {
    throw new Error("Image is too large after resizing. Choose a smaller image.");
  }

  return result;
}

function rasterize(image: HTMLImageElement, scale: number, outputType: string, quality: number) {
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Could not prepare the image. Try a different file.");
  }

  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL(outputType, quality);
}

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => reject(new Error("Could not read that image. Try a PNG, JPEG, WebP, or GIF.")));
    image.src = source;
  });
}

function assertWithinBudget(dataUrl: string, constraints: ImageDataUrlConstraints) {
  if (dataUrl.length > constraints.maxOutputCharacters) {
    throw new Error("Image is too large. Choose a smaller file.");
  }
}

function formatMegabytes(bytes: number) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}
