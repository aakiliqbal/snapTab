import { useState, useRef, useCallback, useEffect, useMemo, type CSSProperties, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { Folder as FolderGlyph, FolderOutput, Pencil, Trash2, X } from "lucide-react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useDialogFocus } from "../../modals/useDialogFocus";
import { getWidgetSurfaceStyle } from "../widgetSurface";
import { getFolderAnimationMeta } from "./folderAnimations";
import type { DropAction } from "../../../domain/dropActions";
import { openShortcutUrl } from "../../../infrastructure/openShortcutUrl";
import { type ResolvedFolder } from "../../../domain/tabOperations";
import { type Shortcut, type TabState } from "../../../domain/tabState";
import { createDropAction } from "../../drag/dropActionAdapter";
import { hideNativeDragImage } from "../../drag/dragImage";
import { captureTileRects, computeDropIndex, emptyShift, getDropPosition, getShiftBetweenRects } from "../../drag/dragGeometry";
import type { DragSource, DropTarget } from "../../drag/dragModel";
import { ShortcutIcon } from "./shortcuts";

type FolderOriginRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type FolderPanelProps = {
  activeFolder: ResolvedFolder;
  activeShortcutPageIndex: number;
  dispatchDropAction: (action: DropAction) => void;
  onClose: () => void;
  onDeleteFolder: (folderId: string) => void;
  onEditShortcut: (shortcut: Shortcut) => void;
  onReleaseFolder: (folderId: string) => void;
  onRenameFolder: (folderId: string, title: string) => void;
  onStartOutgoingDrag: (source: DragSource) => void;
  originRect?: FolderOriginRect | null;
  tabState: TabState;
};

const FOLDER_REORDER_DEBOUNCE_MS = 200;

export function FolderPanel({
  activeFolder,
  activeShortcutPageIndex,
  dispatchDropAction,
  onClose,
  onDeleteFolder,
  onEditShortcut,
  onReleaseFolder,
  onRenameFolder,
  onStartOutgoingDrag,
  originRect = null,
  tabState
}: FolderPanelProps) {
  const [draggedShortcutId, setDraggedShortcutId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<"left" | "right">("left");
  const [overlayPos, setOverlayPos] = useState<{ x: number; y: number } | null>(null);
  const [overlayVars, setOverlayVars] = useState<CSSProperties>({
    "--icon-size": "86px",
    "--quick-link-label-font-size": "16px",
    "--quick-link-tile-gap": "12px"
  } as CSSProperties);
  const [overlayOffset, setOverlayOffset] = useState({ x: 40, y: 40 });
  const [isRenamingFolder, setIsRenamingFolder] = useState(false);
  const [folderTitleDraft, setFolderTitleDraft] = useState(activeFolder.title);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [initialRects, setInitialRects] = useState<Record<string, DOMRect>>({});
  const [outgoingDragStarted, setOutgoingDragStarted] = useState(false);
  const dragSourceRef = useRef<DragSource | null>(null);
  const folderPanelRef = useRef<HTMLElement | null>(null);
  const folderGridRef = useRef<HTMLDivElement | null>(null);
  const isPresent = useIsPresent();
  const folderPhase = isPresent ? "open" : "close";
  const folderSurfaceStyle = useMemo(
    () => getWidgetSurfaceStyle(tabState.canvas.widgets.shortcutGrid.settings),
    [tabState.canvas.widgets.shortcutGrid.settings]
  );
  const originOffset = useMemo(() => {
    if (!originRect || typeof window === "undefined") {
      return { x: 0, y: 16, pctX: 50, pctY: 50 };
    }

    const centerX = originRect.left + originRect.width / 2;
    const centerY = originRect.top + originRect.height / 2;
    const panelW = Math.min(840, Math.max(320, window.innerWidth - 48));
    const panelH = Math.min(640, Math.max(240, window.innerHeight - 48));
    const panelLeft = (window.innerWidth - panelW) / 2;
    const panelTop = (window.innerHeight - panelH) / 2;
    return {
      x: centerX - window.innerWidth / 2,
      y: centerY - window.innerHeight / 2,
      pctX: Math.min(100, Math.max(0, ((centerX - panelLeft) / panelW) * 100)),
      pctY: Math.min(100, Math.max(0, ((centerY - panelTop) / panelH) * 100))
    };
  }, [originRect]);
  const folderAnimation = tabState.canvas.widgets.shortcutGrid.settings.folderAnimation ?? "spring";
  const folderAnimMeta = useMemo(() => getFolderAnimationMeta(folderAnimation), [folderAnimation]);
  const panelStyle = useMemo(
    () =>
      ({
        ...folderSurfaceStyle,
        "--origin-x": `${Math.round(originOffset.x)}px`,
        "--origin-y": `${Math.round(originOffset.y)}px`,
        "--origin-pct-x": `${originOffset.pctX.toFixed(1)}%`,
        "--origin-pct-y": `${originOffset.pctY.toFixed(1)}%`
      }) as CSSProperties,
    [folderSurfaceStyle, originOffset]
  );
  useDialogFocus(folderPanelRef);
  const moveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverIntentRef = useRef<string | null>(null);
  // Tracks whether we've already started the "drag out" sequence so we don't
  // fire onStartOutgoingDrag / onClose more than once per gesture.
  const outgoingDragStartedRef = useRef(false);
  const activePageId = tabState.pages[activeShortcutPageIndex]?.id ?? "page-1";

  useEffect(() => {
    if (!isRenamingFolder) {
      setFolderTitleDraft(activeFolder.title);
    }
  }, [activeFolder.title, isRenamingFolder]);

  useEffect(() => {
    if (!isDeleteConfirmOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setIsDeleteConfirmOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isDeleteConfirmOpen]);

  const shortcutCount = activeFolder.shortcuts.length;
  const shortcutCountLabel = `${shortcutCount} ${shortcutCount === 1 ? "shortcut" : "shortcuts"}`;

  function saveFolderTitle() {
    const nextTitle = folderTitleDraft.trim();
    if (nextTitle && nextTitle !== activeFolder.title) {
      onRenameFolder(activeFolder.id, nextTitle);
    }
    setIsRenamingFolder(false);
  }

  const clearMoveTimer = useCallback(() => {
    if (moveTimerRef.current) {
      clearTimeout(moveTimerRef.current);
      moveTimerRef.current = null;
    }
  }, []);

  const clearDrag = useCallback(() => {
    clearMoveTimer();
    setDraggedShortcutId(null);
    setDropTargetId(null);
    setOverlayPos(null);
    setOverlayOffset({ x: 40, y: 40 });
    setInitialRects({});
    setOutgoingDragStarted(false);
    dragSourceRef.current = null;
    hoverIntentRef.current = null;
    outgoingDragStartedRef.current = false;
  }, [clearMoveTimer]);

  // Track pointer position while dragging to render a custom overlay tile
  useEffect(() => {
    if (!draggedShortcutId) {
      setOverlayPos(null);
      return;
    }
    const handleMove = (e: MouseEvent) => setOverlayPos({ x: e.clientX, y: e.clientY });
    const handleEnd = () => clearDrag();
    window.addEventListener("dragover", handleMove, true);
    window.addEventListener("dragend", handleEnd);
    window.addEventListener("drop", handleEnd);
    window.addEventListener("mouseup", handleEnd);
    window.addEventListener("pointerdown", handleEnd);
    window.addEventListener("blur", handleEnd);
    return () => {
      window.removeEventListener("dragover", handleMove, true);
      window.removeEventListener("dragend", handleEnd);
      window.removeEventListener("drop", handleEnd);
      window.removeEventListener("mouseup", handleEnd);
      window.removeEventListener("pointerdown", handleEnd);
      window.removeEventListener("blur", handleEnd);
    };
  }, [clearDrag, draggedShortcutId]);

  // Returns the topmost .quick-link tile on the main grid at a given viewport
  // point, bypassing the backdrop overlay (elementsFromPoint ignores z-index /
  // pointer-events for the purpose of returning all elements geometrically).
  const findGridTileBelow = useCallback((clientX: number, clientY: number): Element | null => {
    return (
      document
        .elementsFromPoint(clientX, clientY)
        .find(
          (el) =>
            el.classList.contains("quick-link") &&
            !el.classList.contains("folder-item") &&
            !el.closest(".folder-panel")
        ) ?? null
    );
  }, []);

  const updateOverlayPosition = useCallback((event: DragEvent<HTMLElement | HTMLDivElement>) => {
    setOverlayPos({ x: event.clientX, y: event.clientY });
  }, []);

  const handleDragStart = useCallback(
    (event: DragEvent<HTMLElement>, shortcut: { id: string }) => {
      const rect = event.currentTarget.getBoundingClientRect();
      const computed = folderGridRef.current ? window.getComputedStyle(folderGridRef.current) : null;
      const iconSize = computed?.getPropertyValue("--icon-size").trim() || "86px";
      const labelFontSize = computed?.getPropertyValue("--quick-link-label-font-size").trim() || "16px";
      const tileGap = computed?.getPropertyValue("--quick-link-tile-gap").trim() || "12px";
      setOverlayVars({
        "--icon-size": iconSize,
        "--quick-link-label-font-size": labelFontSize,
        "--quick-link-tile-gap": tileGap
      } as CSSProperties);
      setInitialRects(captureTileRects(folderGridRef.current, ".folder-item"));
      setOverlayOffset({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
      });
      updateOverlayPosition(event);
      setDraggedShortcutId(shortcut.id);
      dragSourceRef.current = {
        kind: "folder-child",
        shortcutId: shortcut.id,
        folderId: activeFolder.id,
        pageId: activePageId,
        index: activeFolder.childIds.indexOf(shortcut.id)
      };
    },
    [activeFolder.id, activeFolder.childIds, activePageId, updateOverlayPosition]
  );

  const getChildShift = useCallback(
    (shortcutId: string) => {
      if (!draggedShortcutId || !dropTargetId || shortcutId === draggedShortcutId) {
        return emptyShift;
      }

      const sourceIndex = activeFolder.childIds.indexOf(draggedShortcutId);
      const targetIndex = activeFolder.childIds.indexOf(dropTargetId);
      const tileIndex = activeFolder.childIds.indexOf(shortcutId);

      if (sourceIndex < 0 || targetIndex < 0 || tileIndex < 0 || sourceIndex === targetIndex) {
        return emptyShift;
      }

      let shift = 0;
      // Simulate the final order with FLIP-style offsets so siblings preview the reorder before drop commit.
      if (sourceIndex < targetIndex) {
        if (dropPosition === "right" && tileIndex > sourceIndex && tileIndex <= targetIndex) shift = -1;
        if (dropPosition === "left" && tileIndex > sourceIndex && tileIndex < targetIndex) shift = -1;
      } else if (sourceIndex > targetIndex) {
        if (dropPosition === "left" && tileIndex >= targetIndex && tileIndex < sourceIndex) shift = 1;
        if (dropPosition === "right" && tileIndex > targetIndex && tileIndex < sourceIndex) shift = 1;
      }

      if (shift === 0) {
        return emptyShift;
      }

      const targetShortcutId = activeFolder.childIds[tileIndex + shift];
      return getShiftBetweenRects(initialRects[shortcutId], initialRects[targetShortcutId]);
    },
    [activeFolder.childIds, draggedShortcutId, dropPosition, dropTargetId, initialRects]
  );

  // ── Within-folder reorder ─────────────────────────────────────────────────

  const handleDropOnChild = useCallback(
    (targetShortcutId: string, position: "left" | "right") => {
      const source = dragSourceRef.current;
      if (!source || source.kind !== "folder-child") return;

      const targetIndex = activeFolder.childIds.indexOf(targetShortcutId);
      const atIndex = computeDropIndex(source.index, targetIndex, position);
      const target: DropTarget = {
        kind: "folder-child",
        folderId: activeFolder.id,
        shortcutId: targetShortcutId,
        index: atIndex, // use computed index (accounts for source removal shift)
        zone: position === "left" ? "leading" : "trailing"
      };

      dispatchDropAction(createDropAction(source, target));
      clearDrag();
    },
    [activeFolder.id, activeFolder.childIds, dispatchDropAction, clearDrag]
  );

  const getChildDropPosition = (event: DragEvent<HTMLElement>): "left" | "right" => {
    const rect = (event.currentTarget as HTMLElement).closest(".folder-item")?.getBoundingClientRect();
    if (!rect) return "left";
    return getDropPosition(event.clientX, rect) === "right" ? "right" : "left";
  };

  const scheduleDropTarget = useCallback(
    (shortcutId: string, position: "left" | "right") => {
      const intentKey = `${shortcutId}:${position}`;
      if (hoverIntentRef.current === intentKey) {
        return;
      }

      hoverIntentRef.current = intentKey;
      clearMoveTimer();
      moveTimerRef.current = setTimeout(() => {
        setDropTargetId(shortcutId);
        setDropPosition(position);
        moveTimerRef.current = null;
      }, FOLDER_REORDER_DEBOUNCE_MS);
    },
    [clearMoveTimer]
  );

  // ── Backdrop drag handlers ────────────────────────────────────────────────

  /**
   * As soon as the cursor reaches the dimmed backdrop area (outside the folder
   * panel dialog), we immediately close the folder and hand off to ShortcutGrid
   * via outgoingDragSource, matching the drag session used by the Shortcut Grid Widget.
   *
   * The outgoingDragStartedRef guard ensures we call onClose / onStartOutgoingDrag
   * only once even though dragOver fires continuously.
   */
  const handleBackdropDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!draggedShortcutId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      updateOverlayPosition(event);

      if (!outgoingDragStartedRef.current) {
        outgoingDragStartedRef.current = true;
        setOutgoingDragStarted(true);
        const source: DragSource = {
          kind: "folder-child",
          shortcutId: draggedShortcutId,
          folderId: activeFolder.id,
          pageId: activePageId,
          index: activeFolder.childIds.indexOf(draggedShortcutId),
          initialPosition: { x: event.clientX, y: event.clientY }
        };
        onStartOutgoingDrag(source);
        onClose(); // Reveal the main grid so the user can drop precisely
      }
    },
    [draggedShortcutId, activeFolder.id, activeFolder.childIds, activePageId, onStartOutgoingDrag, onClose, updateOverlayPosition]
  );

  /**
   * Fallback: the user dropped while the backdrop was still mounted (React
   * re-render hadn't processed onClose yet).  We dispatch the correct action
   * using elementsFromPoint so we still get precise placement.
   */
  const handleBackdropDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      if (!draggedShortcutId) return;

      const tileEl = findGridTileBelow(event.clientX, event.clientY);
      const tileKey = tileEl?.getAttribute("data-tile-key") ?? null;
      const targetPageId = activePageId;
      const targetPage = tabState.pages[activeShortcutPageIndex];

      if (tileKey) {
        const tileId = tileKey.includes(":") ? tileKey.split(":").slice(1).join(":") : tileKey;
        const tile = tabState.tiles[tileId];
        const dropPos = tileEl ? getDropPosition(event.clientX, tileEl.getBoundingClientRect()) : "right";
        const tileIndex = targetPage?.tileIds.indexOf(tileId) ?? -1;
        const atIndex =
          dropPos === "right"
            ? tileIndex >= 0 ? tileIndex + 1 : (targetPage?.tileIds.length ?? 0)
            : tileIndex >= 0 ? tileIndex : 0;

        if (tile) {
          const action = createDropAction(
            {
              kind: "folder-child",
              shortcutId: draggedShortcutId,
              folderId: activeFolder.id,
              pageId: targetPageId,
              index: activeFolder.childIds.indexOf(draggedShortcutId)
            },
            {
              kind: "top-level-tile",
              tileKind: tile.kind,
              tileId,
              pageId: targetPageId,
              index: atIndex,
              zone: dropPos === "center" ? "center" : dropPos === "right" ? "trailing" : "leading"
            }
          );
          if (action.type !== "CANCEL") {
            dispatchDropAction(action);
          }
        }
      } else {
        dispatchDropAction({
          type: "PROMOTE",
          tileId: draggedShortcutId,
          fromFolderId: activeFolder.id,
          toPageId: targetPageId,
          toIndex: targetPage?.tileIds.length ?? 0
        });
      }

      // Only call onClose if the folder wasn't already closing
      if (!outgoingDragStartedRef.current) onClose();
      clearDrag();
    },
    [
      draggedShortcutId,
      activeFolder.childIds,
      activePageId,
      activeShortcutPageIndex,
      tabState,
      dispatchDropAction,
      onClose,
      clearDrag,
      findGridTileBelow
    ]
  );

  // Fires when cursor leaves the viewport entirely (goes to browser chrome).
  const handleBackdropDragLeave = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const related = event.relatedTarget as Node | null;
      // Ignore events caused by cursor moving between child elements
      if (related && (event.currentTarget as HTMLElement).contains(related)) return;

      if (!draggedShortcutId) return;
      if (outgoingDragStartedRef.current) return; // Already handled

      // Cursor left the viewport — set outgoing source and close
      outgoingDragStartedRef.current = true;
      setOutgoingDragStarted(true);
      onStartOutgoingDrag({
        kind: "folder-child",
        shortcutId: draggedShortcutId,
        folderId: activeFolder.id,
        pageId: activePageId,
        index: activeFolder.childIds.indexOf(draggedShortcutId),
        initialPosition: { x: event.clientX, y: event.clientY }
      });
      onClose();
    },
    [
      draggedShortcutId,
      activeFolder.id,
      activeFolder.childIds,
      activePageId,
      onStartOutgoingDrag,
      onClose
    ]
  );

  // ── Within-folder item drag handlers ─────────────────────────────────────

  const handleDragEnter = useCallback(
    (event: DragEvent<HTMLElement>, shortcutId: string) => {
      if (!draggedShortcutId || shortcutId === draggedShortcutId) return;
      event.preventDefault();
      updateOverlayPosition(event);
      scheduleDropTarget(shortcutId, getChildDropPosition(event));
    },
    [draggedShortcutId, scheduleDropTarget, updateOverlayPosition]
  );

  const handleDragLeave = useCallback(() => {}, []);

  const handleChildDrop = useCallback(
    (event: DragEvent<HTMLElement>, targetShortcutId: string) => {
      event.preventDefault();
      event.stopPropagation();
      if (!draggedShortcutId || targetShortcutId === draggedShortcutId) return;
      handleDropOnChild(targetShortcutId, getChildDropPosition(event));
    },
    [draggedShortcutId, handleDropOnChild]
  );

  const handleFolderGridDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!draggedShortcutId) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (dropTargetId && dropTargetId !== draggedShortcutId) {
        handleDropOnChild(dropTargetId, dropPosition);
        return;
      }

      clearDrag();
    },
    [clearDrag, draggedShortcutId, dropPosition, dropTargetId, handleDropOnChild]
  );

  return (
    <motion.div
      animate={{ opacity: 1 }}
      className={[
        "folder-backdrop",
        draggedShortcutId ? "folder-drop-target" : "",
        outgoingDragStarted ? "outgoing-closing" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      exit={{ opacity: 0, transition: { duration: Math.max(0.01, folderAnimMeta.closeMs / 1000), ease: "easeOut" } }}
      initial={{ opacity: 0 }}
      role="presentation"
      transition={{ duration: 0.18, ease: "easeOut" }}
      onDragOver={handleBackdropDragOver}
      onDragLeave={handleBackdropDragLeave}
      onDrop={handleBackdropDrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      {folderAnimation === "crt" ? (
        <div aria-hidden="true" className="folder-crt-beam" data-folder-phase={folderPhase} />
      ) : null}
      <section
        aria-labelledby="folder-panel-title"
        aria-modal="true"
        className={`folder-panel${folderAnimation === "crt" ? " is-crt" : ""}${outgoingDragStarted ? " outgoing-closing" : ""}`}
        data-folder-anim={folderAnimation}
        data-folder-phase={folderPhase}
        ref={folderPanelRef}
        role="dialog"
        style={panelStyle}
        onDragOver={(event) => {
          if (draggedShortcutId) {
            event.preventDefault();
            event.stopPropagation();
            updateOverlayPosition(event);
          }
        }}
        onDrop={(event) => {
          if (draggedShortcutId) {
            event.preventDefault();
            event.stopPropagation();
            if (dropTargetId && dropTargetId !== draggedShortcutId) {
              handleDropOnChild(dropTargetId, dropPosition);
            }
          }
        }}
      >
        <div className="folder-header">
          <div className="folder-header-leading">
            <span
              aria-hidden="true"
              className="folder-header-badge"
              style={{ backgroundColor: activeFolder.icon.background }}
            >
              <FolderGlyph size={18} strokeWidth={2.2} />
            </span>
            <div>
              {isRenamingFolder ? (
                <input
                  aria-label="Folder name"
                  autoFocus
                  className="folder-title-input"
                  id="folder-panel-title"
                  onBlur={saveFolderTitle}
                  onChange={(event) => setFolderTitleDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      saveFolderTitle();
                    }
                    if (event.key === "Escape") {
                      setFolderTitleDraft(activeFolder.title);
                      setIsRenamingFolder(false);
                    }
                  }}
                  value={folderTitleDraft}
                />
              ) : (
                <div className="folder-title-row">
                  <h1
                    id="folder-panel-title"
                    onDoubleClick={() => setIsRenamingFolder(true)}
                    title="Double-click to rename"
                  >
                    {activeFolder.title}
                  </h1>
                  <button
                    aria-label="Rename folder"
                    className="folder-rename-button"
                    onClick={() => setIsRenamingFolder(true)}
                    title="Rename folder"
                    type="button"
                  >
                    <Pencil size={14} strokeWidth={2.3} aria-hidden="true" />
                  </button>
                </div>
              )}
              <span>{activeFolder.shortcuts.length} {activeFolder.shortcuts.length === 1 ? "shortcut" : "shortcuts"}</span>
            </div>
          </div>
          <div className="folder-actions">
            <button
              aria-label="Delete folder"
              className="folder-icon-button folder-delete-button"
              onClick={() => setIsDeleteConfirmOpen(true)}
              title="Delete folder"
              type="button"
            >
              <Trash2 size={15} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <button
              aria-label="Close folder"
              className="folder-icon-button folder-close-button"
              onClick={onClose}
              title="Close"
              type="button"
            >
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="folder-grid" ref={folderGridRef} onDrop={handleFolderGridDrop}>
          {activeFolder.shortcuts.map((shortcut, index) => {
            const shift = getChildShift(shortcut.id);
            const tileStyle = {
              ...(shift.x !== 0 || shift.y !== 0 ? { transform: `translate(${shift.x}px, ${shift.y}px)` } : {}),
              animationDelay: `${Math.min(index * 16, 120)}ms`
            };

            return (
            <div
              className={[
                "quick-link",
                "folder-item",
                draggedShortcutId === shortcut.id ? "dragging-origin" : "",
                dropTargetId === shortcut.id ? (dropPosition === "left" ? "drop-leading" : "drop-trailing") : ""
              ]
                .filter(Boolean)
                .join(" ")}
              draggable={true}
              data-tile-key={shortcut.id}
              key={shortcut.id}
              onDragEnd={clearDrag}
              onDragStart={(event) => {
                handleDragStart(event, { id: shortcut.id });
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", shortcut.id);
                hideNativeDragImage(event.dataTransfer);
              }}
              onDragEnter={(event) => handleDragEnter(event, shortcut.id)}
              onDragLeave={handleDragLeave}
              onDragOver={(event) => {
                if (draggedShortcutId && shortcut.id !== draggedShortcutId) {
                  event.preventDefault();
                  updateOverlayPosition(event);
                  scheduleDropTarget(shortcut.id, getChildDropPosition(event));
                }
              }}
              onDrop={(event) => handleChildDrop(event, shortcut.id)}
              style={tileStyle}
            >
              <a
                className="quick-link-launch"
                href={shortcut.url}
                draggable={false}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                    return;
                  }

                  event.preventDefault();
                  openShortcutUrl(shortcut.url, tabState.canvas.widgets.shortcutGrid.settings.openInNewTab);
                }}
              >
                <ShortcutIcon shortcut={shortcut} />
                <span className="quick-link-title">{shortcut.title}</span>
              </a>
              <button
                className="quick-link-edit"
                type="button"
                aria-label={`Edit ${shortcut.title}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onEditShortcut(shortcut);
                }}
              >
                <Pencil aria-hidden="true" />
              </button>
            </div>
          );
          })}
        </div>
        <footer className="folder-panel-footer">
          Drag shortcuts to reorder, or drag outside to move back to the grid.
        </footer>
      </section>

      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {isDeleteConfirmOpen ? (
                <motion.div
                  animate={{ opacity: 1 }}
                  className="folder-confirm-backdrop"
                  exit={{ opacity: 0 }}
                  initial={{ opacity: 0 }}
                  key="folder-delete-confirm"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) {
                      setIsDeleteConfirmOpen(false);
                    }
                  }}
                  role="presentation"
                  transition={{ duration: 0.16, ease: "easeOut" }}
                >
                  <motion.section
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    aria-describedby="folder-confirm-desc"
                    aria-labelledby="folder-confirm-title"
                    aria-modal="true"
                    className="folder-confirm-modal"
                    exit={{ opacity: 0, scale: 0.94, y: 10 }}
                    initial={{ opacity: 0, scale: 0.92, y: 14 }}
                    onMouseDown={(event) => event.stopPropagation()}
                    role="alertdialog"
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <header className="folder-confirm-head">
                      <span
                        aria-hidden="true"
                        className="folder-confirm-icon"
                      >
                        <Trash2 size={18} strokeWidth={2.2} />
                      </span>
                      <div>
                        <h2 id="folder-confirm-title">Delete &ldquo;{activeFolder.title}&rdquo;?</h2>
                        <p id="folder-confirm-desc">
                          {shortcutCount > 0
                            ? `This folder contains ${shortcutCountLabel}. Choose whether to keep them on the main page or delete everything.`
                            : "This folder is empty and will be removed."}
                        </p>
                      </div>
                    </header>

                    <div className="folder-confirm-actions">
                      {shortcutCount > 0 ? (
                        <button
                          autoFocus
                          className="folder-confirm-btn primary"
                          onClick={() => {
                            setIsDeleteConfirmOpen(false);
                            onReleaseFolder(activeFolder.id);
                          }}
                          type="button"
                        >
                          <FolderOutput size={15} strokeWidth={2.2} aria-hidden="true" />
                          <span>Move shortcuts to main page</span>
                        </button>
                      ) : null}
                      <button
                        autoFocus={shortcutCount === 0}
                        className="folder-confirm-btn danger"
                        onClick={() => {
                          setIsDeleteConfirmOpen(false);
                          onDeleteFolder(activeFolder.id);
                        }}
                        type="button"
                      >
                        <Trash2 size={15} strokeWidth={2.2} aria-hidden="true" />
                        <span>
                          {shortcutCount > 0
                            ? `Delete folder & ${shortcutCountLabel}`
                            : "Delete folder"}
                        </span>
                      </button>
                      <button
                        className="folder-confirm-btn ghost"
                        onClick={() => setIsDeleteConfirmOpen(false)}
                        type="button"
                      >
                        Cancel
                      </button>
                    </div>
                  </motion.section>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}

      {/* Custom drag overlay portaled to document.body so viewport coordinates stay accurate */}
      {!outgoingDragStarted && draggedShortcutId && overlayPos && typeof document !== "undefined"
        ? (() => {
            const tile = tabState.tiles[draggedShortcutId];
            if (!tile || tile.kind !== "shortcut") return null;
            return createPortal(
              <div
                className="drag-overlay-tile"
                style={{
                  ...overlayVars,
                  position: "fixed",
                  left: overlayPos.x,
                  top: overlayPos.y,
                  pointerEvents: "none",
                  zIndex: 9999
                }}
              >
                <ShortcutIcon shortcut={tile} />
                <span className="quick-link-title">{tile.title}</span>
              </div>,
              document.body
            );
          })()
        : null}
    </motion.div>
  );
}
