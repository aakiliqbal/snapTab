import type { WidgetPlacementConstraints } from "./widgetContract";
import type { SearchProviderId, SearchVerticalId } from "./tabState";

export type CoreWidgetId = "search" | "shortcutGrid";
export type WidgetId = string;
export type WidgetInstanceId = string;

export const MIN_WIDGET_SPAN = 0.25;
export type GridSnapStep = 1 | 0.5 | 0.25;

export const DEFAULT_CANVAS_PAGE_ID = "canvas-page-1";

export type CanvasPage = {
  id: string;
  label?: string;
};

export type WidgetPlacement = {
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  pageId?: string;
};

export type WidgetVisualSettings = {
  showBackground: boolean;
  backgroundColor: string;
  backgroundOpacity: number;
  showBorder: boolean;
  borderColor: string;
  borderOpacity: number;
  radius: number;
  shadow: number;
  padding: number;
};

export type SearchMode = "web" | "ai";

export type AiAgentConfig = {
  id: string;
  label: string;
  urlTemplate: string;
  copyToClipboard?: boolean;
  autoSubmit?: boolean;
  builtIn?: boolean;
};

export const DEFAULT_AI_AGENTS: readonly AiAgentConfig[] = [
  { id: "gemini", label: "Gemini", urlTemplate: "https://gemini.google.com/app?q={q}", copyToClipboard: true, builtIn: true },
  { id: "chatgpt", label: "ChatGPT", urlTemplate: "https://chatgpt.com/?q={q}", builtIn: true },
  { id: "claude", label: "Claude", urlTemplate: "https://claude.ai/new?q={q}", copyToClipboard: true, builtIn: true },
  { id: "perplexity", label: "Perplexity", urlTemplate: "https://www.perplexity.ai/search?q={q}", builtIn: true }
];

export type CustomSearchEngine = {
  id: string;
  label: string;
  urlTemplate: string;
};

export type SearchWidgetSettings = {
  searchProvider: SearchProviderId;
  activeCustomEngineId: string | null;
  customSearchEngines: CustomSearchEngine[];
  enableAutocomplete: boolean;
  searchVertical: SearchVerticalId;
  searchMode: SearchMode;
  activeAiAgentId: string;
  aiAgents: AiAgentConfig[];
  showProviderTabs: boolean;
  showSearchMark: boolean;
  opacity: number;
  radius: number;
  visual: WidgetVisualSettings;
};

export type ShortcutPageAnimation =
  | "slide"
  | "zoom"
  | "accordion"
  | "flip"
  | "flipVertical"
  | "depth"
  | "cube"
  | "cylinder"
  | "stack"
  | "tablet"
  | "revolvingDoor"
  | "inAndOut"
  | "glass"
  | "wipe"
  | "zoomFade"
  | "throw"
  | "wheel"
  | "fade"
  | "none";

export type FolderAnimation =
  | "spring"
  | "crt"
  | "genie"
  | "iris"
  | "unfold"
  | "blinds"
  | "blurFade"
  | "none";

export type ShortcutGridWidgetSettings = {
  iconSize: number;
  columnSpacing: number;
  lineSpacing: number;
  openInNewTab: boolean;
  showLabels: boolean;
  showPageDots: boolean;
  pageAnimation: ShortcutPageAnimation;
  folderAnimation: FolderAnimation;
  visual: WidgetVisualSettings;
};

export type DynamicWidgetSettings = Record<string, unknown> & {
  visual: WidgetVisualSettings;
};

export type WidgetState<TSettings = DynamicWidgetSettings, TType extends WidgetId = WidgetId> = {
  type: TType;
  enabled: boolean;
  placement: WidgetPlacement;
  settings: TSettings;
};

export type WidgetInstanceByType = {
  search: WidgetState<SearchWidgetSettings, "search">;
  shortcutGrid: WidgetState<ShortcutGridWidgetSettings, "shortcutGrid">;
  [key: string]: WidgetState<DynamicWidgetSettings, string>;
};

export type WidgetInstance = WidgetState<any, WidgetId>;

export type CanvasWidgets = {
  search: WidgetState<SearchWidgetSettings, "search">;
  shortcutGrid: WidgetState<ShortcutGridWidgetSettings, "shortcutGrid">;
  [key: string]: WidgetInstance;
};

export type CanvasState = {
  targetCellSize: number;
  pages: CanvasPage[];
  homePageId: string;
  pageAnimation: ShortcutPageAnimation;
  showPageDots: boolean;
  widgets: CanvasWidgets;
};

export type CanvasGrid = {
  columns: number;
  rows: number;
};

export type WidgetPlacementBehavior = Partial<Pick<WidgetPlacementConstraints, "fixedHeight" | "resizeAxis" | "minSize" | "maxSize">>;

const fallbackCanvasGrid: CanvasGrid = { columns: 34, rows: 19 };
const searchTopMargin = 2;
const widgetGap = 2;
const canvasBottomMargin = 1;
const defaultSearchSize = { width: 11, height: 1 };
const defaultShortcutGridSize = { width: 13, height: 7 };

export const defaultWidgetVisualSettings: WidgetVisualSettings = {
  showBackground: false,
  backgroundColor: "#0f172a",
  backgroundOpacity: 34,
  showBorder: false,
  borderColor: "#ffffff",
  borderOpacity: 18,
  radius: 18,
  shadow: 18,
  padding: 0
};

export const defaultCanvasState: CanvasState = {
  targetCellSize: 56,
  pages: [{ id: DEFAULT_CANVAS_PAGE_ID }],
  homePageId: DEFAULT_CANVAS_PAGE_ID,
  pageAnimation: "slide",
  showPageDots: true,
  widgets: {
    search: {
      type: "search",
      enabled: true,
      placement: deriveDefaultWidgetPlacements(fallbackCanvasGrid).search,
      settings: {
        searchProvider: "google",
        activeCustomEngineId: null,
        customSearchEngines: [],
        enableAutocomplete: false,
        searchVertical: "web",
        searchMode: "web",
        activeAiAgentId: "gemini",
        aiAgents: DEFAULT_AI_AGENTS.map((agent) => ({ ...agent })),
        showProviderTabs: true,
        showSearchMark: true,
        opacity: 96,
        radius: 100,
        visual: { ...defaultWidgetVisualSettings }
      }
    },
    shortcutGrid: {
      type: "shortcutGrid",
      enabled: true,
      placement: deriveDefaultWidgetPlacements(fallbackCanvasGrid).shortcutGrid,
      settings: {
        iconSize: 100,
        columnSpacing: 100,
        lineSpacing: 100,
        openInNewTab: true,
        showLabels: true,
        showPageDots: true,
        pageAnimation: "slide",
        folderAnimation: "spring",
        visual: { ...defaultWidgetVisualSettings }
      }
    }
  }
};

export function deriveCanvasGrid(width: number, height: number, targetCellSize = defaultCanvasState.targetCellSize): CanvasGrid {
  const columns = Math.max(1, Math.floor(width / targetCellSize));
  const rows = Math.max(1, Math.floor(height / targetCellSize));
  return { columns, rows };
}

export function deriveDefaultWidgetPlacements(grid: CanvasGrid): {
  search: WidgetPlacement;
  shortcutGrid: WidgetPlacement;
} {
  const searchWidth = Math.min(defaultSearchSize.width, grid.columns);
  const searchHeight = Math.min(defaultSearchSize.height, grid.rows);
  const searchPlacement = clampPlacementToCanvas(
    {
      x: centerOffset(grid.columns, searchWidth),
      y: Math.min(searchTopMargin, Math.max(0, grid.rows - searchHeight)),
      width: searchWidth,
      height: searchHeight,
      zIndex: 10
    },
    grid
  );
  const shortcutGridY = searchPlacement.y + searchPlacement.height + widgetGap;
  const shortcutGridWidth = Math.min(defaultShortcutGridSize.width, grid.columns);
  const availableShortcutGridHeight = Math.max(1, grid.rows - shortcutGridY - canvasBottomMargin);
  const shortcutGridHeight = Math.min(defaultShortcutGridSize.height, availableShortcutGridHeight);

  return {
    search: searchPlacement,
    shortcutGrid: clampPlacementToCanvas(
      {
        x: centerOffset(grid.columns, shortcutGridWidth),
        y: shortcutGridY,
        width: shortcutGridWidth,
        height: shortcutGridHeight,
        zIndex: 5
      },
      grid
    )
  };
}

export function deriveDefaultWidgetPlacementForConstraints(
  grid: CanvasGrid,
  constraints: WidgetPlacementConstraints
): WidgetPlacement {
  const width = Math.min(constraints.defaultSize.width, grid.columns);
  const height = Math.min(constraints.fixedHeight ?? constraints.defaultSize.height, grid.rows);
  const zIndex = constraints.defaultZIndex ?? 8;
  const anchor = constraints.defaultAnchor ?? "top-left";

  let x = 0;
  let y = 0;

  switch (anchor) {
    case "top-center":
      x = centerOffset(grid.columns, width);
      y = 0;
      break;
    case "top-right":
      x = Math.max(0, grid.columns - width);
      y = 0;
      break;
    case "bottom-left":
      x = 0;
      y = Math.max(0, grid.rows - height);
      break;
    case "bottom-center":
      x = centerOffset(grid.columns, width);
      y = Math.max(0, grid.rows - height);
      break;
    case "bottom-right":
      x = Math.max(0, grid.columns - width);
      y = Math.max(0, grid.rows - height);
      break;
    case "center":
      x = centerOffset(grid.columns, width);
      y = centerOffset(grid.rows, height);
      break;
    case "top-left":
    default:
      x = 0;
      y = 0;
      break;
  }

  return clampPlacementToCanvas({ x, y, width, height, zIndex }, grid);
}

export function resolveResponsiveDefaultWidgetPlacement(
  widgetId: WidgetId,
  placement: WidgetPlacement,
  grid: CanvasGrid
): WidgetPlacement {
  if (!isKnownDefaultWidgetPlacement(widgetId, placement)) {
    return placement;
  }

  const defaults = deriveDefaultWidgetPlacements(grid);
  if (widgetId === "search") {
    return defaults.search;
  }
  if (widgetId === "shortcutGrid") {
    return defaults.shortcutGrid;
  }

  return placement;
}

export function clampPlacementToCanvas(placement: WidgetPlacement, grid: CanvasGrid): WidgetPlacement {
  const width = Math.min(Math.max(MIN_WIDGET_SPAN, placement.width), grid.columns);
  const height = Math.min(Math.max(MIN_WIDGET_SPAN, placement.height), grid.rows);
  return {
    ...placement,
    x: Math.min(Math.max(0, placement.x), Math.max(0, grid.columns - width)),
    y: Math.min(Math.max(0, placement.y), Math.max(0, grid.rows - height)),
    width,
    height,
    zIndex: Math.round(placement.zIndex)
  };
}

export function isPlacementInsideCanvas(placement: WidgetPlacement, grid: CanvasGrid): boolean {
  return (
    placement.x >= 0 &&
    placement.y >= 0 &&
    placement.width >= MIN_WIDGET_SPAN &&
    placement.height >= MIN_WIDGET_SPAN &&
    placement.x + placement.width <= grid.columns &&
    placement.y + placement.height <= grid.rows
  );
}

export function doPlacementsOverlap(first: WidgetPlacement, second: WidgetPlacement): boolean {
  return !(
    first.x + first.width <= second.x ||
    second.x + second.width <= first.x ||
    first.y + first.height <= second.y ||
    second.y + second.height <= first.y
  );
}

export function createUniqueCanvasPageId(pages: readonly CanvasPage[]): string {
  const taken = new Set(pages.map((page) => page.id));
  let index = pages.length + 1;
  while (taken.has(`canvas-page-${index}`)) {
    index += 1;
  }
  return `canvas-page-${index}`;
}

export function resolveWidgetPageId(
  placement: WidgetPlacement,
  pages: readonly CanvasPage[],
  fallbackPageId?: string
): string {
  const fallback =
    fallbackPageId && pages.some((page) => page.id === fallbackPageId)
      ? fallbackPageId
      : (pages[0]?.id ?? DEFAULT_CANVAS_PAGE_ID);
  if (placement.pageId && pages.some((page) => page.id === placement.pageId)) {
    return placement.pageId;
  }
  return fallback;
}

export function filterWidgetsOnPage(
  widgets: CanvasWidgets,
  pageId: string,
  pages: readonly CanvasPage[],
  fallbackPageId?: string
): CanvasWidgets {
  const filtered: Record<string, WidgetInstance> = {};
  for (const [id, widget] of Object.entries(widgets)) {
    if (!widget) continue;
    if (resolveWidgetPageId(widget.placement, pages, fallbackPageId) === pageId) {
      filtered[id] = widget;
    }
  }
  return filtered as CanvasWidgets;
}

export function countWidgetsOnCanvasPage(
  widgets: CanvasWidgets,
  pageId: string,
  pages: readonly CanvasPage[],
  fallbackPageId?: string
): number {
  let count = 0;
  for (const widget of Object.values(widgets)) {
    if (!widget || !widget.enabled) continue;
    if (resolveWidgetPageId(widget.placement, pages, fallbackPageId) === pageId) {
      count += 1;
    }
  }
  return count;
}

/**
 * Automatically drops empty canvas pages (always keeping at least 1 page and
 * any explicitly preserved page id such as an active drag target).
 * Promotes the first remaining page to `homePageId` if the home page was removed.
 */
export function compactEmptyCanvasPages(
  canvas: CanvasState,
  preservePageId?: string
): CanvasState {
  if (canvas.pages.length <= 1) {
    return canvas;
  }

  const kept = canvas.pages.filter((page) => {
    if (preservePageId && page.id === preservePageId) {
      return true;
    }
    return countWidgetsOnCanvasPage(canvas.widgets, page.id, canvas.pages, canvas.homePageId) > 0;
  });

  const nextPages = kept.length > 0 ? kept : [canvas.pages[0]];
  if (nextPages.length === canvas.pages.length) {
    return canvas;
  }

  const nextHomePageId = nextPages.some((page) => page.id === canvas.homePageId)
    ? canvas.homePageId
    : nextPages[0].id;

  return {
    ...canvas,
    pages: nextPages,
    homePageId: nextHomePageId
  };
}

export function doesPlacementOverlap(
  placement: WidgetPlacement,
  widgets: CanvasWidgets,
  ignoreWidgetId: WidgetId | null = null
): boolean {
  return Object.entries(widgets).some(([id, widget]) => {
    if (id === ignoreWidgetId || !widget || !widget.enabled) {
      return false;
    }
    if (placement.pageId && widget.placement.pageId && placement.pageId !== widget.placement.pageId) {
      return false;
    }

    return doPlacementsOverlap(placement, widget.placement);
  });
}

export function resolveWidgetPlacement(
  placement: WidgetPlacement,
  grid: CanvasGrid,
  widgets: CanvasWidgets,
  widgetId: WidgetId,
  fallback: WidgetPlacement
): WidgetPlacement {
  const clamped = clampPlacementToCanvas(placement, grid);
  if (!doesPlacementOverlap(clamped, widgets, widgetId)) {
    return clamped;
  }

  return clampPlacementToCanvas(fallback, grid);
}

export function findNearestFreePlacement(
  preferred: WidgetPlacement,
  grid: CanvasGrid,
  widgets: CanvasWidgets,
  widgetId: WidgetId
): WidgetPlacement | null {
  const size = clampPlacementToCanvas(preferred, grid);
  const candidates: WidgetPlacement[] = [];

  for (let y = 0; y <= grid.rows - size.height; y += 1) {
    for (let x = 0; x <= grid.columns - size.width; x += 1) {
      candidates.push({ ...size, x, y });
    }
  }

  candidates.sort((a, b) => distance(a, preferred) - distance(b, preferred));
  return candidates.find((candidate) => !doesPlacementOverlap(candidate, widgets, widgetId)) ?? null;
}

export type WidgetNudgeDirection = "left" | "right" | "up" | "down";
export type WidgetResizeEdge = "left" | "right" | "top" | "bottom";
export type CanvasAlignmentGuide = {
  axis: "x" | "y";
  label: string;
  cellPosition: number;
};

export function snapValueToStep(value: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) {
    return value;
  }

  return Math.round(Math.round(value / step) * step * 1000) / 1000;
}

export function resolveFixedHeight(widgetId?: WidgetId, behavior?: WidgetPlacementBehavior): number | undefined {
  if (behavior?.fixedHeight !== undefined) {
    return behavior.fixedHeight;
  }
  return widgetId === "search" ? 1 : undefined;
}

export function snapPlacementToGrid(
  placement: WidgetPlacement,
  grid: CanvasGrid,
  step = 1,
  widgetId?: WidgetId,
  behavior?: WidgetPlacementBehavior
): WidgetPlacement {
  const minSpan = Math.min(1, Math.max(MIN_WIDGET_SPAN, step));
  const width = Math.max(minSpan, Math.min(grid.columns, snapValueToStep(placement.width, step)));
  const fixedHeight = resolveFixedHeight(widgetId, behavior);
  const rawHeight = fixedHeight ?? snapValueToStep(placement.height, step);
  const height = Math.max(minSpan, Math.min(grid.rows, rawHeight));
  const x = snapValueToStep(placement.x, step);
  const y = snapValueToStep(placement.y, step);

  return clampPlacementToCanvas(
    {
      ...placement,
      x,
      y,
      width,
      height
    },
    grid
  );
}

export function nudgeWidgetPlacement(
  placement: WidgetPlacement,
  direction: WidgetNudgeDirection,
  step: number,
  grid: CanvasGrid,
  widgets: CanvasWidgets,
  widgetId: WidgetId,
  behavior?: WidgetPlacementBehavior
): WidgetPlacement {
  const deltaX = direction === "left" ? -step : direction === "right" ? step : 0;
  const deltaY = direction === "up" ? -step : direction === "down" ? step : 0;
  const fixedHeight = resolveFixedHeight(widgetId, behavior);
  const candidate = clampPlacementToCanvas(
    {
      ...placement,
      x: snapValueToStep(placement.x + deltaX, step),
      y: snapValueToStep(placement.y + deltaY, step),
      height: fixedHeight ?? placement.height
    },
    grid
  );

  return resolveWidgetPlacement(candidate, grid, widgets, widgetId, placement);
}

export function resizeWidgetPlacementEdge(
  placement: WidgetPlacement,
  edge: WidgetResizeEdge,
  delta: number,
  step: number,
  grid: CanvasGrid,
  widgets: CanvasWidgets,
  widgetId: WidgetId,
  resizeAxis: "both" | "horizontal" = "both",
  behavior?: WidgetPlacementBehavior
): WidgetPlacement {
  const effectiveAxis = behavior?.resizeAxis ?? resizeAxis;
  if (effectiveAxis === "horizontal" && (edge === "top" || edge === "bottom")) {
    return placement;
  }

  const minSpan = Math.min(1, Math.max(MIN_WIDGET_SPAN, step));
  let left = placement.x;
  let right = placement.x + placement.width;
  let top = placement.y;
  let bottom = placement.y + placement.height;
  const signedDelta = snapValueToStep(delta, step);

  if (edge === "left") {
    left = Math.min(Math.max(0, snapValueToStep(left + signedDelta, step)), right - minSpan);
  } else if (edge === "right") {
    right = Math.max(Math.min(grid.columns, snapValueToStep(right + signedDelta, step)), left + minSpan);
  } else if (edge === "top") {
    top = Math.min(Math.max(0, snapValueToStep(top + signedDelta, step)), bottom - minSpan);
  } else if (edge === "bottom") {
    bottom = Math.max(Math.min(grid.rows, snapValueToStep(bottom + signedDelta, step)), top + minSpan);
  }

  const fixedHeight = resolveFixedHeight(widgetId, behavior);
  const candidate = clampPlacementToCanvas(
    {
      ...placement,
      x: left,
      y: top,
      width: Math.max(minSpan, snapValueToStep(right - left, step)),
      height: fixedHeight ?? Math.max(minSpan, snapValueToStep(bottom - top, step))
    },
    grid
  );

  return resolveWidgetPlacement(candidate, grid, widgets, widgetId, placement);
}

export function centerWidgetPlacement(
  placement: WidgetPlacement,
  axis: "horizontal" | "vertical",
  grid: CanvasGrid,
  widgets: CanvasWidgets,
  widgetId: WidgetId,
  step = 1
): WidgetPlacement {
  const candidate = clampPlacementToCanvas(
    {
      ...placement,
      x: axis === "horizontal" ? snapValueToStep(centerOffset(grid.columns, placement.width), step) : placement.x,
      y: axis === "vertical" ? snapValueToStep(centerOffset(grid.rows, placement.height), step) : placement.y
    },
    grid
  );

  return resolveWidgetPlacement(candidate, grid, widgets, widgetId, placement);
}

export function getCanvasAlignmentGuides(
  placement: WidgetPlacement,
  grid: CanvasGrid,
  widgets: CanvasWidgets,
  widgetId: WidgetId,
  threshold = 0.2
): CanvasAlignmentGuide[] {
  const guides: CanvasAlignmentGuide[] = [];
  const xMid = placement.x + placement.width / 2;
  const xEnd = placement.x + placement.width;
  const yMid = placement.y + placement.height / 2;
  const yEnd = placement.y + placement.height;

  const canvasXTargets = [
    { label: "Left", position: 0 },
    { label: "Center", position: grid.columns / 2 },
    { label: "Right", position: grid.columns }
  ];
  const canvasYTargets = [
    { label: "Top", position: 0 },
    { label: "Middle", position: grid.rows / 2 },
    { label: "Bottom", position: grid.rows }
  ];

  for (const target of canvasXTargets) {
    const matches =
      Math.abs(placement.x - target.position) <= threshold ||
      Math.abs(xMid - target.position) <= threshold ||
      Math.abs(xEnd - target.position) <= threshold;
    if (matches) {
      guides.push({ axis: "x", label: target.label, cellPosition: target.position });
    }
  }

  for (const target of canvasYTargets) {
    const matches =
      Math.abs(placement.y - target.position) <= threshold ||
      Math.abs(yMid - target.position) <= threshold ||
      Math.abs(yEnd - target.position) <= threshold;
    if (matches) {
      guides.push({ axis: "y", label: target.label, cellPosition: target.position });
    }
  }

  for (const [otherId, otherWidget] of Object.entries(widgets)) {
    if (otherId === widgetId || !otherWidget || !otherWidget.enabled) {
      continue;
    }

    const other = otherWidget.placement;
    const siblingXPositions = [other.x, other.x + other.width / 2, other.x + other.width];
    for (const pos of siblingXPositions) {
      if (
        (Math.abs(placement.x - pos) <= threshold ||
          Math.abs(xMid - pos) <= threshold ||
          Math.abs(xEnd - pos) <= threshold) &&
        !guides.some((guide) => guide.axis === "x" && Math.abs(guide.cellPosition - pos) <= 0.01)
      ) {
        guides.push({ axis: "x", label: "Align", cellPosition: pos });
      }
    }

    const siblingYPositions = [other.y, other.y + other.height / 2, other.y + other.height];
    for (const pos of siblingYPositions) {
      if (
        (Math.abs(placement.y - pos) <= threshold ||
          Math.abs(yMid - pos) <= threshold ||
          Math.abs(yEnd - pos) <= threshold) &&
        !guides.some((guide) => guide.axis === "y" && Math.abs(guide.cellPosition - pos) <= 0.01)
      ) {
        guides.push({ axis: "y", label: "Align", cellPosition: pos });
      }
    }
  }

  return guides;
}

function distance(first: WidgetPlacement, second: WidgetPlacement) {
  return Math.abs(first.x - second.x) + Math.abs(first.y - second.y);
}

function centerOffset(available: number, size: number) {
  return Math.max(0, (available - size) / 2);
}

function isKnownDefaultWidgetPlacement(widgetId: WidgetId, placement: WidgetPlacement) {
  const fallbackDefaults = deriveDefaultWidgetPlacements(fallbackCanvasGrid);
  if (widgetId === "search") {
    const knownSearch: WidgetPlacement[] = [
      fallbackDefaults.search,
      { x: 8, y: 2, width: 11, height: 1, zIndex: 10 },
      { x: 8, y: 2, width: 11, height: 2, zIndex: 10 },
      { x: 7, y: 3, width: 20, height: 1, zIndex: 10 },
      { x: 10, y: 3, width: 14, height: 1, zIndex: 10 }
    ];
    return knownSearch.some((known) => placementsMatch(placement, known));
  }

  if (widgetId === "shortcutGrid") {
    const knownShortcutGrid: WidgetPlacement[] = [
      fallbackDefaults.shortcutGrid,
      { x: 7, y: 5, width: 13, height: 7, zIndex: 5 },
      { x: 4, y: 6, width: 26, height: 10, zIndex: 5 },
      { x: 12.5, y: 5.5, width: 9, height: 8, zIndex: 5 }
    ];
    return knownShortcutGrid.some((known) => placementsMatch(placement, known));
  }

  return false;
}

function placementsMatch(first: WidgetPlacement, second: WidgetPlacement) {
  return (
    first.x === second.x &&
    first.y === second.y &&
    first.width === second.width &&
    first.height === second.height &&
    first.zIndex === second.zIndex
  );
}
