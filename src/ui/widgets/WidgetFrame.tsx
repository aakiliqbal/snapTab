import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Move, SlidersHorizontal } from "lucide-react";
import {
  MIN_WIDGET_SPAN,
  snapValueToStep,
  type CanvasGrid,
  type GridSnapStep,
  type WidgetId,
  type WidgetPlacement
} from "../../domain/canvas";

type CanvasMetrics = CanvasGrid & {
  cellWidth: number;
  cellHeight: number;
};

type WidgetFrameProps = {
  children: ReactNode;
  editMode: boolean;
  enabled: boolean;
  isSelected?: boolean;
  label: string;
  metrics: CanvasMetrics;
  onFinePosition?: (widgetId: WidgetId) => void;
  onInteractionChange?: (
    interaction: {
      widgetId: WidgetId;
      placement: WidgetPlacement;
      step: GridSnapStep;
      kind?: "move" | "resize";
      clientX?: number;
    } | null
  ) => void;
  onInteractionEnd?: (widgetId: WidgetId) => void;
  onMove: (placement: WidgetPlacement) => void;
  onResize: (placement: WidgetPlacement) => void;
  onSelect?: (widgetId: WidgetId) => void;
  placement: WidgetPlacement;
  resizeAxis?: "both" | "horizontal";
  fixedHeight?: number;
  onConfigureWidget?: (widgetId: WidgetId, position: { x: number; y: number }) => void;
  onWidgetContextMenu?: (widgetId: WidgetId, event: React.MouseEvent<HTMLElement>) => void;
  snapStep?: GridSnapStep;
  widgetId: WidgetId;
};

type ResizeDirection = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";
export function WidgetFrame({
  children,
  editMode,
  enabled,
  isSelected = false,
  label,
  metrics,
  onConfigureWidget,
  onFinePosition,
  onInteractionChange,
  onInteractionEnd,
  onMove,
  onResize,
  onSelect,
  onWidgetContextMenu,
  placement,
  resizeAxis = "both",
  fixedHeight,
  snapStep = 1,
  widgetId
}: WidgetFrameProps) {
  const [displayPlacement, setDisplayPlacement] = useState(placement);
  const [isInteracting, setIsInteracting] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const activePointerCleanupRef = useRef<(() => void) | null>(null);
  const placementRef = useRef(placement);
  placementRef.current = placement;
  const contentHeight = useMeasuredContentHeight(contentRef, editMode, metrics.cellHeight, metrics.cellWidth);
  const { flushPersist, schedulePersist } = useDebouncedPlacementPersistence();

  useEffect(() => {
    if (!isInteracting) {
      setDisplayPlacement(placement);
    }
  }, [isInteracting, placement]);

  useEffect(() => {
    return () => {
      activePointerCleanupRef.current?.();
    };
  }, []);

  if (!enabled && !editMode) {
    return null;
  }

  const style = {
    left: `${displayPlacement.x * metrics.cellWidth}px`,
    top: `${displayPlacement.y * metrics.cellHeight}px`,
    width: `${displayPlacement.width * metrics.cellWidth}px`,
    height: `${Math.max(displayPlacement.height * metrics.cellHeight, contentHeight ?? 0)}px`,
    zIndex: displayPlacement.zIndex
  } as CSSProperties;

  function startMove(event: React.PointerEvent<HTMLElement>) {
    if (!editMode || event.button !== 0) {
      return;
    }

    const startX = event.clientX;
    const startY = event.clientY;
    const startPlacement = placement;
    onSelect?.(widgetId);
    setIsInteracting(true);
    onInteractionChange?.({
      widgetId,
      placement: startPlacement,
      step: event.altKey ? 0.25 : snapStep,
      kind: "move",
      clientX: event.clientX
    });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    activePointerCleanupRef.current?.();

    function handlePointerMove(moveEvent: PointerEvent) {
      const effectiveStep: GridSnapStep = moveEvent.altKey ? 0.25 : snapStep;
      const latestPageId = placementRef.current.pageId ?? startPlacement.pageId;
      const nextPlacement = clampDisplayPlacement(
        {
          ...startPlacement,
          ...(latestPageId ? { pageId: latestPageId } : {}),
          x: snapValueToStep(startPlacement.x + (moveEvent.clientX - startX) / metrics.cellWidth, effectiveStep),
          y: snapValueToStep(startPlacement.y + (moveEvent.clientY - startY) / metrics.cellHeight, effectiveStep),
          height: fixedHeight ?? startPlacement.height
        },
        metrics,
        effectiveStep
      );
      setDisplayPlacement(nextPlacement);
      onInteractionChange?.({
        widgetId,
        placement: nextPlacement,
        step: effectiveStep,
        kind: "move",
        clientX: moveEvent.clientX
      });
      schedulePersist(nextPlacement, onMove);
    }

    function cleanupPointerListeners() {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      activePointerCleanupRef.current = null;
    }

    function handlePointerUp() {
      cleanupPointerListeners();
      setIsInteracting(false);
      onInteractionChange?.(null);
      flushPersist(onMove);
      onInteractionEnd?.(widgetId);
    }

    activePointerCleanupRef.current = cleanupPointerListeners;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp, { once: true });
  }

  function startResize(event: React.PointerEvent<HTMLButtonElement>) {
    if (!editMode || event.button !== 0) {
      return;
    }

    event.stopPropagation();
    const direction = event.currentTarget.dataset.resizeDirection as ResizeDirection;
    const startX = event.clientX;
    const startY = event.clientY;
    const startPlacement = placement;
    onSelect?.(widgetId);
    setIsInteracting(true);
    onInteractionChange?.({ widgetId, placement: startPlacement, step: event.altKey ? 0.25 : snapStep });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    activePointerCleanupRef.current?.();

    function handlePointerMove(moveEvent: PointerEvent) {
      const effectiveStep: GridSnapStep = moveEvent.altKey ? 0.25 : snapStep;
      const nextPlacement = resizePlacement(startPlacement, direction, resizeAxis, {
        dx: (moveEvent.clientX - startX) / metrics.cellWidth,
        dy: (moveEvent.clientY - startY) / metrics.cellHeight,
        metrics,
        step: effectiveStep,
        fixedHeight
      });
      setDisplayPlacement(nextPlacement);
      onInteractionChange?.({ widgetId, placement: nextPlacement, step: effectiveStep });
      schedulePersist(nextPlacement, onResize);
    }

    function cleanupPointerListeners() {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      activePointerCleanupRef.current = null;
    }

    function handlePointerUp() {
      cleanupPointerListeners();
      setIsInteracting(false);
      onInteractionChange?.(null);
      flushPersist(onResize);
    }

    activePointerCleanupRef.current = cleanupPointerListeners;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp, { once: true });
  }

  return (
    <>
      <article
        className={`widget-frame${editMode ? " editing" : ""}${isSelected && editMode ? " selected" : ""}${isInteracting ? " interacting" : ""}${enabled ? "" : " disabled"}`}
        data-widget-id={widgetId}
        onClick={(event) => {
          if (editMode) {
            event.stopPropagation();
          }
        }}
        onContextMenu={(event) => onWidgetContextMenu?.(widgetId, event)}
        onPointerDown={startMove}
        style={style}
      >
        {editMode ? (
          <div className="widget-frame-bar">
            <span className="widget-frame-label">{label}</span>
            <div className="widget-frame-bar-actions">
              <button
                aria-label={`Fine position ${label}`}
                aria-pressed={isSelected}
                className={`widget-frame-configure${isSelected ? " active" : ""}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onFinePosition?.(widgetId);
                }}
                onPointerDown={(event) => event.stopPropagation()}
                type="button"
              >
                <Move size={12} strokeWidth={2.4} aria-hidden="true" />
                <span>Fine tune</span>
              </button>
              <button
                aria-label={`Configure ${label}`}
                className="widget-frame-configure"
                onClick={(event) => {
                  event.stopPropagation();
                  const rect = event.currentTarget.getBoundingClientRect();
                  onConfigureWidget?.(widgetId, { x: rect.left, y: rect.bottom + 8 });
                }}
                onPointerDown={(event) => event.stopPropagation()}
                type="button"
              >
                <SlidersHorizontal size={12} strokeWidth={2.4} aria-hidden="true" />
                <span>Options</span>
              </button>
            </div>
          </div>
        ) : null}
        <div className="widget-frame-content" ref={contentRef}>{children}</div>
        {editMode
          ? getResizeDirections(resizeAxis).map((direction) => (
              <button
                aria-label={`Resize ${label} ${direction}`}
                className={`widget-resize-handle resize-${direction}`}
                data-resize-direction={direction}
                key={direction}
                onPointerDown={startResize}
                type="button"
              />
            ))
          : null}
      </article>
    </>
  );
}

function useMeasuredContentHeight(
  ref: RefObject<HTMLElement | null>,
  editMode: boolean,
  cellHeight: number,
  cellWidth: number
) {
  const [contentHeight, setContentHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const contentElement = ref.current;
    if (!contentElement) {
      setContentHeight(null);
      return;
    }
    const measuredContent = contentElement;

    function measure() {
      setContentHeight(Math.ceil(measuredContent.scrollHeight));
    }

    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(measuredContent);
    return () => resizeObserver.disconnect();
  }, [cellHeight, cellWidth, editMode, ref]);

  return contentHeight;
}

function useDebouncedPlacementPersistence() {
  const pendingPlacementRef = useRef<WidgetPlacement | null>(null);
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushPersist = useCallback((persist: (placement: WidgetPlacement) => void) => {
    // Pointer-up must persist the final placement even if the debounce timer has not fired yet.
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }

    if (pendingPlacementRef.current) {
      persist(pendingPlacementRef.current);
      pendingPlacementRef.current = null;
    }
  }, []);

  const schedulePersist = useCallback((nextPlacement: WidgetPlacement, persist: (placement: WidgetPlacement) => void) => {
    // Keep pointer movement visually immediate, but avoid writing every pointermove to persisted state.
    pendingPlacementRef.current = nextPlacement;
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
    }

    persistTimerRef.current = setTimeout(() => {
      if (pendingPlacementRef.current) {
        persist(pendingPlacementRef.current);
        pendingPlacementRef.current = null;
      }
      persistTimerRef.current = null;
    }, 180);
  }, []);

  useEffect(() => {
    return () => {
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
      }
    };
  }, []);

  return { flushPersist, schedulePersist };
}

function getResizeDirections(resizeAxis: WidgetFrameProps["resizeAxis"]): ResizeDirection[] {
  if (resizeAxis === "horizontal") {
    return ["e", "w", "ne", "se", "sw", "nw"];
  }

  return ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
}

function resizePlacement(
  placement: WidgetPlacement,
  direction: ResizeDirection,
  resizeAxis: WidgetFrameProps["resizeAxis"],
  options: { dx: number; dy: number; metrics: CanvasMetrics; step: number; fixedHeight?: number }
): WidgetPlacement {
  const minSpan = Math.min(1, Math.max(MIN_WIDGET_SPAN, options.step));
  const changesWidthFromWest = direction.includes("w");
  const changesWidthFromEast = direction.includes("e");
  const changesHeightFromNorth = resizeAxis === "both" && direction.includes("n");
  const changesHeightFromSouth = resizeAxis === "both" && direction.includes("s");
  let left = placement.x;
  let right = placement.x + placement.width;
  let top = placement.y;
  let bottom = placement.y + placement.height;

  if (changesWidthFromWest) {
    left = Math.min(Math.max(0, snapValueToStep(left + options.dx, options.step)), right - minSpan);
  }
  if (changesWidthFromEast) {
    right = Math.max(Math.min(options.metrics.columns, snapValueToStep(right + options.dx, options.step)), left + minSpan);
  }
  if (changesHeightFromNorth) {
    top = Math.min(Math.max(0, snapValueToStep(top + options.dy, options.step)), bottom - minSpan);
  }
  if (changesHeightFromSouth) {
    bottom = Math.max(Math.min(options.metrics.rows, snapValueToStep(bottom + options.dy, options.step)), top + minSpan);
  }

  return clampDisplayPlacement(
    {
      ...placement,
      x: left,
      y: top,
      width: Math.max(minSpan, snapValueToStep(right - left, options.step)),
      height: options.fixedHeight ?? Math.max(minSpan, snapValueToStep(bottom - top, options.step))
    },
    options.metrics,
    options.step
  );
}

function clampDisplayPlacement(placement: WidgetPlacement, metrics: CanvasMetrics, step = 1): WidgetPlacement {
  const minSpan = Math.min(1, Math.max(MIN_WIDGET_SPAN, step));
  const width = Math.min(Math.max(minSpan, placement.width), metrics.columns);
  const height = Math.min(Math.max(minSpan, placement.height), metrics.rows);

  return {
    ...placement,
    x: Math.min(Math.max(0, placement.x), Math.max(0, metrics.columns - width)),
    y: Math.min(Math.max(0, placement.y), Math.max(0, metrics.rows - height)),
    width,
    height
  };
}
