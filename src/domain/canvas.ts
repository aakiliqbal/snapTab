import type { SearchProviderId, SearchVerticalId } from "./tabState";

export type WidgetId = "search" | "shortcutGrid" | "weather" | "dateTime" | "rss";

export type WidgetInstanceId = string;

export const MIN_WIDGET_SPAN = 0.25;
export type GridSnapStep = 1 | 0.5 | 0.25;

export type WidgetPlacement = {
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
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

export type SearchWidgetSettings = {
  searchProvider: SearchProviderId;
  searchVertical: SearchVerticalId;
  showProviderTabs: boolean;
  showSearchMark: boolean;
  opacity: number;
  radius: number;
  visual: WidgetVisualSettings;
};

export type ShortcutPageAnimation = "slide" | "cube" | "stack" | "wheel" | "accordion" | "fade" | "none";

export type ShortcutGridWidgetSettings = {
  iconSize: number;
  columnSpacing: number;
  lineSpacing: number;
  openInNewTab: boolean;
  showLabels: boolean;
  showPageDots: boolean;
  pageAnimation: ShortcutPageAnimation;
  visual: WidgetVisualSettings;
};

export type WeatherUnits = "celsius" | "fahrenheit";

export type WeatherDisplayMode = "compact" | "standard" | "expanded";

export type WeatherWidgetSettings = {
  locationName: string;
  latitude: number;
  longitude: number;
  units: WeatherUnits;
  displayMode: WeatherDisplayMode;
  showFeelsLike: boolean;
  showHumidity: boolean;
  showWind: boolean;
  showPrecipitation: boolean;
  refreshMinutes: number;
  visual: WidgetVisualSettings;
};

export type DateTimeClockMode = "digital" | "percentageComplete" | "verticalClock";

export type DateTimeFormat = "twentyFourHour" | "twelveHour";

export type DateTimeDateMode = "hidden" | "long" | "short";

export type DateTimeDateOrder = "DMY" | "MDY" | "YMD";

export type DateTimeShortSeparator = "dash" | "dots" | "gaps" | "slashes";

export type DateTimeWidgetSettings = {
  clockMode: DateTimeClockMode;
  timeFormat: DateTimeFormat;
  showSeconds: boolean;
  padHour: boolean;
  dateMode: DateTimeDateMode;
  dateOrder: DateTimeDateOrder;
  shortSeparator: DateTimeShortSeparator;
  showWeekday: boolean;
  showOrdinalDay: boolean;
  showWeekNumber: boolean;
  padDate: boolean;
  timezone: "auto" | string;
  hourColor: string;
  minuteColor: string;
  secondColor: string;
  visual: WidgetVisualSettings;
};

export type RssFeed = {
  id: string;
  title: string;
  url: string;
};

export type RssFeedMode = "all" | "selected";

export type RssDisplayMode = "compact" | "standard" | "expanded";

export type RssWidgetSettings = {
  feeds: RssFeed[];
  feedMode: RssFeedMode;
  selectedFeedId: string | null;
  displayMode: RssDisplayMode;
  maxItems: number;
  maxItemsPerFeed: number;
  refreshMinutes: number;
  showSource: boolean;
  showSnippet: boolean;
  visual: WidgetVisualSettings;
};

export type WidgetState<TSettings, TType extends WidgetId = WidgetId> = {
  type: TType;
  enabled: boolean;
  placement: WidgetPlacement;
  settings: TSettings;
};

export type WidgetInstanceByType = {
  search: WidgetState<SearchWidgetSettings, "search">;
  shortcutGrid: WidgetState<ShortcutGridWidgetSettings, "shortcutGrid">;
  weather: WidgetState<WeatherWidgetSettings, "weather">;
  dateTime: WidgetState<DateTimeWidgetSettings, "dateTime">;
  rss: WidgetState<RssWidgetSettings, "rss">;
};

export type WidgetInstance = WidgetInstanceByType[WidgetId];

export type CanvasWidgets = { [K in WidgetId]: WidgetInstanceByType[K] };

export type CanvasState = {
  targetCellSize: number;
  widgets: CanvasWidgets;
};

export type CanvasGrid = {
  columns: number;
  rows: number;
};

const fallbackCanvasGrid: CanvasGrid = { columns: 34, rows: 19 };
const searchTopMargin = 2;
const widgetGap = 2;
const canvasBottomMargin = 1;
const defaultSearchSize = { width: 11, height: 1 };
const defaultShortcutGridSize = { width: 13, height: 7 };
const defaultWeatherSize = { width: 7, height: 4 };
const defaultDateTimeSize = { width: 7, height: 3 };
const defaultRssSize = { width: 8, height: 5 };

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
  widgets: {
    search: {
      type: "search",
      enabled: true,
      placement: deriveDefaultWidgetPlacements(fallbackCanvasGrid).search,
      settings: {
        searchProvider: "google",
        searchVertical: "web",
        showProviderTabs: true,
        showSearchMark: true,
        opacity: 96,
        radius: 100,
        visual: defaultWidgetVisualSettings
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
        visual: defaultWidgetVisualSettings
      }
    },
    weather: {
      type: "weather",
      enabled: true,
      placement: deriveDefaultWidgetPlacements(fallbackCanvasGrid).weather,
      settings: {
        locationName: "London",
        latitude: 51.5072,
        longitude: -0.1276,
        units: "celsius",
        displayMode: "expanded",
        showFeelsLike: true,
        showHumidity: true,
        showWind: true,
        showPrecipitation: true,
        refreshMinutes: 10,
        visual: {
          ...defaultWidgetVisualSettings,
          showBackground: true,
          backgroundOpacity: 26,
          radius: 22,
          padding: 12
        }
      }
    },
    dateTime: {
      type: "dateTime",
      enabled: true,
      placement: deriveDefaultWidgetPlacements(fallbackCanvasGrid).dateTime,
      settings: {
        clockMode: "verticalClock",
        timeFormat: "twentyFourHour",
        showSeconds: true,
        padHour: true,
        dateMode: "long",
        dateOrder: "DMY",
        shortSeparator: "dots",
        showWeekday: true,
        showOrdinalDay: true,
        showWeekNumber: false,
        padDate: true,
        timezone: "auto",
        hourColor: "#f8fafc",
        minuteColor: "#7dd3fc",
        secondColor: "#fde68a",
        visual: {
          ...defaultWidgetVisualSettings,
          showBackground: true,
          backgroundOpacity: 26,
          radius: 24,
          padding: 14
        }
      }
    },
    rss: {
      type: "rss",
      enabled: true,
      placement: deriveDefaultWidgetPlacements(fallbackCanvasGrid).rss,
      settings: {
        feeds: [],
        feedMode: "all",
        selectedFeedId: null,
        displayMode: "standard",
        maxItems: 8,
        maxItemsPerFeed: 3,
        refreshMinutes: 30,
        showSource: true,
        showSnippet: true,
        visual: {
          ...defaultWidgetVisualSettings,
          showBackground: true,
          backgroundOpacity: 26,
          radius: 24,
          padding: 12
        }
      }
    }
  }
};

export function deriveCanvasGrid(width: number, height: number, targetCellSize = defaultCanvasState.targetCellSize): CanvasGrid {
  const columns = Math.max(1, Math.floor(width / targetCellSize));
  const rows = Math.max(1, Math.floor(height / targetCellSize));
  return { columns, rows };
}

export function deriveDefaultWidgetPlacements(grid: CanvasGrid): Record<WidgetId, WidgetPlacement> {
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
  const weatherWidth = Math.min(defaultWeatherSize.width, grid.columns);
  const weatherHeight = Math.min(defaultWeatherSize.height, grid.rows);
  const dateTimeWidth = Math.min(defaultDateTimeSize.width, grid.columns);
  const dateTimeHeight = Math.min(defaultDateTimeSize.height, grid.rows);
  const rssWidth = Math.min(defaultRssSize.width, grid.columns);
  const rssHeight = Math.min(defaultRssSize.height, grid.rows);
  const rssX = Math.max(0, grid.columns - rssWidth);

  // On narrow grids the centered search widget overlaps the right-aligned RSS
  // widget. Shift RSS below search to prevent search's backdrop-filter from
  // showing RSS's scrolling content behind it.
  const rssY =
    searchPlacement.x < rssX + rssWidth && searchPlacement.x + searchPlacement.width > rssX
      ? Math.min(searchPlacement.y + searchPlacement.height + widgetGap, Math.max(0, grid.rows - rssHeight))
      : 0;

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
    ),
    weather: clampPlacementToCanvas(
      {
        x: 0,
        y: Math.max(0, grid.rows - weatherHeight),
        width: weatherWidth,
        height: weatherHeight,
        zIndex: 8
      },
      grid
    ),
    dateTime: clampPlacementToCanvas(
      {
        x: 0,
        y: 0,
        width: dateTimeWidth,
        height: dateTimeHeight,
        zIndex: 8
      },
      grid
    ),
    rss: clampPlacementToCanvas(
      {
        x: rssX,
        y: rssY,
        width: rssWidth,
        height: rssHeight,
        zIndex: 8
      },
      grid
    )
  };
}

export function resolveResponsiveDefaultWidgetPlacement(
  widgetId: WidgetId,
  placement: WidgetPlacement,
  grid: CanvasGrid
): WidgetPlacement {
  if (!isKnownDefaultWidgetPlacement(widgetId, placement)) {
    return placement;
  }

  return deriveDefaultWidgetPlacements(grid)[widgetId];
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

export function doesPlacementOverlap(
  placement: WidgetPlacement,
  widgets: CanvasWidgets,
  ignoreWidgetId: WidgetId | null = null
): boolean {
  return (Object.entries(widgets) as Array<[WidgetId, CanvasWidgets[WidgetId]]>).some(([id, widget]) => {
    if (id === ignoreWidgetId || !widget.enabled) {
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

export function snapPlacementToGrid(
  placement: WidgetPlacement,
  grid: CanvasGrid,
  step = 1,
  widgetId?: WidgetId
): WidgetPlacement {
  const minSpan = Math.min(1, Math.max(MIN_WIDGET_SPAN, step));
  const width = Math.max(minSpan, Math.min(grid.columns, snapValueToStep(placement.width, step)));
  const rawHeight = widgetId === "search" ? 1 : snapValueToStep(placement.height, step);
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
  widgetId: WidgetId
): WidgetPlacement {
  const deltaX = direction === "left" ? -step : direction === "right" ? step : 0;
  const deltaY = direction === "up" ? -step : direction === "down" ? step : 0;
  const candidate = clampPlacementToCanvas(
    {
      ...placement,
      x: snapValueToStep(placement.x + deltaX, step),
      y: snapValueToStep(placement.y + deltaY, step),
      height: widgetId === "search" ? 1 : placement.height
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
  resizeAxis: "both" | "horizontal" = "both"
): WidgetPlacement {
  if (resizeAxis === "horizontal" && (edge === "top" || edge === "bottom")) {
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

  const candidate = clampPlacementToCanvas(
    {
      ...placement,
      x: left,
      y: top,
      width: Math.max(minSpan, snapValueToStep(right - left, step)),
      height: widgetId === "search" ? 1 : Math.max(minSpan, snapValueToStep(bottom - top, step))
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

  for (const [otherId, otherWidget] of Object.entries(widgets) as Array<[WidgetId, CanvasWidgets[WidgetId]]>) {
    if (otherId === widgetId || !otherWidget.enabled) {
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
  const knownDefaults: Record<WidgetId, WidgetPlacement[]> = {
    search: [
      fallbackDefaults.search,
      { x: 8, y: 2, width: 11, height: 1, zIndex: 10 },
      { x: 8, y: 2, width: 11, height: 2, zIndex: 10 },
      { x: 7, y: 3, width: 20, height: 1, zIndex: 10 },
      { x: 10, y: 3, width: 14, height: 1, zIndex: 10 }
    ],
    shortcutGrid: [
      fallbackDefaults.shortcutGrid,
      { x: 7, y: 5, width: 13, height: 7, zIndex: 5 },
      { x: 4, y: 6, width: 26, height: 10, zIndex: 5 },
      { x: 12.5, y: 5.5, width: 9, height: 8, zIndex: 5 }
    ],
    weather: [
      fallbackDefaults.weather,
      { x: 29, y: 0, width: 5, height: 2, zIndex: 8 },
      { x: 0, y: 16, width: 5, height: 3, zIndex: 8 }
    ],
    dateTime: [
      fallbackDefaults.dateTime,
      { x: 0, y: 0, width: 7, height: 3, zIndex: 8 }
    ],
    rss: [
      fallbackDefaults.rss,
      { x: 26, y: 0, width: 8, height: 5, zIndex: 8 }
    ]
  };

  return knownDefaults[widgetId].some((knownPlacement) => placementsMatch(placement, knownPlacement));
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
