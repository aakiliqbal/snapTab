import { describe, expect, it } from "vitest";
import {
  centerWidgetPlacement,
  clampPlacementToCanvas,
  defaultCanvasState,
  deriveDefaultWidgetPlacements,
  deriveCanvasGrid,
  doPlacementsOverlap,
  doesPlacementOverlap,
  findNearestFreePlacement,
  getCanvasAlignmentGuides,
  isPlacementInsideCanvas,
  nudgeWidgetPlacement,
  resizeWidgetPlacementEdge,
  resolveResponsiveDefaultWidgetPlacement,
  resolveWidgetPlacement,
  snapPlacementToGrid
} from "../../../src/domain/canvas";

describe("canvas placement", () => {
  it("derives square-ish grid dimensions from viewport size", () => {
    expect(deriveCanvasGrid(1920, 1080)).toEqual({ columns: 34, rows: 19 });
  });

  it("derives centered default Widget placements from Canvas size", () => {
    expect(deriveDefaultWidgetPlacements({ columns: 34, rows: 19 })).toEqual({
      search: { x: 11.5, y: 2, width: 11, height: 1, zIndex: 10 },
      shortcutGrid: { x: 10.5, y: 5, width: 13, height: 7, zIndex: 5 },
      weather: { x: 0, y: 15, width: 7, height: 4, zIndex: 8 },
      dateTime: { x: 0, y: 0, width: 7, height: 3, zIndex: 8 },
      rss: { x: 26, y: 0, width: 8, height: 5, zIndex: 8 }
    });

    expect(deriveDefaultWidgetPlacements({ columns: 20, rows: 12 })).toEqual({
      search: { x: 4.5, y: 2, width: 11, height: 1, zIndex: 10 },
      shortcutGrid: { x: 3.5, y: 5, width: 13, height: 6, zIndex: 5 },
      weather: { x: 0, y: 8, width: 7, height: 4, zIndex: 8 },
      dateTime: { x: 0, y: 0, width: 7, height: 3, zIndex: 8 },
      rss: { x: 12, y: 5, width: 8, height: 5, zIndex: 8 }
    });
  });

  it("resolves only known default placements responsively", () => {
    expect(
      resolveResponsiveDefaultWidgetPlacement("search", { x: 8, y: 2, width: 11, height: 2, zIndex: 10 }, { columns: 20, rows: 12 })
    ).toEqual({ x: 4.5, y: 2, width: 11, height: 1, zIndex: 10 });

    const customPlacement = { x: 2, y: 4, width: 11, height: 1, zIndex: 10 };
    expect(resolveResponsiveDefaultWidgetPlacement("search", customPlacement, { columns: 20, rows: 12 })).toBe(customPlacement);
    expect(
      resolveResponsiveDefaultWidgetPlacement("weather", { x: 29, y: 0, width: 5, height: 2, zIndex: 8 }, { columns: 20, rows: 12 })
    ).toEqual({ x: 0, y: 8, width: 7, height: 4, zIndex: 8 });
    expect(
      resolveResponsiveDefaultWidgetPlacement("dateTime", { x: 0, y: 0, width: 7, height: 3, zIndex: 8 }, { columns: 20, rows: 12 })
    ).toEqual({ x: 0, y: 0, width: 7, height: 3, zIndex: 8 });
    expect(
      resolveResponsiveDefaultWidgetPlacement("rss", { x: 26, y: 0, width: 8, height: 5, zIndex: 8 }, { columns: 20, rows: 12 })
    ).toEqual({ x: 12, y: 5, width: 8, height: 5, zIndex: 8 });
  });

  it("keeps fractional placement while clamping inside the canvas", () => {
    expect(clampPlacementToCanvas({ x: 30.25, y: 18.5, width: 8.4, height: 4.2, zIndex: 1.2 }, { columns: 34, rows: 19 })).toEqual({
      x: 25.6,
      y: 14.8,
      width: 8.4,
      height: 4.2,
      zIndex: 1
    });
  });

  it("clamps oversized placement to canvas size", () => {
    expect(clampPlacementToCanvas({ x: 30, y: 18, width: 80, height: 40, zIndex: 1 }, { columns: 34, rows: 19 })).toEqual({
      x: 0,
      y: 0,
      width: 34,
      height: 19,
      zIndex: 1
    });
  });

  it("clamps integer placement inside the canvas", () => {
    expect(clampPlacementToCanvas({ x: 30, y: 18, width: 8, height: 4, zIndex: 1 }, { columns: 34, rows: 19 })).toEqual({
      x: 26,
      y: 15,
      width: 8,
      height: 4,
      zIndex: 1
    });
  });

  it("detects bounds and overlap against enabled widgets only", () => {
    const widgets = {
      ...defaultCanvasState.widgets,
      search: {
        ...defaultCanvasState.widgets.search,
        enabled: false
      }
    };

    expect(isPlacementInsideCanvas({ x: 0, y: 0, width: 2, height: 2, zIndex: 1 }, { columns: 4, rows: 4 })).toBe(true);
    expect(isPlacementInsideCanvas({ x: 3, y: 3, width: 2, height: 2, zIndex: 1 }, { columns: 4, rows: 4 })).toBe(false);
    expect(doesPlacementOverlap(defaultCanvasState.widgets.search.placement, widgets, "shortcutGrid")).toBe(false);
  });

  it("rejects overlapping placement and keeps fallback", () => {
    const fallback = { x: 0, y: 0, width: 4, height: 2, zIndex: 1 };
    const resolved = resolveWidgetPlacement(
      defaultCanvasState.widgets.shortcutGrid.placement,
      { columns: 34, rows: 19 },
      defaultCanvasState.widgets,
      "search",
      fallback
    );

    expect(resolved).toEqual(fallback);
  });

  it("finds nearest free placement when a disabled widget is re-enabled", () => {
    const widgets = {
      ...defaultCanvasState.widgets,
      search: {
        ...defaultCanvasState.widgets.search,
        enabled: false
      }
    };

    const placement = findNearestFreePlacement(
      { x: 4, y: 6, width: 4, height: 2, zIndex: 10 },
      { columns: 34, rows: 19 },
      widgets,
      "search"
    );

    expect(placement).not.toBeNull();
    expect(doPlacementsOverlap(placement!, defaultCanvasState.widgets.shortcutGrid.placement)).toBe(false);
  });

  it("snaps placements to 1x or 0.25x increments while preserving search height lock", () => {
    const snapped = snapPlacementToGrid(
      { x: 3.38, y: 4.62, width: 5.4, height: 3.2, zIndex: 8 },
      { columns: 34, rows: 19 },
      1,
      "rss"
    );
    expect(snapped).toEqual({ x: 3, y: 5, width: 5, height: 3, zIndex: 8 });

    const fineSearch = snapPlacementToGrid(
      { x: 3.14, y: 2.38, width: 10.6, height: 2.4, zIndex: 10 },
      { columns: 34, rows: 19 },
      0.25,
      "search"
    );
    expect(fineSearch).toEqual({ x: 3.25, y: 2.5, width: 10.5, height: 1, zIndex: 10 });
  });

  it("nudges widgets by grid or sub-grid steps and refuses overlaps", () => {
    const grid = { columns: 34, rows: 19 };
    const widgets = {
      ...defaultCanvasState.widgets,
      dateTime: {
        ...defaultCanvasState.widgets.dateTime,
        placement: { x: 2, y: 2, width: 4, height: 3, zIndex: 8 }
      },
      weather: {
        ...defaultCanvasState.widgets.weather,
        placement: { x: 7, y: 2, width: 4, height: 3, zIndex: 8 }
      }
    };

    const nudged = nudgeWidgetPlacement(widgets.dateTime.placement, "right", 0.25, grid, widgets, "dateTime");
    expect(nudged.x).toBe(2.25);

    const blocked = nudgeWidgetPlacement({ x: 3, y: 2, width: 4, height: 3, zIndex: 8 }, "right", 1, grid, widgets, "dateTime");
    expect(blocked).toEqual({ x: 3, y: 2, width: 4, height: 3, zIndex: 8 });
  });

  it("resizes widgets edge-by-edge and keeps search height fixed", () => {
    const grid = { columns: 34, rows: 19 };
    const widgets = defaultCanvasState.widgets;

    const expandedLeft = resizeWidgetPlacementEdge(
      { x: 4, y: 14, width: 6, height: 3, zIndex: 8 },
      "left",
      -1,
      1,
      grid,
      widgets,
      "weather"
    );
    expect(expandedLeft).toMatchObject({ x: 3, width: 7 });

    const shrunkRightFine = resizeWidgetPlacementEdge(
      { x: 3, y: 14, width: 7, height: 3, zIndex: 8 },
      "right",
      -0.25,
      0.25,
      grid,
      widgets,
      "weather"
    );
    expect(shrunkRightFine).toMatchObject({ x: 3, width: 6.75 });

    const subCellResize = resizeWidgetPlacementEdge(
      { x: 3, y: 14, width: 1, height: 1, zIndex: 8 },
      "right",
      -0.5,
      0.25,
      grid,
      widgets,
      "weather"
    );
    expect(subCellResize).toMatchObject({ x: 3, width: 0.5, height: 1 });

    const quarterCellResize = resizeWidgetPlacementEdge(
      { x: 3, y: 14, width: 0.5, height: 0.5, zIndex: 8 },
      "bottom",
      -0.25,
      0.25,
      grid,
      widgets,
      "weather"
    );
    expect(quarterCellResize).toMatchObject({ x: 3, width: 0.5, height: 0.25 });

    const blockedVerticalSearch = resizeWidgetPlacementEdge(
      widgets.search.placement,
      "bottom",
      1,
      1,
      grid,
      widgets,
      "search",
      "horizontal"
    );
    expect(blockedVerticalSearch).toEqual(widgets.search.placement);
  });

  it("centers widgets and reports alignment guides for canvas and sibling widgets", () => {
    const grid = { columns: 34, rows: 19 };
    const widgets = {
      ...defaultCanvasState.widgets,
      weather: {
        ...defaultCanvasState.widgets.weather,
        placement: { x: 2, y: 15, width: 6, height: 3, zIndex: 8 }
      },
      dateTime: {
        ...defaultCanvasState.widgets.dateTime,
        placement: { x: 2, y: 0, width: 6, height: 3, zIndex: 8 }
      }
    };

    const centered = centerWidgetPlacement(
      { x: 2, y: 15, width: 6, height: 3, zIndex: 8 },
      "horizontal",
      grid,
      widgets,
      "weather",
      1
    );
    expect(centered.x).toBe(14);

    const guides = getCanvasAlignmentGuides(
      { x: 2, y: 15, width: 6, height: 3, zIndex: 8 },
      grid,
      widgets,
      "weather"
    );
    expect(guides.some((guide) => guide.axis === "x" && guide.cellPosition === 2)).toBe(true);
  });
});
