import { useEffect } from "react";
import type { ResolvedTopLevelTile } from "../../../domain/tabOperations";

export type DragOverlayState = {
  tile: ResolvedTopLevelTile;
  x: number;
  y: number;
} | null;

export function useNativeDragOverlayPointer(
  dragOverlay: DragOverlayState,
  setDragOverlay: (overlay: DragOverlayState | ((current: DragOverlayState) => DragOverlayState)) => void
) {
  const isDragging = dragOverlay !== null;

  // Native drag emits pointer position through dragover; this hook isolates that browser-specific Adapter.
  useEffect(() => {
    if (!isDragging) return;

    const handleMove = (event: MouseEvent) => {
      setDragOverlay((current) => (current ? { ...current, x: event.clientX, y: event.clientY } : null));
    };

    const handleEnd = () => {
      setDragOverlay(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDragOverlay(null);
      }
    };

    window.addEventListener("dragover", handleMove, true);
    window.addEventListener("dragend", handleEnd);
    window.addEventListener("drop", handleEnd);
    window.addEventListener("mouseup", handleEnd);
    window.addEventListener("pointerdown", handleEnd);
    window.addEventListener("blur", handleEnd);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("dragover", handleMove, true);
      window.removeEventListener("dragend", handleEnd);
      window.removeEventListener("drop", handleEnd);
      window.removeEventListener("mouseup", handleEnd);
      window.removeEventListener("pointerdown", handleEnd);
      window.removeEventListener("blur", handleEnd);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDragging, setDragOverlay]);
}
