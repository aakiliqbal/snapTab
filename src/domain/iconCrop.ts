export type IconCropTransform = {
  zoom: number;
  x: number;
  y: number;
};

export type IconImageSize = {
  width: number;
  height: number;
};

export type IconCropPlacement = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type IconPoint = {
  x: number;
  y: number;
};

/** Logical size of the crop stage. The stage is scaled with CSS but math uses these units. */
export const ICON_CROP_STAGE_SIZE = 300;

/** Saved icon edge length in pixels. */
export const ICON_CROP_OUTPUT_SIZE = 256;

export const ICON_CROP_MIN_ZOOM = 0.05;
export const ICON_CROP_MAX_ZOOM = 6;

export function clampIconZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) {
    return 1;
  }

  return Math.min(ICON_CROP_MAX_ZOOM, Math.max(ICON_CROP_MIN_ZOOM, zoom));
}

/** Pixels per source pixel when the icon window is filled at zoom 1. */
export function iconBaseScale(image: IconImageSize, stage = ICON_CROP_STAGE_SIZE): number {
  return Math.max(stage / image.width, stage / image.height);
}

/** Zoom that shows the whole picture inside the icon window. */
export function iconFitZoom(image: IconImageSize, stage = ICON_CROP_STAGE_SIZE): number {
  return clampIconZoom(Math.min(stage / image.width, stage / image.height) / iconBaseScale(image, stage));
}

export function iconDisplaySize(
  image: IconImageSize,
  transform: IconCropTransform,
  stage = ICON_CROP_STAGE_SIZE
): { width: number; height: number } {
  const scale = iconBaseScale(image, stage) * clampIconZoom(transform.zoom);
  return { width: image.width * scale, height: image.height * scale };
}

/**
 * Keeps at least a sliver of the picture inside the window so it cannot be
 * dragged completely out of reach.
 */
export function clampIconOffset(
  image: IconImageSize,
  transform: IconCropTransform,
  stage = ICON_CROP_STAGE_SIZE
): IconCropTransform {
  const zoom = clampIconZoom(transform.zoom);
  const { width, height } = iconDisplaySize(image, { zoom, x: 0, y: 0 }, stage);
  const kept = Math.max(10, stage * 0.05);
  const maxX = width / 2 + stage / 2 - kept;
  const maxY = height / 2 + stage / 2 - kept;

  return {
    zoom,
    x: Math.min(maxX, Math.max(-maxX, Number.isFinite(transform.x) ? transform.x : 0)),
    y: Math.min(maxY, Math.max(-maxY, Number.isFinite(transform.y) ? transform.y : 0))
  };
}

/** Zoom around a point of the stage so the spot under the cursor stays put. */
export function zoomIconAtPoint(
  image: IconImageSize,
  transform: IconCropTransform,
  nextZoom: number,
  point: IconPoint,
  stage = ICON_CROP_STAGE_SIZE
): IconCropTransform {
  const zoom = clampIconZoom(nextZoom);
  const scalePerZoom = iconBaseScale(image, stage);
  const fromScale = scalePerZoom * clampIconZoom(transform.zoom);
  const toScale = scalePerZoom * zoom;
  const unitX = (point.x - stage / 2 - transform.x) / fromScale;
  const unitY = (point.y - stage / 2 - transform.y) / fromScale;

  return clampIconOffset(
    image,
    {
      zoom,
      x: point.x - stage / 2 - unitX * toScale,
      y: point.y - stage / 2 - unitY * toScale
    },
    stage
  );
}

export function fitIconTransform(image: IconImageSize, stage = ICON_CROP_STAGE_SIZE): IconCropTransform {
  return { zoom: iconFitZoom(image, stage), x: 0, y: 0 };
}

export function fillIconTransform(): IconCropTransform {
  return { zoom: 1, x: 0, y: 0 };
}

export function nudgeIconTransform(
  image: IconImageSize,
  transform: IconCropTransform,
  deltaX: number,
  deltaY: number,
  stage = ICON_CROP_STAGE_SIZE
): IconCropTransform {
  return clampIconOffset(image, { ...transform, x: transform.x + deltaX, y: transform.y + deltaY }, stage);
}

/** Where the picture sits inside a square of `output` pixels. */
export function iconCropPlacement(
  image: IconImageSize,
  transform: IconCropTransform,
  output = ICON_CROP_OUTPUT_SIZE,
  stage = ICON_CROP_STAGE_SIZE
): IconCropPlacement {
  const scale = iconBaseScale(image, stage) * clampIconZoom(transform.zoom) * (output / stage);
  const width = image.width * scale;
  const height = image.height * scale;

  return {
    x: output / 2 + transform.x * (output / stage) - width / 2,
    y: output / 2 + transform.y * (output / stage) - height / 2,
    width,
    height
  };
}
