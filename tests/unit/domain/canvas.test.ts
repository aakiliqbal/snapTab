import { describe, expect, it } from "vitest";
import {
  centerWidgetPlacement,
  clampPlacementToCanvas,
  compactEmptyCanvasPages,
  createUniqueCanvasPageId,
  defaultCanvasState,
  defaultWidgetVisualSettings,
  deriveCanvasGrid,
  deriveDefaultWidgetPlacementForConstraints,
  deriveDefaultWidgetPlacements,
  doPlacementsOverlap,
  doesPlacementOverlap,
  filterWidgetsOnPage,
  findNearestFreePlacement,
  getCanvasAlignmentGuides,
  isPlacementInsideCanvas,
  nudgeWidgetPlacement,
  resizeWidgetPlacementEdge,
  resolveResponsiveDefaultWidgetPlacement,
  resolveWidgetPlacement,
  snapPlacementToGrid
} from "../../../src/domain/canvas";

const sampleWidget = (x: number, y: number, width: number, height: number, id = "weather") => ({
  type: id,
  enabled: true,
  placement: { x, y, width, height, zIndex: 8 },
  settings: { visual: { ...defaultWidgetVisualSettings } }
});

describe("canvas placement", () => {
  it("derives square-ish grid dimensions from viewport size", () => {
    expect(deriveCanvasGrid(1920, 1080)).toEqual({ columns: 34, rows: 19 });
  });

  it("derives centered default core widget placements from Canvas size", () => {
    expect(deriveDefaultWidgetPlacements({ columns: 34, rows: 19 })).toEqual({
      search: { x: 11.5, y: 2, width: 11, height: 1, zIndex: 10 },
      shortcutGrid: { x: 10.5, y: 5, width: 13, height: 7, zIndex: 5 }
    });

    expect(deriveDefaultWidgetPlacements({ columns: 20, rows: 12 })).toEqual({
      search: { x: 4.5, y: 2, width: 11, height: 1, zIndex: 10 },
      shortcutGrid: { x: 3.5, y: 5, width: 13, height: 6, zIndex: 5 }
    });
  });

  it("derives anchored placements dynamically from widget manifest constraints", () => {
    expect(
      deriveDefaultWidgetPlacementForConstraints(
        { columns: 34, rows: 19 },
        { defaultSize: { width: 7, height: 4 }, minSize: { width: 4, height: 2 }, resizeAxis: "both", defaultAnchor: "bottom-left", defaultZIndex: 8 }
      )
    ).toEqual({ x: 0, y: 15, width: 7, height: 4, zIndex: 8 });

    expect(
      deriveDefaultWidgetPlacementForConstraints(
        { columns: 34, rows: 19 },
        { defaultSize: { width: 8, height: 5 }, minSize: { width: 4, height: 3 }, resizeAxis: "both", defaultAnchor: "top-right", defaultZIndex: 8 }
      )
    ).toEqual({ x: 26, y: 0, width: 8, height: 5, zIndex: 8 });
  });

  it("resolves only known default core placements responsively", () => {
    expect(
      resolveResponsiveDefaultWidgetPlacement("search", { x: 8, y: 2, width: 11, height: 2, zIndex: 10 }, { columns: 20, rows: 12 })
    ).toEqual({ x: 4.5, y: 2, width: 11, height: 1, zIndex: 10 });

    const customPlacement = { x: 2, y: 4, width: 11, height: 1, zIndex: 10 };
    expect(resolveResponsiveDefaultWidgetPlacement("search", customPlacement, { columns: 20, rows: 12 })).toBe(customPlacement);

    const extPlacement = { x: 0, y: 15, width: 7, height: 4, zIndex: 8 };
    expect(resolveResponsiveDefaultWidgetPlacement("weather", extPlacement, { columns: 20, rows: 12 })).toBe(extPlacement);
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

  it("snaps placements to 1x or 0.25x increments and respects manifest fixedHeight", () => {
    const snapped = snapPlacementToGrid(
      { x: 3.38, y: 4.62, width: 5.4, height: 3.2, zIndex: 8 },
      { columns: 34, rows: 19 },
      1,
      "custom"
    );
    expect(snapped).toEqual({ x: 3, y: 5, width: 5, height: 3, zIndex: 8 });

    const fixedBanner = snapPlacementToGrid(
      { x: 3.14, y: 2.38, width: 10.6, height: 2.4, zIndex: 10 },
      { columns: 34, rows: 19 },
      0.25,
      "customBanner",
      { fixedHeight: 1 }
    );
    expect(fixedBanner).toEqual({ x: 3.25, y: 2.5, width: 10.5, height: 1, zIndex: 10 });
  });

  it("nudges widgets by grid or sub-grid steps and refuses overlaps", () => {
    const grid = { columns: 34, rows: 19 };
    const widgets = {
      ...defaultCanvasState.widgets,
      dateTime: sampleWidget(2, 2, 4, 3, "dateTime"),
      weather: sampleWidget(7, 2, 4, 3, "weather")
    };

    const nudged = nudgeWidgetPlacement(widgets.dateTime.placement, "right", 0.25, grid, widgets, "dateTime");
    expect(nudged.x).toBe(2.25);

    const blocked = nudgeWidgetPlacement({ x: 3, y: 2, width: 4, height: 3, zIndex: 8 }, "right", 1, grid, widgets, "dateTime");
    expect(blocked).toEqual({ x: 3, y: 2, width: 4, height: 3, zIndex: 8 });
  });

  it("resizes widgets edge-by-edge and honors horizontal resize constraints", () => {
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

  it("centers widgets and reports alignment guides for dynamic sibling widgets", () => {
    const grid = { columns: 34, rows: 19 };
    const widgets = {
      ...defaultCanvasState.widgets,
      weather: sampleWidget(2, 15, 6, 3, "weather"),
      dateTime: sampleWidget(2, 0, 6, 3, "dateTime")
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

  it("isolates collisions per page and auto-removes empty canvas pages", () => {
    const pages = [{ id: "canvas-page-1" }, { id: "canvas-page-2" }, { id: "canvas-page-3" }];
    expect(createUniqueCanvasPageId(pages)).toBe("canvas-page-4");

    const widgets = {
      ...defaultCanvasState.widgets,
      search: { ...defaultCanvasState.widgets.search, placement: { ...defaultCanvasState.widgets.search.placement, pageId: "canvas-page-1" } },
      shortcutGrid: { ...defaultCanvasState.widgets.shortcutGrid, placement: { ...defaultCanvasState.widgets.shortcutGrid.placement, pageId: "canvas-page-1" } },
      weather: {
        ...sampleWidget(2, 2, 6, 3, "weather"),
        placement: { x: 2, y: 2, width: 6, height: 3, zIndex: 8, pageId: "canvas-page-2" }
      }
    };

    // Same coordinates on a different page do not collide.
    expect(
      doesPlacementOverlap({ x: 2, y: 2, width: 6, height: 3, zIndex: 8, pageId: "canvas-page-1" }, widgets, "note")
    ).toBe(false);
    expect(
      doesPlacementOverlap({ x: 2, y: 2, width: 6, height: 3, zIndex: 8, pageId: "canvas-page-2" }, widgets, "note")
    ).toBe(true);

    expect(Object.keys(filterWidgetsOnPage(widgets, "canvas-page-2", pages, "canvas-page-1"))).toEqual(["weather"]);

    // Page 3 is empty -> removed; if homePageId pointed to empty page 3, promote first non-empty page.
    const compacted = compactEmptyCanvasPages({
      ...defaultCanvasState,
      pages,
      homePageId: "canvas-page-3",
      widgets
    });
    expect(compacted.pages.map((p) => p.id)).toEqual(["canvas-page-1", "canvas-page-2"]);
    expect(compacted.homePageId).toBe("canvas-page-1");

    // preservePageId keeps an empty drag destination page alive mid-drag.
    const preserved = compactEmptyCanvasPages(
      { ...defaultCanvasState, pages, homePageId: "canvas-page-1", widgets },
      "canvas-page-3"
    );
    expect(preserved.pages.map((p) => p.id)).toEqual(["canvas-page-1", "canvas-page-2", "canvas-page-3"]);
  });
});
