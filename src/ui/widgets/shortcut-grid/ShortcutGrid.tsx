import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  animate,
  AnimatePresence,
  motion,
  useIsPresent,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue
} from "motion/react";
import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { brandIcons } from "../../../domain/brandIcons";
import type { ShortcutPageAnimation } from "../../../domain/canvas";
import type { DropAction } from "../../../domain/dropActions";
import type { ResolvedTopLevelTile } from "../../../domain/tabOperations";
import type { Shortcut, TabState } from "../../../domain/tabState";
import { openShortcutUrl } from "../../../infrastructure/openShortcutUrl";
import type { DragSource } from "../../drag/dragModel";
import { useMediaAssetUrl } from "../../media";
import { ShortcutIcon } from "./shortcuts";
import { type ShortcutPageItem } from "./shortcutPageModel";
import { shortcutPageVariants, type PageTransitionCustom } from "./pageAnimations";
import { useGridDragSession } from "./useGridDragSession";

type ShortcutGridProps = {
  activeShortcutPageIndex: number;
  cylinderWheelHandlerRef?: React.MutableRefObject<((delta: number) => void) | null>;
  dragOverlayStyle: React.CSSProperties;
  dispatchDropAction: (action: DropAction) => void;
  gridRef: React.RefObject<HTMLElement | null>;
  isCanvasEditMode?: boolean;
  outgoingDragSource: DragSource | null;
  onClearOutgoingDrag: () => void;
  onEditShortcut: (shortcut: Shortcut) => void;
  onSetActiveFolderId: (
    folderId: string | null,
    originRect?: { left: number; top: number; width: number; height: number } | null
  ) => void;
  onSetActiveShortcutPage: (pageIndex: number | ((current: number) => number), direction?: 1 | -1) => void;
  pageAnimation?: ShortcutPageAnimation;
  pageCapacity: number;
  pageCount: number;
  pageDirection?: 1 | -1;
  showPageDots?: boolean;
  showLabels: boolean;
  openInNewTab: boolean;
  tabState: TabState;
  topLevelTiles?: ResolvedTopLevelTile[];
  visibleShortcutPageItems: ShortcutPageItem[];
};

const CAROUSEL_SPRING = { type: "spring" as const, stiffness: 200, damping: 28, mass: 0.9 };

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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function ShortcutGrid({
  activeShortcutPageIndex,
  cylinderWheelHandlerRef,
  dragOverlayStyle,
  dispatchDropAction,
  gridRef,
  isCanvasEditMode = false,
  outgoingDragSource,
  onClearOutgoingDrag,
  onEditShortcut,
  onSetActiveFolderId,
  onSetActiveShortcutPage,
  pageAnimation = "slide",
  pageCapacity,
  pageCount,
  pageDirection = 1,
  showPageDots = true,
  showLabels,
  openInNewTab,
  tabState,
  topLevelTiles,
  visibleShortcutPageItems
}: ShortcutGridProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const dragSession = useGridDragSession({
    activeShortcutPageIndex,
    dispatchDropAction,
    gridRef,
    outgoingDragSource,
    onClearOutgoingDrag,
    onSetActiveShortcutPage,
    pageCapacity,
    pageCount,
    reducedMotion,
    tabState,
    visibleShortcutPageItems
  });

  const {
    dragState,
    dropTargetKey,
    confirmedZone,
    dropPosition,
    isCombinePreview,
    activeDraggedKey,
    isInPreviewGrid,
    renderedItems,
    activePageEdge,
    pageEdgeStyle,
    onTileDragStart,
    onTileDragOver,
    onTileDragLeave,
    onTileDrop,
    onTileDragEnd,
    onGridDragEnter,
    onGridDragOver,
    onGridDrop
  } = dragSession;

  const effectiveZone = confirmedZone ?? dropPosition;
  const hasDragSession = dragState !== null || outgoingDragSource !== null;
  const useContinuousCarousel =
    pageCount > 1 && pageAnimation !== "none" && !reducedMotion && !hasDragSession && Array.isArray(topLevelTiles);
  const useCylinder = useContinuousCarousel && pageAnimation === "cylinder";
  const usePerspective = useContinuousCarousel && pageAnimation === "cube";

  // Continuous scroll progress for ALL animations (trackpad/wheel + empty-space pointer drag).
  const scrollProgress = useMotionValue(activeShortcutPageIndex);
  const wheelSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [stageWidth, setStageWidth] = useState(640);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const pointerScrubRef = useRef<{
    pointerId: number;
    startX: number;
    startProgress: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
  } | null>(null);

  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el || !useContinuousCarousel) {
      return;
    }

    const measure = () => {
      const nextWidth = Math.round(el.getBoundingClientRect().width);
      if (nextWidth > 40) {
        setStageWidth(nextWidth);
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [gridRef, useContinuousCarousel]);

  // Smoothly animate progress to activeShortcutPageIndex whenever updated via arrows, dots, or keyboard.
  useEffect(() => {
    if (!useContinuousCarousel) {
      scrollProgress.jump(activeShortcutPageIndex);
      return;
    }

    const current = scrollProgress.get();
    const nearestCurrent = wrapPageIndex(Math.round(current), pageCount);
    if (nearestCurrent === activeShortcutPageIndex && Math.abs(current - Math.round(current)) < 0.005) {
      return;
    }

    const delta = shortestPageDelta(current, activeShortcutPageIndex, pageCount);
    const target = current + delta;
    const controls = animate(scrollProgress, target, CAROUSEL_SPRING);
    return () => controls.stop();
  }, [activeShortcutPageIndex, pageCount, scrollProgress, useContinuousCarousel]);

  // Continuous trackpad / mouse-wheel scrubbing across ALL animations.
  useEffect(() => {
    if (!cylinderWheelHandlerRef) {
      return;
    }

    if (!useContinuousCarousel) {
      cylinderWheelHandlerRef.current = null;
      return;
    }

    cylinderWheelHandlerRef.current = (deltaPx: number) => {
      const sensitivity = Math.max(240, stageWidth * 0.6);
      const next = scrollProgress.get() + deltaPx / sensitivity;
      scrollProgress.set(next);

      if (wheelSettleTimerRef.current) {
        clearTimeout(wheelSettleTimerRef.current);
      }

      wheelSettleTimerRef.current = setTimeout(() => {
        const current = scrollProgress.get();
        const snapped = Math.round(current);
        animate(scrollProgress, snapped, CAROUSEL_SPRING);
        const wrapped = wrapPageIndex(snapped, pageCount);
        onSetActiveShortcutPage(wrapped, snapped >= Math.round(activeShortcutPageIndex) ? 1 : -1);
      }, 150);
    };

    return () => {
      cylinderWheelHandlerRef.current = null;
      if (wheelSettleTimerRef.current) {
        clearTimeout(wheelSettleTimerRef.current);
      }
    };
  }, [activeShortcutPageIndex, cylinderWheelHandlerRef, onSetActiveShortcutPage, pageCount, scrollProgress, stageWidth, useContinuousCarousel]);

  function handleStagePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!useContinuousCarousel || isCanvasEditMode || event.button !== 0) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest(".quick-link, button, a, input, select, textarea")) {
      return;
    }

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
    if (!scrub || scrub.pointerId !== event.pointerId) {
      return;
    }

    const now = performance.now();
    const dt = Math.max(1, now - scrub.lastTime);
    scrub.velocityX = (event.clientX - scrub.lastX) / dt;
    scrub.lastX = event.clientX;
    scrub.lastTime = now;

    const dx = event.clientX - scrub.startX;
    const dragWidth = Math.max(200, stageWidth * 0.65);
    scrollProgress.set(scrub.startProgress - dx / dragWidth);
  }

  function handleStagePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const scrub = pointerScrubRef.current;
    if (!scrub || scrub.pointerId !== event.pointerId) {
      return;
    }

    pointerScrubRef.current = null;
    setIsScrubbing(false);

    const current = scrollProgress.get();
    const velocityBoost = Math.max(-0.45, Math.min(0.45, -scrub.velocityX * 0.18));
    const snapped = Math.round(current + velocityBoost);
    animate(scrollProgress, snapped, CAROUSEL_SPRING);
    const wrapped = wrapPageIndex(snapped, pageCount);
    onSetActiveShortcutPage(wrapped, velocityBoost >= 0 ? 1 : -1);
  }

  const pageTransitionCustom: PageTransitionCustom = useMemo(
    () => ({
      direction: pageDirection,
      animation: pageAnimation,
      instant: hasDragSession,
      reducedMotion
    }),
    [hasDragSession, pageAnimation, pageDirection, reducedMotion]
  );

  const allPagesItems: ShortcutPageItem[][] = useMemo(() => {
    if (!useContinuousCarousel) {
      return [];
    }
    const source = topLevelTiles ?? [];
    return Array.from({ length: pageCount }, (_, index) => {
      if (index === activeShortcutPageIndex) {
        return renderedItems;
      }
      return source.slice(index * pageCapacity, (index + 1) * pageCapacity);
    });
  }, [activeShortcutPageIndex, pageCapacity, pageCount, renderedItems, topLevelTiles, useContinuousCarousel]);

  const backgroundSourceTile: ResolvedTopLevelTile | null = useMemo(() => {
    if (!dragState || dragState.sourcePageIndex === activeShortcutPageIndex) {
      return null;
    }

    const colonIndex = dragState.sourceKey.indexOf(":");
    const id = colonIndex >= 0 ? dragState.sourceKey.slice(colonIndex + 1) : dragState.sourceKey;
    const tileRecord = tabState.tiles[id];
    if (!tileRecord) {
      return null;
    }

    if (tileRecord.kind === "shortcut") {
      return { key: dragState.sourceKey, type: "shortcut", shortcut: tileRecord };
    }

    const children = tileRecord.childIds.flatMap((childId) => {
      const child = tabState.tiles[childId];
      return child?.kind === "shortcut" ? [child] : [];
    });

    return {
      key: dragState.sourceKey,
      type: "folder",
      folder: { ...tileRecord, shortcuts: children }
    };
  }, [activeShortcutPageIndex, dragState, tabState.tiles]);

  const pageIndicesToRender = useMemo(() => {
    if (dragState && dragState.sourcePageIndex !== activeShortcutPageIndex && backgroundSourceTile) {
      return [dragState.sourcePageIndex, activeShortcutPageIndex];
    }

    return [activeShortcutPageIndex];
  }, [activeShortcutPageIndex, backgroundSourceTile, dragState]);

  function renderTileNode(tile: ShortcutPageItem, index: number, isBackgroundSourcePage: boolean) {
    const isDragging = dragState?.sourceKey === tile.key;
    const isPlaceholder = !isBackgroundSourcePage && isInPreviewGrid && activeDraggedKey === tile.key;
    const isDropTarget = !isBackgroundSourcePage && dropTargetKey === tile.key;

    const tileClassName = [
      "quick-link",
      tile.type === "folder" ? "folder-link" : "",
      isPlaceholder ? "dragging-placeholder" : isDragging ? "dragging-origin" : "",
      isDropTarget && effectiveZone === "center" ? "drop-center" : "",
      isDropTarget && effectiveZone === "left" ? "drop-leading" : "",
      isDropTarget && effectiveZone === "right" ? "drop-trailing" : "",
      isCombinePreview ? "combine-preview" : ""
    ]
      .filter(Boolean)
      .join(" ");

    if (tile.type === "shortcut") {
      return (
        <div
          key={tile.key}
          data-tile-key={tile.key}
          className={tileClassName}
          style={{
            transition: reducedMotion ? "none" : "transform 150ms ease"
          }}
          draggable={true}
          onDragStart={(e) => onTileDragStart(e as unknown as React.DragEvent<HTMLElement>, tile.key, index)}
          onDragOver={(e) => onTileDragOver(e as unknown as React.DragEvent<HTMLElement>, tile.key)}
          onDragLeave={(e) => onTileDragLeave(e as unknown as React.DragEvent<HTMLElement>)}
          onDrop={(e) => onTileDrop(e as unknown as React.DragEvent<HTMLElement>, tile.key, index)}
          onDragEnd={(e) => onTileDragEnd(e as unknown as React.DragEvent<HTMLElement>)}
        >
          <a
            className="quick-link-launch"
            href={tile.shortcut.url}
            draggable={false}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                return;
              }

              event.preventDefault();
              openShortcutUrl(tile.shortcut.url, openInNewTab);
            }}
          >
            <TileContent tile={tile} showLabels={showLabels} />
          </a>
          <button
            className="quick-link-edit"
            type="button"
            aria-label={`Edit ${tile.shortcut.title}`}
            onClick={(event: React.MouseEvent) => {
              event.stopPropagation();
              onEditShortcut(tile.shortcut);
            }}
          >
            <Pencil aria-hidden="true" />
          </button>
        </div>
      );
    }

    return (
      <div
        key={tile.key}
        data-tile-key={tile.key}
        className={tileClassName}
        style={{
          transition: reducedMotion ? "none" : "transform 150ms ease"
        }}
        draggable={true}
        onDragStart={(e) => onTileDragStart(e as unknown as React.DragEvent<HTMLElement>, tile.key, index)}
        onDragOver={(e) => onTileDragOver(e as unknown as React.DragEvent<HTMLElement>, tile.key)}
        onDragLeave={(e) => onTileDragLeave(e as unknown as React.DragEvent<HTMLElement>)}
        onDrop={(e) => onTileDrop(e as unknown as React.DragEvent<HTMLElement>, tile.key, index)}
        onDragEnd={(e) => onTileDragEnd(e as unknown as React.DragEvent<HTMLElement>)}
        role="button"
        tabIndex={0}
        onClick={(event) => {
          const iconEl = event.currentTarget.querySelector(".quick-link-icon") ?? event.currentTarget;
          const rect = iconEl.getBoundingClientRect();
          onSetActiveFolderId(tile.folder.id, {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height
          });
        }}
        onKeyDown={(event: React.KeyboardEvent) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            const iconEl = event.currentTarget.querySelector(".quick-link-icon") ?? event.currentTarget;
            const rect = iconEl.getBoundingClientRect();
            onSetActiveFolderId(tile.folder.id, {
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height
            });
          }
        }}
      >
        <TileContent tile={tile} showLabels={showLabels} />
      </div>
    );
  }

  return (
    <>
      {pageCount > 1 && pageEdgeStyle && hasDragSession ? (
        <>
          <div
            className={["shortcut-page-edge", "shortcut-page-edge-prev", activePageEdge === "prev" ? "active" : ""]
              .filter(Boolean)
              .join(" ")}
            style={pageEdgeStyle.prev}
            aria-hidden="true"
          />
          <div
            className={["shortcut-page-edge", "shortcut-page-edge-next", activePageEdge === "next" ? "active" : ""]
              .filter(Boolean)
              .join(" ")}
            style={pageEdgeStyle.next}
            aria-hidden="true"
          />
        </>
      ) : null}

      <div
        className={`shortcut-grid-stage${pageAnimation === "cube" || usePerspective ? " is-perspective" : ""}${useCylinder ? " is-cylinder" : ""}${useContinuousCarousel && !useCylinder ? " is-scrubbable" : ""}${isScrubbing ? " is-scrubbing" : ""}`}
        ref={gridRef as React.RefObject<HTMLDivElement>}
        onDragEnter={onGridDragEnter}
        onDragOver={onGridDragOver}
        onDrop={onGridDrop}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
      >
        {useContinuousCarousel ? (
          allPagesItems.map((pageItems, pageIndex) => (
            <ScrubPageFace
              active={pageIndex === activeShortcutPageIndex}
              animation={pageAnimation}
              key={`scrub-page-${pageIndex}`}
              pageCount={pageCount}
              pageIndex={pageIndex}
              progress={scrollProgress}
            >
              {pageItems.map((tile, idx) => renderTileNode(tile, idx, false))}
            </ScrubPageFace>
          ))
        ) : (
          <AnimatePresence initial={false} mode="sync" custom={pageTransitionCustom}>
            {pageIndicesToRender.map((pageIndex) => {
              const isBackgroundSourcePage = Boolean(
                dragState &&
                  dragState.sourcePageIndex !== activeShortcutPageIndex &&
                  pageIndex === dragState.sourcePageIndex
              );
              const itemsForLayer: ShortcutPageItem[] = isBackgroundSourcePage
                ? backgroundSourceTile
                  ? [backgroundSourceTile]
                  : []
                : renderedItems;

              return (
                <ShortcutPageLayer
                  custom={pageTransitionCustom}
                  isHiddenDragSource={isBackgroundSourcePage}
                  key={`shortcut-page-${pageIndex}`}
                >
                  {itemsForLayer.map((tile, index) => renderTileNode(tile, index, isBackgroundSourcePage))}
                </ShortcutPageLayer>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      <nav className="shortcut-page-footer" aria-label="Shortcut pages">
        {showPageDots && pageCount > 1 ? (
          <div className="shortcut-page-nav">
            <button
              aria-label="Previous shortcut page"
              className="shortcut-page-arrow"
              onClick={() => onSetActiveShortcutPage((current) => (current - 1 + pageCount) % pageCount, -1)}
              type="button"
            >
              <ChevronLeft size={14} strokeWidth={2.5} aria-hidden="true" />
            </button>
            <div className="shortcut-page-dots">
              {Array.from({ length: pageCount }, (_, index) => (
                <button
                  aria-label={`Go to shortcut page ${index + 1}`}
                  aria-current={index === activeShortcutPageIndex ? "page" : undefined}
                  className={index === activeShortcutPageIndex ? "active" : ""}
                  key={index}
                  onClick={() => onSetActiveShortcutPage(index)}
                  type="button"
                />
              ))}
            </div>
            <button
              aria-label="Next shortcut page"
              className="shortcut-page-arrow"
              onClick={() => onSetActiveShortcutPage((current) => (current + 1) % pageCount, 1)}
              type="button"
            >
              <ChevronRight size={14} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </nav>

      {dragSession.dragOverlay && Number.isFinite(dragSession.dragOverlay.x) && Number.isFinite(dragSession.dragOverlay.y)
        ? createPortal(
            <div
              className={["drag-overlay-tile", isCombinePreview ? "merge-active" : ""].filter(Boolean).join(" ")}
              style={{
                ...dragOverlayStyle,
                position: "fixed",
                left: dragSession.dragOverlay.x,
                top: dragSession.dragOverlay.y,
                pointerEvents: "none",
                zIndex: 9999
              }}
            >
              <TileContent tile={dragSession.dragOverlay.tile} showLabels={showLabels} />
              {isCombinePreview ? (
                <span className="drag-overlay-merge" aria-hidden="true">
                  +
                </span>
              ) : null}
            </div>,
            document.body
          )
        : null}
    </>
  );
}

/**
 * Android-launcher PageTransformer equivalent:
 * Direct child of `.shortcut-grid-stage` (which provides a single shared
 * `perspective: 1200px` centered camera), driven directly by continuous
 * `scrollProgress` (`position = shortestPageDelta(progress, pageIndex, pageCount)`).
 * Works cleanly with `overflow: hidden` (since no nested `preserve-3d` wrapper is used),
 * keeps ONLY the active page visible & clickable when settled, and curves pages
 * smoothly around the seam during scrolling/dragging!
 */
function ScrubPageFace({
  active,
  animation,
  children,
  pageCount,
  pageIndex,
  progress
}: {
  active: boolean;
  animation: ShortcutPageAnimation;
  children: ReactNode;
  pageCount: number;
  pageIndex: number;
  progress: MotionValue<number>;
}) {
  const transform = useTransform(progress, (p) => {
    const pos = shortestPageDelta(p, pageIndex, pageCount);
    const abs = Math.abs(pos);
    switch (animation) {
      case "cylinder": {
        // Convex 3D cylinder (Android Launcher3 / Trebuchet / Nova math):
        // In CSS 3D (+Y down, +Z toward viewer), positive rotateY moves +X into -Z (away).
        // Left page (pos < 0, pivot right 100%) uses negative rotateY so its LEFT edge curves AWAY (-Z).
        // Right page (pos > 0, pivot left 0%) uses positive rotateY so its RIGHT edge curves AWAY (-Z).
        // Parent `.shortcut-grid-stage` supplies the single shared `perspective: 1200px`
        // vanishing point at stage center so both pages meet seamlessly at x = 50%
        // without double perspective or edge-skewed vanishing points.
        const rotY = 58 * pos;
        const depthZ = Math.round(Math.sin(abs * Math.PI * 0.5) * 90);
        return `translateX(${pos * 100}%) translateZ(-${depthZ}px) rotateY(${rotY}deg)`;
      }
      case "cube":
        return `translateX(${pos * 100}%) rotateY(${88 * pos}deg)`;
      case "stack":
        return pos >= 0
          ? `translateX(${pos * 100}%) scale(1)`
          : `translateX(${pos * 22}%) scale(${Math.max(0.84, 1 + pos * 0.14)})`;
      case "wheel":
        return `translateX(${pos * 88}%) translateY(${abs * 14}%) rotateZ(${pos * 14}deg)`;
      case "accordion":
        return `translateX(${pos * 42}%) scaleX(${Math.max(0.06, 1 - abs * 0.85)})`;
      case "fade":
        return "translateX(0%)";
      case "slide":
      default:
        return `translateX(${pos * 100}%)`;
    }
  });

  const transformOrigin = useTransform(progress, (p) => {
    const pos = shortestPageDelta(p, pageIndex, pageCount);
    if (animation === "wheel") return "50% 150%";
    if (animation === "cylinder" || animation === "cube") {
      return pos < 0 ? "100% 50%" : "0% 50%";
    }
    if (animation === "accordion") return pos >= 0 ? "100% 50%" : "0% 50%";
    return "50% 50%";
  });

  const opacity = useTransform(progress, (p) => {
    const pos = shortestPageDelta(p, pageIndex, pageCount);
    const abs = Math.abs(pos);
    if (abs >= 0.995) return 0;
    switch (animation) {
      case "cylinder":
        return clamp(1 - abs * 0.42, 0, 1);
      case "fade":
        return clamp(1 - abs, 0, 1);
      case "wheel":
        return clamp(1 - abs * 0.9, 0, 1);
      case "cube":
        return clamp(1 - abs * 0.45, 0, 1);
      case "accordion":
        return clamp(1 - abs * 0.72, 0, 1);
      case "stack":
        return pos >= 0 ? 1 : clamp(1 + pos * 0.95, 0, 1);
      case "slide":
      default:
        return clamp(1 - abs * 0.3, 0, 1);
    }
  });

  const visibility = useTransform(progress, (p) => {
    return Math.abs(shortestPageDelta(p, pageIndex, pageCount)) >= 0.995 ? "hidden" : "visible";
  });

  const pointerEvents = useTransform(progress, (p) => {
    return Math.abs(shortestPageDelta(p, pageIndex, pageCount)) < 0.2 ? "auto" : "none";
  });

  const zIndex = useTransform(progress, (p) => {
    const pos = shortestPageDelta(p, pageIndex, pageCount);
    if (animation === "stack") {
      return pos >= 0 && pos < 1 ? 2 : 1;
    }
    return Math.round((1 - Math.min(1, Math.abs(pos))) * 10);
  });

  return (
    <motion.section
      aria-hidden={!active || undefined}
      aria-label={`Quick links page ${pageIndex + 1}`}
      className={`quick-link-grid${animation === "cylinder" ? " is-cylinder-face" : ""}`}
      data-cylinder-page={animation === "cylinder" ? pageIndex : undefined}
      data-scrub-page={pageIndex}
      style={{
        transform,
        transformOrigin,
        opacity,
        visibility,
        pointerEvents,
        zIndex,
        backfaceVisibility: animation === "cube" || animation === "cylinder" ? "hidden" : undefined
      }}
    >
      {children}
    </motion.section>
  );
}

function TileContent({ showLabels, tile }: { showLabels: boolean; tile: ResolvedTopLevelTile }) {
  if (tile.type === "shortcut") {
    return (
      <>
        <ShortcutIcon shortcut={tile.shortcut} />
        {showLabels ? <span className="quick-link-title">{tile.shortcut.title}</span> : null}
      </>
    );
  }

  return (
    <>
      <span className="quick-link-icon folder-icon folder-preview-icon" aria-hidden="true">
        <span className="folder-preview-grid">
          {tile.folder.shortcuts.slice(0, 9).map((shortcut) => (
            <span className="folder-preview-child" key={shortcut.id} style={{ backgroundColor: shortcut.icon.background }}>
              <FolderPreviewChild shortcut={shortcut} />
            </span>
          ))}
        </span>
      </span>
      {showLabels ? <span className="quick-link-title">{tile.folder.title}</span> : null}
    </>
  );
}

function FolderPreviewChild({ shortcut }: { shortcut: Shortcut }) {
  const brandIcon = shortcut.icon.type === "brand" && shortcut.icon.brandIconId ? brandIcons[shortcut.icon.brandIconId] : null;
  const imageUrl = useMediaAssetUrl(shortcut.icon.imageMediaId, shortcut.icon.imageDataUrl);

  if (shortcut.icon.type === "image" && imageUrl) {
    return <img src={imageUrl} alt="" draggable={false} />;
  }

  if (brandIcon) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={brandIcon.path} />
      </svg>
    );
  }

  return shortcut.icon.label.slice(0, 1);
}

function ShortcutPageLayer({
  children,
  custom,
  isHiddenDragSource = false
}: {
  children: ReactNode;
  custom: PageTransitionCustom;
  isHiddenDragSource?: boolean;
}) {
  const isPresent = useIsPresent();

  return (
    <motion.section
      animate="animate"
      aria-hidden={!isPresent || isHiddenDragSource || undefined}
      aria-label="Quick links"
      className="quick-link-grid"
      custom={custom}
      data-drag-source-layer={isHiddenDragSource ? "true" : undefined}
      data-exiting={!isPresent ? "true" : undefined}
      exit="exit"
      initial="initial"
      style={{
        opacity: isHiddenDragSource ? 0 : undefined,
        pointerEvents: !isPresent || isHiddenDragSource ? "none" : undefined,
        zIndex: isHiddenDragSource ? -1 : undefined,
        backfaceVisibility: custom.animation === "cube" ? "hidden" : undefined
      }}
      variants={shortcutPageVariants}
    >
      {children}
    </motion.section>
  );
}
