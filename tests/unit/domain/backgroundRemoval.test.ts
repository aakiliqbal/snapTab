import { describe, expect, it } from "vitest";
import { removeEdgeBackground } from "../../../src/domain/backgroundRemoval";

type Rgb = [number, number, number];

function createPixels(width: number, height: number, color: Rgb, alpha = 255) {
  const data = new Uint8ClampedArray(width * height * 4);

  for (let index = 0; index < width * height; index += 1) {
    data[index * 4] = color[0];
    data[index * 4 + 1] = color[1];
    data[index * 4 + 2] = color[2];
    data[index * 4 + 3] = alpha;
  }

  return data;
}

function paint(data: Uint8ClampedArray, width: number, x: number, y: number, color: Rgb, alpha = 255) {
  const index = (y * width + x) * 4;
  data[index] = color[0];
  data[index + 1] = color[1];
  data[index + 2] = color[2];
  data[index + 3] = alpha;
}

function alphaAt(data: Uint8ClampedArray, width: number, x: number, y: number) {
  return data[(y * width + x) * 4 + 3];
}

describe("removeEdgeBackground", () => {
  it("removes a flat background connected to the edges", () => {
    const width = 8;
    const height = 8;
    const data = createPixels(width, height, [255, 255, 255]);

    for (let y = 3; y <= 4; y += 1) {
      for (let x = 3; x <= 4; x += 1) {
        paint(data, width, x, y, [220, 40, 40]);
      }
    }

    expect(removeEdgeBackground(data, width, height)).toBe(true);
    expect(alphaAt(data, width, 0, 0)).toBe(0);
    expect(alphaAt(data, width, 7, 7)).toBe(0);
    expect(alphaAt(data, width, 3, 3)).toBe(255);
  });

  it("leaves icons that already have a transparent edge alone", () => {
    const width = 4;
    const height = 4;
    const data = createPixels(width, height, [255, 255, 255]);

    paint(data, width, 0, 0, [255, 255, 255], 0);
    const before = Array.from(data);

    expect(removeEdgeBackground(data, width, height)).toBe(false);
    expect(Array.from(data)).toEqual(before);
  });

  it("removes the average corner colour rather than a single pixel", () => {
    const width = 6;
    const height = 6;
    const data = createPixels(width, height, [255, 255, 255]);

    // One noisy corner should not decide the whole cut-out colour.
    paint(data, width, 0, 0, [250, 246, 244]);
    paint(data, width, 2, 2, [30, 120, 220]);

    expect(removeEdgeBackground(data, width, height)).toBe(true);
    expect(alphaAt(data, width, 0, 0)).toBe(0);
    expect(alphaAt(data, width, 2, 2)).toBe(255);
  });

  it("softens pixels that sit just outside the tolerance", () => {
    const width = 9;
    const height = 9;
    const data = createPixels(width, height, [255, 255, 255]);
    // A near-white ring is close to the background but outside tolerance 40.
    for (let y = 2; y <= 6; y += 1) {
      for (let x = 2; x <= 6; x += 1) {
        paint(data, width, x, y, [215, 215, 215]);
      }
    }

    expect(removeEdgeBackground(data, width, height)).toBe(true);
    const edgeAlpha = alphaAt(data, width, 2, 4);

    expect(edgeAlpha).toBeGreaterThan(0);
    expect(edgeAlpha).toBeLessThan(255);
  });

  it("ignores buffers that are too small", () => {
    expect(removeEdgeBackground(new Uint8ClampedArray(8), 1, 1)).toBe(false);
    expect(removeEdgeBackground(new Uint8ClampedArray(8), 2, 2)).toBe(false);
  });
});
