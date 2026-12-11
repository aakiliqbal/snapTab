import { type CSSProperties, type ReactNode } from "react";
import type { CanvasAlignmentGuide, CanvasGrid, GridSnapStep, WidgetId, WidgetPlacement } from "../../domain/canvas";

type CanvasMetrics = CanvasGrid & {
  cellWidth: number;
  cellHeight: number;
};

export type CanvasDropPreview = {
  widgetId: WidgetId;
  placement: WidgetPlacement;
  step?: GridSnapStep;
  valid: boolean;
  guides: CanvasAlignmentGuide[];
};

type CanvasSurfaceProps = {
  children: ReactNode;
  dropPreview?: CanvasDropPreview | null;
  editMode: boolean;
  gridStep?: GridSnapStep;
  metrics: CanvasMetrics;
  onCanvasBackgroundClick?: () => void;
  onCanvasContextMenu?: (event: React.MouseEvent<HTMLElement>) => void;
};

function formatGridNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
}

export function CanvasSurface({
  children,
  dropPreview = null,
  editMode,
  gridStep = 1,
  metrics,
  onCanvasBackgroundClick,
  onCanvasContextMenu
}: CanvasSurfaceProps) {
  const effectiveGridStep = dropPreview?.step ?? gridStep;
  const subgridClass =
    effectiveGridStep === 0.25
      ? " subgrid-quarter"
      : effectiveGridStep === 0.5
        ? " subgrid-half"
        : "";
  const style = {
    "--canvas-columns": metrics.columns,
    "--canvas-rows": metrics.rows,
    "--canvas-cell-width": `${metrics.cellWidth}px`,
    "--canvas-cell-height": `${metrics.cellHeight}px`
  } as CSSProperties;

  return (
    <section
      className={`canvas-surface${editMode ? " editing" : ""}`}
      aria-label="Canvas"
      onClick={(event) => {
        if (editMode && event.target === event.currentTarget) {
          onCanvasBackgroundClick?.();
        }
      }}
      onContextMenu={onCanvasContextMenu}
      style={style}
    >
      {editMode ? <div aria-hidden="true" className={`canvas-grid-overlay${subgridClass}`} /> : null}

      {editMode && dropPreview ? (
        <>
          <div
            aria-hidden="true"
            className={`canvas-drop-preview${dropPreview.valid ? "" : " invalid"}`}
            style={{
              left: `${dropPreview.placement.x * metrics.cellWidth}px`,
              top: `${dropPreview.placement.y * metrics.cellHeight}px`,
              width: `${dropPreview.placement.width * metrics.cellWidth}px`,
              height: `${dropPreview.placement.height * metrics.cellHeight}px`
            }}
          >
            <span className="canvas-drop-readout">
              {dropPreview.valid
                ? `X ${formatGridNumber(dropPreview.placement.x)} · Y ${formatGridNumber(dropPreview.placement.y)} · ${formatGridNumber(dropPreview.placement.width)}×${formatGridNumber(dropPreview.placement.height)}`
                : "Overlaps widget"}
            </span>
          </div>

          {dropPreview.guides.map((guide, index) => (
            <div
              aria-hidden="true"
              className={`canvas-alignment-guide ${guide.axis === "x" ? "vertical" : "horizontal"}`}
              key={`${guide.axis}-${guide.label}-${index}`}
              style={
                guide.axis === "x"
                  ? { left: `${guide.cellPosition * metrics.cellWidth}px` }
                  : { top: `${guide.cellPosition * metrics.cellHeight}px` }
              }
            >
              <span>{guide.label}</span>
            </div>
          ))}
        </>
      ) : null}

      {children}
    </section>
  );
}
