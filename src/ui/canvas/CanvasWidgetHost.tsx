import { MouseEvent, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Grid3X3, Home, Plus } from "lucide-react";
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue
} from "motion/react";
import {
  centerWidgetPlacement,
  createUniqueCanvasPageId,
  deriveDefaultWidgetPlacementForConstraints,
  deriveDefaultWidgetPlacements,
  doesPlacementOverlap,
  filterWidgetsOnPage,
  findNearestFreePlacement,
  getCanvasAlignmentGuides,
  nudgeWidgetPlacement,
  resizeWidgetPlacementEdge,
  resolveResponsiveDefaultWidgetPlacement,
  resolveWidgetPageId,
  type CanvasWidgets,
  type GridSnapStep,
  type ShortcutPageAnimation,
  type WidgetId,
  type WidgetNudgeDirection,
  type WidgetPlacement
} from "../../domain/canvas";
import type { TabState } from "../../domain/tabState";
import type { DragSource } from "../drag/dragModel";
import { WidgetContextMenu, type ContextMenuState } from "../widgets/WidgetContextMenu";
import { WidgetFrame } from "../widgets/WidgetFrame";
import {
  renderWidget,
  resolveInstalledWidgetDefinitions,
  type CanvasWidgetController,
  type RegisteredWidgetDefinition
} from "../widgets/widgetRegistry";
import {
  PAGE_TURN_SPRING,
  computeScrubClipPath,
  computeScrubOpacity,
  computeScrubOrigin,
  computeScrubTransform,
  computeScrubZIndex,
  createWheelPageSwipeController,
  isPerspectiveAnimation
} from "../widgets/shortcut-grid/pageAnimations";
import { useOsReducedMotion } from "../widgets/shortcut-grid/useOsReducedMotion";
import { CanvasSurface, type CanvasDropPreview } from "./CanvasSurface";
import { FinePositionPanel } from "./FinePositionPanel";

const GRID_STEP_OPTIONS: readonly GridSnapStep[] = [1, 0.5, 0.25];
const CANVAS_PAGE_SPRING = PAGE_TURN_SPRING;
const EDGE_ZONE_PX = 60;
const EDGE_DWELL_MS = 220;

function wrapPageIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

function shortestPageDelta(from: number, to: number, count: number): number {
  if (count <= 1) return 0;
  let delta = (to - from) % count;
  if (delta > count / 2) delta -= count;
  if (delta < -count / 2) delta += count;
  return delta;
}

type CanvasMetrics = ReturnType<typeof import("./useCanvasMetrics").useCanvasMetrics>;

export type { CanvasWidgetController };

type CanvasWidgetHostProps = {
  canvasMenuTrigger?: { nonce: number; x: number; y: number } | null;
  canvasMetrics: CanvasMetrics;
  controller: CanvasWidgetController;
  isCanvasEditMode: boolean;
  outgoingDragSource: DragSource | null;
  query: string;
  setOutgoingDragSource: (source: DragSource | null) => void;
  setQuery: (query: string) => void;
  tabState: TabState;
};

export function CanvasWidgetHost({
  canvasMenuTrigger,
  canvasMetrics,
  controller,
  isCanvasEditMode,
  outgoingDragSource,
  query,
  setOutgoingDragSource,
  setQuery,
  tabState
}: CanvasWidgetHostProps) {
  const reducedMotion = useOsReducedMotion();
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [selectedWidgetId, setSelectedWidgetId] = useState<WidgetId | null>(null);
  const [finePositionWidgetId, setFinePositionWidgetId] = useState<WidgetId | null>(null);
  const [gridStep, setGridStep] = useState<GridSnapStep>(0.5);
  const [activeInteraction, setActiveInteraction] = useState<{
    widgetId: WidgetId;
    placement: WidgetPlacement;
    step: GridSnapStep;
    kind?: "move" | "resize";
    clientX?: number;
  } | null>(null);
  const [activeEdge, setActiveEdge] = useState<"prev" | "next" | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const edgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTriggeredEdgeRef = useRef<"prev" | "next" | null>(null);
  const activeInteractionRef = useRef(activeInteraction);
  activeInteractionRef.current = activeInteraction;
  const activePageIndexRef = useRef(0);
  const pagesRef = useRef(tabState.canvas.pages);
  pagesRef.current = tabState.canvas.pages;
  const pendingDirectionRef = useRef<1 | -1 | null>(null);
  const stageWidthRef = useRef(1200);
  const pointerScrubRef = useRef<{
    pointerId: number;
    startX: number;
    startProgress: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
  } | null>(null);

  const pages = tabState.canvas.pages;
  const pageCount = pages.length;
  const pageAnimation: ShortcutPageAnimation = reducedMotion ? "none" : tabState.canvas.pageAnimation;
  const activePageIndex = Math.max(
    0,
    pages.findIndex((page) => page.id === controller.activeCanvasPageId)
  );
  activePageIndexRef.current = activePageIndex;
  const scrollProgress = useMotionValue(activePageIndex);

  const definitions = useMemo(
    () => resolveInstalledWidgetDefinitions(tabState.installedWidgets),
    [tabState.installedWidgets]
  );

  const definitionByType = useMemo<Record<string, RegisteredWidgetDefinition>>(
    () => Object.fromEntries(definitions.map((definition) => [definition.type, definition])),
    [definitions]
  );

  const resolvedWidgets = useMemo<CanvasWidgets>(() => {
    const next: Record<string, CanvasWidgets[string]> = {};
    for (const definition of definitions) {
      const widget = tabState.canvas.widgets[definition.type];
      if (!widget) {
        continue;
      }
      const pageId = resolveWidgetPageId(widget.placement, pages, tabState.canvas.homePageId);
      next[definition.type] = {
        ...widget,
        placement: {
          ...resolveResponsiveDefaultWidgetPlacement(definition.type, widget.placement, canvasMetrics),
          pageId
        }
      };
    }

    return next as CanvasWidgets;
  }, [canvasMetrics, definitions, pages, tabState.canvas.homePageId, tabState.canvas.widgets]);

  const activePageId = pages[activePageIndex]?.id ?? tabState.canvas.homePageId;

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const width = Math.round(el.getBoundingClientRect().width);
      if (width > 80) {
        stageWidthRef.current = width;
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeAnimRef = useRef<ReturnType<typeof animate> | null>(null);
  const gestureCommittedPageRef = useRef<number | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCanvasPreviewNonceRef = useRef(controller.canvasAnimPreviewNonce ?? 0);
  const latestWheelStateRef = useRef({ activePageIndex, controller, pageAnimation, pageCount, pages });
  latestWheelStateRef.current = { activePageIndex, controller, pageAnimation, pageCount, pages };

  const stopActiveAnim = () => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (activeAnimRef.current) {
      activeAnimRef.current.stop();
      activeAnimRef.current = null;
    }
  };

  // Animate scrollProgress smoothly when active page index changes (honoring infinite wrap direction).
  useEffect(() => {
    if (previewTimerRef.current) {
      return;
    }

    const forcedDir = pendingDirectionRef.current;
    pendingDirectionRef.current = null;

    if (pageAnimation === "none" || pageCount <= 1) {
      stopActiveAnim();
      gestureCommittedPageRef.current = null;
      scrollProgress.jump(activePageIndex);
      return;
    }

    if (gestureCommittedPageRef.current === activePageIndex) {
      gestureCommittedPageRef.current = null;
      return;
    }
    gestureCommittedPageRef.current = null;

    const current = scrollProgress.get();
    const nearest = wrapPageIndex(Math.round(current), pageCount);
    if (nearest === activePageIndex && Math.abs(current - Math.round(current)) < 0.005) {
      return;
    }

    let delta = shortestPageDelta(current, activePageIndex, pageCount);
    // Guard forced wrap direction against small spring overshoots (which otherwise spin a full extra lap).
    if (forcedDir !== null && Math.abs(delta) > 0.25) {
      if (forcedDir > 0 && delta < 0) delta += pageCount;
      if (forcedDir < 0 && delta > 0) delta -= pageCount;
    }
    stopActiveAnim();
    const controls = animate(scrollProgress, current + delta, CANVAS_PAGE_SPRING);
    activeAnimRef.current = controls;
    return () => {
      if (activeAnimRef.current === controls) {
        activeAnimRef.current = null;
      }
      controls.stop();
    };
  }, [activePageIndex, pageAnimation, pageCount, scrollProgress]);

  // Play live transition preview directly on the real canvas pages when Preview is clicked or animation changes.
  useEffect(() => {
    const nonce = controller.canvasAnimPreviewNonce ?? 0;
    if (!nonce || nonce === lastCanvasPreviewNonceRef.current) {
      return;
    }
    lastCanvasPreviewNonceRef.current = nonce;

    const latest = latestWheelStateRef.current;
    if (latest.pageAnimation === "none" || isCanvasEditMode) {
      return;
    }

    stopActiveAnim();
    if (latest.pageCount > 1) {
      const base = Math.round(scrollProgress.get());
      activeAnimRef.current = animate(scrollProgress, base + 1, CANVAS_PAGE_SPRING);
      previewTimerRef.current = setTimeout(() => {
        previewTimerRef.current = null;
        activeAnimRef.current = animate(scrollProgress, base, CANVAS_PAGE_SPRING);
      }, 480);
    } else {
      scrollProgress.jump(0);
      activeAnimRef.current = animate(scrollProgress, 0.58, CANVAS_PAGE_SPRING);
      previewTimerRef.current = setTimeout(() => {
        previewTimerRef.current = null;
        activeAnimRef.current = animate(scrollProgress, 0, CANVAS_PAGE_SPRING);
      }, 360);
    }

    return () => {
      if (previewTimerRef.current) {
        clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
    };
  }, [controller.canvasAnimPreviewNonce, isCanvasEditMode, scrollProgress]);

  // Continuous wheel/trackpad scrolling over empty canvas space (1 swipe = max 1 page).
  // Reads dynamic values from ref so swipeController survives page turns intact.
  useEffect(() => {
    if (pageCount <= 1 || isCanvasEditMode || controller.hasOverlayOpen) {
      return;
    }

    const swipeController = createWheelPageSwipeController();
    let discreteCooldownTimer: ReturnType<typeof setTimeout> | null = null;

    function handleWheel(event: WheelEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          ".search-panel, .shortcut-grid-stage, .widget-context-menu, .settings-drawer, .store-drawer, .modal-backdrop, .folder-panel, input, textarea, select, iframe"
        )
      ) {
        return;
      }

      const dominantDelta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(dominantDelta) < 1) {
        return;
      }

      const latest = latestWheelStateRef.current;
      event.preventDefault();
      if (latest.pageAnimation === "none") {
        if (discreteCooldownTimer) return;
        const step = dominantDelta > 0 ? 1 : -1;
        const nextIdx = wrapPageIndex(latest.activePageIndex + step, latest.pageCount);
        latest.controller.setActiveCanvasPageId(latest.pages[nextIdx].id);
        discreteCooldownTimer = setTimeout(() => {
          discreteCooldownTimer = null;
        }, 280);
        return;
      }

      const sensitivity = Math.min(520, Math.max(260, stageWidthRef.current * 0.42));
      swipeController.handle(
        dominantDelta,
        sensitivity,
        () => scrollProgress.get(),
        (val) => {
          stopActiveAnim();
          scrollProgress.set(val);
        },
        (targetPage) => {
          stopActiveAnim();
          const controls = animate(scrollProgress, targetPage, CANVAS_PAGE_SPRING);
          activeAnimRef.current = controls;
          const wrapped = wrapPageIndex(targetPage, latest.pageCount);
          gestureCommittedPageRef.current = wrapped;
          latest.controller.setActiveCanvasPageId(latest.pages[wrapped].id);
        }
      );
    }

    window.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", handleWheel);
      swipeController.dispose();
      if (discreteCooldownTimer) {
        clearTimeout(discreteCooldownTimer);
      }
    };
  }, [controller.hasOverlayOpen, isCanvasEditMode, pageCount, scrollProgress]);

  // Cross-page edge-dwell dragging in Edit Mode.
  // Keep timer alive across micro pointermove updates inside the same edge zone!
  useEffect(() => {
    const clearEdge = () => {
      if (edgeTimerRef.current) {
        clearTimeout(edgeTimerRef.current);
        edgeTimerRef.current = null;
      }
      lastTriggeredEdgeRef.current = null;
      setActiveEdge(null);
    };

    if (
      !isCanvasEditMode ||
      !activeInteraction ||
      activeInteraction.kind !== "move" ||
      typeof activeInteraction.clientX !== "number"
    ) {
      clearEdge();
      return;
    }

    const x = activeInteraction.clientX;
    const width = window.innerWidth;
    const edge: "prev" | "next" | null =
      x <= EDGE_ZONE_PX && pageCount > 1
        ? "prev"
        : x >= width - EDGE_ZONE_PX
          ? "next"
          : null;

    if (!edge) {
      clearEdge();
      return;
    }

    setActiveEdge(edge);
    if (lastTriggeredEdgeRef.current === edge || edgeTimerRef.current) {
      return;
    }

    edgeTimerRef.current = setTimeout(() => {
      edgeTimerRef.current = null;
      lastTriggeredEdgeRef.current = edge;

      const latest = activeInteractionRef.current;
      const latestPages = pagesRef.current;
      const latestIdx = activePageIndexRef.current;
      if (!latest || latest.kind !== "move") {
        return;
      }

      let targetPageId: string;
      if (edge === "prev") {
        pendingDirectionRef.current = -1;
        targetPageId = latestPages[wrapPageIndex(latestIdx - 1, latestPages.length)].id;
      } else if (latestIdx < latestPages.length - 1) {
        pendingDirectionRef.current = 1;
        targetPageId = latestPages[latestIdx + 1].id;
      } else {
        pendingDirectionRef.current = 1;
        targetPageId = createUniqueCanvasPageId(latestPages);
      }

      // Update page without compacting mid-drag so the destination page stays alive.
      controller.moveWidgetToCanvasPage(latest.widgetId, targetPageId, canvasMetrics, false);
      setActiveInteraction((curr) =>
        curr && curr.widgetId === latest.widgetId
          ? { ...curr, placement: { ...curr.placement, pageId: targetPageId } }
          : curr
      );
    }, EDGE_DWELL_MS);
  }, [activeInteraction, canvasMetrics, controller, isCanvasEditMode, pageCount]);

  useEffect(() => {
    return () => {
      if (edgeTimerRef.current) {
        clearTimeout(edgeTimerRef.current);
        edgeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!selectedWidgetId) {
      return;
    }
    const widget = resolvedWidgets[selectedWidgetId];
    if (!widget) {
      setSelectedWidgetId(null);
      setFinePositionWidgetId(null);
      return;
    }
    const widgetPageId = resolveWidgetPageId(widget.placement, pages, tabState.canvas.homePageId);
    if (widgetPageId !== activePageId && activeInteraction?.widgetId !== selectedWidgetId) {
      setSelectedWidgetId(null);
      setFinePositionWidgetId(null);
    }
  }, [activeInteraction?.widgetId, activePageId, pages, resolvedWidgets, selectedWidgetId, tabState.canvas.homePageId]);

  useEffect(() => {
    if (!isCanvasEditMode) {
      setContextMenu(null);
      setSelectedWidgetId(null);
      setFinePositionWidgetId(null);
      setActiveInteraction(null);
      setActiveEdge(null);
    }
  }, [isCanvasEditMode]);

  useEffect(() => {
    if (selectedWidgetId && !definitionByType[selectedWidgetId]) {
      setSelectedWidgetId(null);
      setFinePositionWidgetId(null);
    }
  }, [definitionByType, selectedWidgetId]);

  useEffect(() => {
    if (!canvasMenuTrigger || !isCanvasEditMode) {
      return;
    }

    setContextMenu({ type: "canvas", x: canvasMenuTrigger.x, y: canvasMenuTrigger.y });
  }, [canvasMenuTrigger, isCanvasEditMode]);

  useEffect(() => {
    if (!contextMenu) {
      return;
    }

    function closeContextMenu(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setContextMenu(null);
      }
    }

    window.addEventListener("keydown", closeContextMenu);
    return () => window.removeEventListener("keydown", closeContextMenu);
  }, [contextMenu]);

  useEffect(() => {
    if (!isCanvasEditMode || !selectedWidgetId || contextMenu || controller.hasOverlayOpen) {
      return;
    }

    const activeWidgetId = selectedWidgetId;
    const activeDefinition = definitionByType[activeWidgetId];
    const activeWidget = resolvedWidgets[activeWidgetId];
    if (!activeDefinition || !activeWidget) {
      return;
    }
    const pageId = resolveWidgetPageId(activeWidget.placement, pages, tabState.canvas.homePageId);
    const siblings = filterWidgetsOnPage(resolvedWidgets, pageId, pages, tabState.canvas.homePageId);

    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "Escape") {
        setSelectedWidgetId(null);
        return;
      }

      const directionByKey: Record<string, WidgetNudgeDirection> = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down"
      };
      const direction = directionByKey[event.key];
      if (!direction) {
        return;
      }

      event.preventDefault();
      const step = event.shiftKey ? 0.25 : gridStep;
      const nextPlacement = nudgeWidgetPlacement(
        activeWidget.placement,
        direction,
        step,
        canvasMetrics,
        siblings,
        activeWidgetId,
        activeDefinition.constraints
      );
      controller.updateWidgetPlacement(activeWidgetId, { ...nextPlacement, pageId }, canvasMetrics);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    canvasMetrics,
    contextMenu,
    controller,
    definitionByType,
    gridStep,
    isCanvasEditMode,
    pages,
    resolvedWidgets,
    selectedWidgetId,
    tabState.canvas.homePageId
  ]);

  function handleStagePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (isCanvasEditMode || pageCount <= 1 || pageAnimation === "none" || event.button !== 0) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest(".widget-frame, button, a, input, select, textarea, iframe, .canvas-page-nav")) {
      return;
    }

    stopActiveAnim();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setIsScrubbing(true);
    pointerScrubRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startProgress: scrollProgress.get(),
      lastX: event.clientX,
      lastTime: performance.now(),
      velocityX: 0
    };
  }

  function handleStagePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const scrub = pointerScrubRef.current;
    if (!scrub || scrub.pointerId !== event.pointerId) return;

    const now = performance.now();
    const dt = Math.max(1, now - scrub.lastTime);
    scrub.velocityX = (event.clientX - scrub.lastX) / dt;
    scrub.lastX = event.clientX;
    scrub.lastTime = now;

    const dx = event.clientX - scrub.startX;
    const dragWidth = Math.max(280, stageWidthRef.current * 0.65);
    stopActiveAnim();
    scrollProgress.set(scrub.startProgress - dx / dragWidth);
  }

  function handleStagePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const scrub = pointerScrubRef.current;
    if (!scrub || scrub.pointerId !== event.pointerId) return;

    pointerScrubRef.current = null;
    setIsScrubbing(false);

    const velocityBoost = Math.max(-0.45, Math.min(0.45, -scrub.velocityX * 0.18));
    const snapped = Math.round(scrollProgress.get() + velocityBoost);
    stopActiveAnim();
    activeAnimRef.current = animate(scrollProgress, snapped, CANVAS_PAGE_SPRING);
    const wrapped = wrapPageIndex(snapped, pageCount);
    gestureCommittedPageRef.current = wrapped;
    controller.setActiveCanvasPageId(pages[wrapped].id);
  }

  function openCanvasContextMenu(event: MouseEvent<HTMLElement>) {
    if (!isCanvasEditMode || event.target !== event.currentTarget) {
      return;
    }

    event.preventDefault();
    setContextMenu({ type: "canvas", x: event.clientX, y: event.clientY });
  }

  function openWidgetContextMenu(widgetId: WidgetId, event: MouseEvent<HTMLElement>) {
    if (!isCanvasEditMode) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    setContextMenu({ type: "widget", widgetId, x: event.clientX, y: event.clientY });
  }

  function resetWidgetPlacement(widgetId: WidgetId) {
    const def = definitionByType[widgetId];
    const defaults = deriveDefaultWidgetPlacements(canvasMetrics);
    const preferred =
      widgetId === "search"
        ? defaults.search
        : widgetId === "shortcutGrid"
          ? defaults.shortcutGrid
          : def
            ? deriveDefaultWidgetPlacementForConstraints(canvasMetrics, def.constraints)
            : { x: 0, y: 0, width: 6, height: 4, zIndex: 8 };

    const siblings = filterWidgetsOnPage(resolvedWidgets, activePageId, pages, tabState.canvas.homePageId);
    const withPage = { ...preferred, pageId: activePageId };
    const resolved = !doesPlacementOverlap(withPage, siblings, widgetId)
      ? withPage
      : findNearestFreePlacement(withPage, canvasMetrics, siblings, widgetId);
    if (resolved) {
      controller.updateWidgetPlacement(widgetId, { ...resolved, pageId: activePageId }, canvasMetrics);
    }
  }

  const interactionPageId = activeInteraction
    ? resolveWidgetPageId(activeInteraction.placement, pages, tabState.canvas.homePageId)
    : activePageId;
  const interactionSiblings = activeInteraction
    ? filterWidgetsOnPage(resolvedWidgets, interactionPageId, pages, tabState.canvas.homePageId)
    : resolvedWidgets;

  const dropPreview: CanvasDropPreview | null = activeInteraction
    ? {
        widgetId: activeInteraction.widgetId,
        placement: activeInteraction.placement,
        step: activeInteraction.step,
        valid: !doesPlacementOverlap(activeInteraction.placement, interactionSiblings, activeInteraction.widgetId),
        guides: getCanvasAlignmentGuides(
          activeInteraction.placement,
          canvasMetrics,
          interactionSiblings,
          activeInteraction.widgetId
        )
      }
    : null;

  const selectedDefinition = selectedWidgetId ? definitionByType[selectedWidgetId] : null;
  const selectedWidget = selectedWidgetId ? resolvedWidgets[selectedWidgetId] : null;
  const selectedPageId = selectedWidget
    ? resolveWidgetPageId(selectedWidget.placement, pages, tabState.canvas.homePageId)
    : activePageId;
  const selectedSiblings = selectedWidget
    ? filterWidgetsOnPage(resolvedWidgets, selectedPageId, pages, tabState.canvas.homePageId)
    : resolvedWidgets;

  function openFinePosition(targetWidgetId: WidgetId, toggle = false) {
    setSelectedWidgetId(targetWidgetId);
    setFinePositionWidgetId((current) => {
      const next = toggle && current === targetWidgetId ? null : targetWidgetId;
      if (next) {
        setGridStep((currentStep) => (currentStep === 1 ? 0.25 : currentStep));
      }
      return next;
    });
  }

  return (
    <>
      <CanvasSurface
        dropPreview={dropPreview}
        editMode={isCanvasEditMode}
        gridStep={gridStep}
        metrics={canvasMetrics}
        onCanvasBackgroundClick={() => {
          setSelectedWidgetId(null);
          setFinePositionWidgetId(null);
        }}
        onCanvasContextMenu={openCanvasContextMenu}
      >
        <div
          className={`canvas-pages-stage${isPerspectiveAnimation(pageAnimation) ? " is-perspective" : ""}${isScrubbing ? " is-scrubbing" : ""}`}
          onClick={(event) => {
            if (isCanvasEditMode && event.target === event.currentTarget) {
              setSelectedWidgetId(null);
              setFinePositionWidgetId(null);
            }
          }}
          onContextMenu={openCanvasContextMenu}
          onPointerCancel={handleStagePointerUp}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          ref={stageRef}
        >
          {definitions.map((definition) => {
            const resolvedWidget = resolvedWidgets[definition.type];
            if (!resolvedWidget) {
              return null;
            }
            const widgetPageId = resolveWidgetPageId(
              resolvedWidget.placement,
              pages,
              tabState.canvas.homePageId
            );
            const widgetPageIndex = Math.max(
              0,
              pages.findIndex((page) => page.id === widgetPageId)
            );
            const isBeingDragged =
              activeInteraction?.widgetId === definition.type && activeInteraction.kind === "move";

            return (
              <CanvasWidgetPageSlot
                animation={pageAnimation}
                isDragging={isBeingDragged}
                isInteractive={isBeingDragged || widgetPageIndex === activePageIndex}
                key={definition.type}
                pageCount={pageCount}
                pageIndex={widgetPageIndex}
                progress={scrollProgress}
              >
                <WidgetFrame
                  editMode={isCanvasEditMode}
                  enabled={resolvedWidget.enabled}
                  fixedHeight={definition.fixedHeight}
                  isSelected={selectedWidgetId === definition.type}
                  label={definition.label}
                  metrics={canvasMetrics}
                  onConfigureWidget={(targetWidgetId, position) =>
                    setContextMenu({ type: "widget", widgetId: targetWidgetId, x: position.x, y: position.y })
                  }
                  onFinePosition={(targetWidgetId) => openFinePosition(targetWidgetId, true)}
                  onInteractionChange={setActiveInteraction}
                  onInteractionEnd={() => {
                    setActiveEdge(null);
                    controller.compactCanvasPages();
                  }}
                  onMove={(nextPlacement) => controller.updateWidgetPlacement(definition.type, nextPlacement, canvasMetrics)}
                  onResize={(nextPlacement) => controller.updateWidgetPlacement(definition.type, nextPlacement, canvasMetrics)}
                  onSelect={setSelectedWidgetId}
                  onWidgetContextMenu={openWidgetContextMenu}
                  placement={resolvedWidget.placement}
                  resizeAxis={definition.resizeAxis}
                  snapStep={gridStep}
                  widgetId={definition.type}
                >
                  {renderWidget(definition, resolvedWidget, {
                    canvasMetrics,
                    controller,
                    isCanvasEditMode,
                    onOpenSettings: (targetId) =>
                      setContextMenu({ type: "widget", widgetId: targetId, x: window.innerWidth / 2 - 140, y: 120 }),
                    outgoingDragSource,
                    query,
                    setOutgoingDragSource,
                    setQuery,
                    tabState
                  })}
                </WidgetFrame>
              </CanvasWidgetPageSlot>
            );
          })}
        </div>
      </CanvasSurface>

      {isCanvasEditMode && activeEdge ? (
        <div
          aria-hidden="true"
          className={`canvas-page-edge canvas-page-edge-${activeEdge}`}
        >
          <span>
            {activeEdge === "prev"
              ? "Previous page"
              : activePageIndex < pageCount - 1
                ? "Next page"
                : "New page +"}
          </span>
        </div>
      ) : null}

      {(isCanvasEditMode || (pageCount > 1 && tabState.canvas.showPageDots)) ? (
        <nav
          className={`canvas-page-nav${isCanvasEditMode ? " is-editing" : ""}`}
          aria-label="Canvas pages"
        >
          {pageCount > 1 ? (
            <button
              aria-label="Previous canvas page"
              className="canvas-page-arrow"
              onClick={() => {
                pendingDirectionRef.current = -1;
                controller.setActiveCanvasPageId(pages[wrapPageIndex(activePageIndex - 1, pageCount)].id);
              }}
              type="button"
            >
              <ChevronLeft size={14} strokeWidth={2.5} aria-hidden="true" />
            </button>
          ) : null}
          <div className="canvas-page-dots">
            {pages.map((page, index) => {
              const isActive = index === activePageIndex;
              const isHome = page.id === tabState.canvas.homePageId;
              return (
                <button
                  aria-current={isActive ? "page" : undefined}
                  aria-label={`Canvas page ${index + 1}${isHome ? " (Home)" : ""}`}
                  className={`${isActive ? "active" : ""}${isHome ? " is-home" : ""}`}
                  key={page.id}
                  onClick={() => controller.setActiveCanvasPageId(page.id)}
                  title={isHome ? `Page ${index + 1} (Home)` : `Page ${index + 1}`}
                  type="button"
                >
                  {isHome ? <Home size={10} strokeWidth={2.6} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
          {pageCount > 1 ? (
            <button
              aria-label="Next canvas page"
              className="canvas-page-arrow"
              onClick={() => {
                pendingDirectionRef.current = 1;
                controller.setActiveCanvasPageId(pages[wrapPageIndex(activePageIndex + 1, pageCount)].id);
              }}
              type="button"
            >
              <ChevronRight size={14} strokeWidth={2.5} aria-hidden="true" />
            </button>
          ) : null}
          {isCanvasEditMode ? (
            <button
              aria-label="Add canvas page"
              className="canvas-page-arrow canvas-page-add"
              onClick={() => controller.addCanvasPage()}
              title="Add canvas page"
              type="button"
            >
              <Plus size={13} strokeWidth={2.6} aria-hidden="true" />
            </button>
          ) : null}
        </nav>
      ) : null}

      {isCanvasEditMode && !finePositionWidgetId && !contextMenu ? (
        <div aria-label="Grid precision" className="canvas-grid-step-bar" role="region">
          <span className="canvas-grid-step-label">
            <Grid3X3 size={13} strokeWidth={2.3} aria-hidden="true" />
            <span>Grid</span>
          </span>
          <div className="canvas-grid-step-options" role="group" aria-label="Grid cell subdivision">
            {GRID_STEP_OPTIONS.map((stepOption) => (
              <button
                aria-pressed={gridStep === stepOption}
                className={gridStep === stepOption ? "active" : ""}
                key={stepOption}
                onClick={() => setGridStep(stepOption)}
                type="button"
              >
                {stepOption}×
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <AnimatePresence>
        {isCanvasEditMode &&
        finePositionWidgetId &&
        finePositionWidgetId === selectedWidgetId &&
        selectedDefinition &&
        selectedWidget &&
        !activeInteraction &&
        !contextMenu ? (
          <FinePositionPanel
            grid={canvasMetrics}
            gridStep={gridStep}
            key={`fine-position-${selectedWidgetId}`}
            label={selectedDefinition.label}
            onCenter={(axis) =>
              controller.updateWidgetPlacement(
                selectedWidgetId,
                {
                  ...centerWidgetPlacement(
                    selectedWidget.placement,
                    axis,
                    canvasMetrics,
                    selectedSiblings,
                    selectedWidgetId,
                    gridStep
                  ),
                  pageId: selectedPageId
                },
                canvasMetrics
              )
            }
            onChangeGridStep={setGridStep}
            onClose={() => {
              setFinePositionWidgetId(null);
              setSelectedWidgetId(null);
            }}
            onNudge={(direction, stepOverride) =>
              controller.updateWidgetPlacement(
                selectedWidgetId,
                {
                  ...nudgeWidgetPlacement(
                    selectedWidget.placement,
                    direction,
                    stepOverride ?? gridStep,
                    canvasMetrics,
                    selectedSiblings,
                    selectedWidgetId,
                    selectedDefinition.constraints
                  ),
                  pageId: selectedPageId
                },
                canvasMetrics
              )
            }
            onOpenOptions={(anchor) =>
              setContextMenu({ type: "widget", widgetId: selectedWidgetId, x: anchor.x, y: anchor.y })
            }
            onResetPlacement={() => resetWidgetPlacement(selectedWidgetId)}
            onResizeEdge={(edge, delta) =>
              controller.updateWidgetPlacement(
                selectedWidgetId,
                {
                  ...resizeWidgetPlacementEdge(
                    selectedWidget.placement,
                    edge,
                    delta,
                    gridStep,
                    canvasMetrics,
                    selectedSiblings,
                    selectedWidgetId,
                    selectedDefinition.resizeAxis,
                    selectedDefinition.constraints
                  ),
                  pageId: selectedPageId
                },
                canvasMetrics
              )
            }
            placement={selectedWidget.placement}
            resizeAxis={selectedDefinition.resizeAxis}
            widgetId={selectedWidgetId}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {contextMenu ? (
          <WidgetContextMenu
            canvasMetrics={canvasMetrics}
            close={() => setContextMenu(null)}
            controller={controller}
            key="widget-context-menu"
            menu={contextMenu}
            onOpenFinePosition={(targetWidgetId) => {
              setContextMenu(null);
              openFinePosition(targetWidgetId, false);
            }}
            setWidgetEnabled={(widgetId, enabled) => controller.setWidgetEnabled(widgetId, enabled, canvasMetrics)}
            tabState={tabState}
            widgetDefinitionByType={definitionByType}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}

/**
 * Stable per-widget wrapper carrying the page's continuous PageTransformer transform.
 * Keeping every WidgetFrame mounted outside `pages.map(...)` ensures dragging a widget
 * across pages (or creating a new trailing page) NEVER unmounts it or reloads iframes.
 */
function canvasSlotPosition(progress: number, pageIndex: number, pageCount: number): number {
  if (pageCount <= 1) return -progress;
  return shortestPageDelta(progress, pageIndex, pageCount);
}

function CanvasWidgetPageSlot({
  animation,
  children,
  isDragging,
  isInteractive,
  pageCount,
  pageIndex,
  progress
}: {
  animation: ShortcutPageAnimation;
  children: ReactNode;
  isDragging: boolean;
  isInteractive: boolean;
  pageCount: number;
  pageIndex: number;
  progress: MotionValue<number>;
}) {
  // Keep drag state as a MotionValue so Framer Motion stays the single owner of
  // transform/visibility/zIndex and resets synchronously on drop even when progress is settled.
  const dragFlag = useMotionValue(isDragging ? 1 : 0);
  useLayoutEffect(() => {
    dragFlag.set(isDragging ? 1 : 0);
  }, [dragFlag, isDragging]);

  const transform = useTransform([progress, dragFlag], ([p, dragging]) => {
    if (dragging === 1) return "none";
    const pos = canvasSlotPosition(p as number, pageIndex, pageCount);
    if (pageCount <= 1 && Math.abs(pos) < 0.001) return "none";
    return computeScrubTransform(animation, pos);
  });

  const transformOrigin = useTransform([progress, dragFlag], ([p, dragging]) => {
    if (dragging === 1) return "50% 50%";
    const pos = canvasSlotPosition(p as number, pageIndex, pageCount);
    if (pageCount <= 1 && Math.abs(pos) < 0.001) return "50% 50%";
    return computeScrubOrigin(animation, pos);
  });

  const opacity = useTransform([progress, dragFlag], ([p, dragging]) => {
    if (dragging === 1) return 1;
    const pos = canvasSlotPosition(p as number, pageIndex, pageCount);
    if (pageCount <= 1 && Math.abs(pos) < 0.001) return 1;
    return computeScrubOpacity(animation, pos);
  });

  const clipPath = useTransform([progress, dragFlag], ([p, dragging]) => {
    if (dragging === 1) return "none";
    const pos = canvasSlotPosition(p as number, pageIndex, pageCount);
    if (pageCount <= 1 && Math.abs(pos) < 0.001) return "none";
    return computeScrubClipPath(animation, pos);
  });

  const visibility = useTransform([progress, dragFlag], ([p, dragging]) => {
    if (dragging === 1) return "visible";
    const abs = Math.abs(canvasSlotPosition(p as number, pageIndex, pageCount));
    if (animation === "none") return abs < 0.5 ? "visible" : "hidden";
    return abs >= 0.995 ? "hidden" : "visible";
  });

  const zIndex = useTransform([progress, dragFlag], ([p, dragging]) => {
    if (dragging === 1) return 50;
    return computeScrubZIndex(animation, canvasSlotPosition(p as number, pageIndex, pageCount));
  });

  return (
    <motion.div
      className="canvas-page-slot"
      data-interactive={isInteractive ? "true" : "false"}
      style={{
        transform,
        transformOrigin,
        opacity,
        clipPath,
        visibility,
        zIndex,
        backfaceVisibility: isPerspectiveAnimation(animation) ? "hidden" : undefined
      }}
    >
      {children}
    </motion.div>
  );
}
