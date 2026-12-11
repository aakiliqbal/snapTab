import { describe, expect, it } from "vitest";
import {
  ICON_CROP_STAGE_SIZE,
  clampIconOffset,
  fillIconTransform,
  fitIconTransform,
  iconBaseScale,
  iconCropPlacement,
  iconDisplaySize,
  iconFitZoom,
  nudgeIconTransform,
  zoomIconAtPoint
} from "../../../src/domain/iconCrop";

const wideImage = { width: 400, height: 200 };

function unitUnderPoint(
  image: { width: number; height: number },
  transform: { zoom: number; x: number; y: number },
  point: { x: number; y: number }
) {
  const scale = iconBaseScale(image) * transform.zoom;
  return {
    x: (point.x - ICON_CROP_STAGE_SIZE / 2 - transform.x) / scale,
    y: (point.y - ICON_CROP_STAGE_SIZE / 2 - transform.y) / scale
  };
}

describe("icon crop geometry", () => {
  it("fills the icon window at zoom 1 and covers wide pictures", () => {
    expect(iconBaseScale(wideImage)).toBe(1.5);
    expect(iconDisplaySize(wideImage, fillIconTransform())).toEqual({ width: 600, height: 300 });
  });

  it("fits tall and wide pictures inside the window", () => {
    expect(iconFitZoom(wideImage)).toBe(0.5);
    expect(iconFitZoom({ width: 100, height: 300 })).toBeCloseTo(0.3333, 3);

    const fitted = fitIconTransform(wideImage);
    const size = iconDisplaySize(wideImage, fitted);
    expect(size.width).toBe(300);
    expect(size.height).toBe(150);
  });

  it("places the crop so the window is filled exactly", () => {
    const placement = iconCropPlacement(wideImage, fillIconTransform(), ICON_CROP_STAGE_SIZE);

    expect(placement).toMatchObject({
      x: -150,
      y: 0,
      width: 600,
      height: 300
    });
  });

  it("scales the placement to the exported icon size", () => {
    const placement = iconCropPlacement(wideImage, fillIconTransform(), 256);

    expect(placement.width / placement.height).toBeCloseTo(2, 5);
    // The picture covers the output square with no transparent gap.
    expect(placement.x).toBeLessThanOrEqual(0);
    expect(placement.y).toBeLessThanOrEqual(0);
    expect(placement.x + placement.width).toBeGreaterThanOrEqual(256);
    expect(placement.y + placement.height).toBeGreaterThanOrEqual(256);
  });

  it("keeps the spot under the cursor fixed while zooming", () => {
    const point = { x: 40, y: 210 };
    const before = unitUnderPoint(wideImage, fillIconTransform(), point);
    const zoomed = zoomIconAtPoint(wideImage, fillIconTransform(), 2.5, point);
    const after = unitUnderPoint(wideImage, zoomed, point);

    expect(after.x).toBeCloseTo(before.x, 5);
    expect(after.y).toBeCloseTo(before.y, 5);
    expect(zoomed.zoom).toBe(2.5);
  });

  it("clamps zoom to sensible bounds", () => {
    expect(zoomIconAtPoint(wideImage, fillIconTransform(), 50, { x: 150, y: 150 }).zoom).toBe(6);
    expect(zoomIconAtPoint(wideImage, fillIconTransform(), 0, { x: 150, y: 150 }).zoom).toBe(0.05);
  });

  it("never lets the picture be dragged completely out of the window", () => {
    const clamped = clampIconOffset(wideImage, { zoom: 1, x: 50_000, y: -50_000 });
    const size = iconDisplaySize(wideImage, clamped);
    const right = ICON_CROP_STAGE_SIZE / 2 + clamped.x + size.width / 2;
    const bottom = ICON_CROP_STAGE_SIZE / 2 + clamped.y + size.height / 2;

    expect(right).toBeGreaterThan(ICON_CROP_STAGE_SIZE * 0.05);
    expect(bottom).toBeGreaterThan(0);
  });

  it("nudges the picture and keeps it reachable", () => {
    const nudged = nudgeIconTransform(wideImage, fillIconTransform(), 15, -25, ICON_CROP_STAGE_SIZE);

    expect(nudged.x).toBe(15);
    expect(nudged.y).toBe(-25);
  });
});
