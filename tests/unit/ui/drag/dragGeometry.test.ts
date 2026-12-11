import { describe, expect, it } from "vitest";
import {
  computeDropIndex,
  getHorizontalGridPageEdgeDirection,
  getPageEdgeDirection,
  getTileIdFromKey,
  resolveGridPointerDropTarget,
  toDropZone
} from "../../../../src/ui/drag/dragGeometry";

describe("dragGeometry", () => {
  it("converts tile keys to ids", () => {
    expect(getTileIdFromKey("shortcut:abc:def")).toBe("abc:def");
    expect(getTileIdFromKey("abc")).toBe("abc");
  });

  it("computes insertion indexes around the dragged source", () => {
    expect(computeDropIndex(0, 3, "right")).toBe(3);
    expect(computeDropIndex(0, 3, "left")).toBe(2);
    expect(computeDropIndex(3, 0, "right")).toBe(1);
    expect(computeDropIndex(3, 0, "left")).toBe(0);
  });

  it("maps UI positions to domain drop zones", () => {
    expect(toDropZone("left")).toBe("leading");
    expect(toDropZone("center")).toBe("center");
    expect(toDropZone("right")).toBe("trailing");
  });

  it("detects page edge drag zones", () => {
    expect(getPageEdgeDirection(80, 1000, 2)).toBe("prev");
    expect(getPageEdgeDirection(920, 1000, 2)).toBe("next");
    expect(getPageEdgeDirection(500, 1000, 2)).toBeNull();
    expect(getPageEdgeDirection(10, 1000, 1)).toBeNull();
  });

  it("caps page edge zones at reference width", () => {
    expect(getPageEdgeDirection(129, 2000, 2)).toBe("prev");
    expect(getPageEdgeDirection(131, 2000, 2)).toBeNull();
    expect(getPageEdgeDirection(1871, 2000, 2)).toBe("next");
    expect(getPageEdgeDirection(1869, 2000, 2)).toBeNull();
  });

  it("detects grid page edges only inside grid vertical band", () => {
    const rect = { left: 300, right: 900, top: 200, bottom: 500 };

    expect(getHorizontalGridPageEdgeDirection(250, 250, rect, 2, 100)).toBe("prev");
    expect(getHorizontalGridPageEdgeDirection(950, 250, rect, 2, 100)).toBe("next");
    expect(getHorizontalGridPageEdgeDirection(250, 150, rect, 2, 100)).toBeNull();
    expect(getHorizontalGridPageEdgeDirection(950, 550, rect, 2, 100)).toBeNull();
    expect(getHorizontalGridPageEdgeDirection(250, 250, rect, 1, 100)).toBeNull();
  });

  describe("resolveGridPointerDropTarget", () => {
    const rect = (left: number, top: number, width = 100, height = 100) =>
      ({
        left,
        top,
        right: left + width,
        bottom: top + height,
        width,
        height,
        x: left,
        y: top,
        toJSON: () => ({})
      }) as DOMRect;

    const items = [
      { key: "shortcut:a" },
      { key: "shortcut:b" },
      { key: "shortcut:c" },
      { key: "shortcut:d" }
    ];

    const slotRects: Record<string, DOMRect> = {
      "shortcut:a": rect(100, 100),
      "shortcut:b": rect(230, 100),
      "shortcut:c": rect(360, 100),
      "shortcut:d": rect(100, 230)
    };

    it("resolves left, center, and right zones on stationary tile rects", () => {
      expect(
        resolveGridPointerDropTarget({ clientX: 240, clientY: 140, items, slotRects })
      ).toEqual({ key: "shortcut:b", position: "left" });

      expect(
        resolveGridPointerDropTarget({ clientX: 280, clientY: 140, items, slotRects })
      ).toEqual({ key: "shortcut:b", position: "center" });

      expect(
        resolveGridPointerDropTarget({ clientX: 320, clientY: 140, items, slotRects })
      ).toEqual({ key: "shortcut:b", position: "right" });
    });

    it("resolves horizontal gaps between icons instead of returning null", () => {
      expect(
        resolveGridPointerDropTarget({ clientX: 205, clientY: 140, items, slotRects })
      ).toEqual({ key: "shortcut:a", position: "right" });

      expect(
        resolveGridPointerDropTarget({ clientX: 225, clientY: 140, items, slotRects })
      ).toEqual({ key: "shortcut:b", position: "left" });
    });

    it("keeps the open insertion slot stable when the hovered tile has shifted away", () => {
      expect(
        resolveGridPointerDropTarget({
          clientX: 280,
          clientY: 140,
          items,
          slotRects,
          currentTargetKey: "shortcut:b",
          currentPosition: "left"
        })
      ).toEqual({ key: "shortcut:b", position: "left" });

      expect(
        resolveGridPointerDropTarget({
          clientX: 280,
          clientY: 140,
          items,
          slotRects,
          currentTargetKey: "shortcut:a",
          currentPosition: "right"
        })
      ).toEqual({ key: "shortcut:a", position: "right" });
    });

    it("resolves trailing end of a non-final row and returns null past the last tile", () => {
      expect(
        resolveGridPointerDropTarget({ clientX: 500, clientY: 140, items, slotRects })
      ).toEqual({ key: "shortcut:c", position: "right" });

      expect(
        resolveGridPointerDropTarget({ clientX: 280, clientY: 270, items, slotRects })
      ).toBeNull();

      expect(
        resolveGridPointerDropTarget({ clientX: 150, clientY: 360, items, slotRects })
      ).toBeNull();
    });
  });
});
