import { useState } from "react";
import {
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Scaling,
  SlidersHorizontal,
  X
} from "lucide-react";
import { motion } from "motion/react";
import type {
  CanvasGrid,
  GridSnapStep,
  WidgetId,
  WidgetNudgeDirection,
  WidgetPlacement,
  WidgetResizeEdge
} from "../../domain/canvas";

const GRID_STEP_OPTIONS: readonly GridSnapStep[] = [1, 0.5, 0.25];

type FinePositionPanelProps = {
  grid: CanvasGrid;
  gridStep: GridSnapStep;
  label: string;
  onCenter: (axis: "horizontal" | "vertical") => void;
  onChangeGridStep: (step: GridSnapStep) => void;
  onClose: () => void;
  onNudge: (direction: WidgetNudgeDirection, stepOverride?: number) => void;
  onOpenOptions: (anchor: { x: number; y: number }) => void;
  onResetPlacement: () => void;
  onResizeEdge: (edge: WidgetResizeEdge, delta: number) => void;
  placement: WidgetPlacement;
  resizeAxis?: "both" | "horizontal";
  widgetId: WidgetId;
};

type FineMode = "move" | "resize";

function formatMetric(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
}

export function FinePositionPanel({
  grid,
  gridStep,
  label,
  onCenter,
  onChangeGridStep,
  onClose,
  onNudge,
  onOpenOptions,
  onResetPlacement,
  onResizeEdge,
  placement,
  resizeAxis = "both",
  widgetId
}: FinePositionPanelProps) {
  const [mode, setMode] = useState<FineMode>("move");
  const [selectedEdge, setSelectedEdge] = useState<WidgetResizeEdge>("right");
  const activeEdge: WidgetResizeEdge =
    resizeAxis === "horizontal" && (selectedEdge === "top" || selectedEdge === "bottom") ? "right" : selectedEdge;
  const step = gridStep;
  const edges: Array<{ id: WidgetResizeEdge; label: string }> =
    resizeAxis === "horizontal"
      ? [
          { id: "left", label: "Left" },
          { id: "right", label: "Right" }
        ]
      : [
          { id: "left", label: "Left" },
          { id: "top", label: "Top" },
          { id: "bottom", label: "Bottom" },
          { id: "right", label: "Right" }
        ];

  const isNearBottom = placement.y + placement.height > grid.rows * 0.68;

  return (
    <motion.aside
      animate={{ opacity: 1, y: 0, scale: 1 }}
      aria-label={`Fine positioning for ${label}`}
      className={`fine-position-dock${isNearBottom ? " dock-top" : ""}`}
      data-widget-id={widgetId}
      exit={{ opacity: 0, y: isNearBottom ? -10 : 10, scale: 0.97 }}
      initial={{ opacity: 0, y: isNearBottom ? -10 : 10, scale: 0.97 }}
      onPointerDown={(event) => event.stopPropagation()}
      role="region"
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="fine-position-header">
        <div className="fine-position-title">
          <strong>{label}</strong>
          <span className="fine-position-coords">
            X {formatMetric(placement.x)} · Y {formatMetric(placement.y)} · {formatMetric(placement.width)}×
            {formatMetric(placement.height)}
          </span>
        </div>

        <div className="fine-position-header-actions">
          <div aria-label="Grid step size" className="fine-step-segmented" role="group">
            {GRID_STEP_OPTIONS.map((stepOption) => (
              <button
                aria-pressed={gridStep === stepOption}
                className={gridStep === stepOption ? "active" : ""}
                key={stepOption}
                onClick={() => onChangeGridStep(stepOption)}
                title={`Set grid precision to ${stepOption}× cell`}
                type="button"
              >
                {stepOption}×
              </button>
            ))}
          </div>

          <button
            aria-label="Close fine positioning"
            className="fine-close-button"
            onClick={onClose}
            type="button"
          >
            <X size={15} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="fine-position-body">
        <div className="fine-mode-tabs" role="tablist" aria-label="Fine positioning mode">
          <button
            aria-selected={mode === "move"}
            className={mode === "move" ? "active" : ""}
            onClick={() => setMode("move")}
            role="tab"
            type="button"
          >
            <Move size={13} strokeWidth={2.3} aria-hidden="true" />
            <span>Move</span>
          </button>
          <button
            aria-selected={mode === "resize"}
            className={mode === "resize" ? "active" : ""}
            onClick={() => setMode("resize")}
            role="tab"
            type="button"
          >
            <Scaling size={13} strokeWidth={2.3} aria-hidden="true" />
            <span>Resize</span>
          </button>
        </div>

        {mode === "move" ? (
          <div className="fine-controls-row">
            <div className="fine-dpad" role="group" aria-label="Move widget">
              <button aria-label="Move left" onClick={() => onNudge("left")} type="button">
                <ArrowLeft size={15} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button aria-label="Move up" onClick={() => onNudge("up")} type="button">
                <ArrowUp size={15} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button aria-label="Move down" onClick={() => onNudge("down")} type="button">
                <ArrowDown size={15} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <button aria-label="Move right" onClick={() => onNudge("right")} type="button">
                <ArrowRight size={15} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>

            <div className="fine-align-group" role="group" aria-label="Center widget">
              <button onClick={() => onCenter("horizontal")} title="Center horizontally" type="button">
                <AlignHorizontalJustifyCenter size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>Center H</span>
              </button>
              <button onClick={() => onCenter("vertical")} title="Center vertically" type="button">
                <AlignVerticalJustifyCenter size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>Center V</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="fine-controls-row">
            <div className="fine-edge-pills" role="group" aria-label="Resize edge">
              {edges.map((edge) => (
                <button
                  aria-pressed={activeEdge === edge.id}
                  className={activeEdge === edge.id ? "active" : ""}
                  key={edge.id}
                  onClick={() => setSelectedEdge(edge.id)}
                  type="button"
                >
                  {edge.label}
                </button>
              ))}
            </div>

            <div className="fine-step-group" role="group" aria-label={`Adjust ${activeEdge} edge`}>
              <button
                aria-label={`Shrink ${activeEdge} edge`}
                onClick={() =>
                  onResizeEdge(activeEdge, activeEdge === "left" || activeEdge === "top" ? step : -step)
                }
                type="button"
              >
                <Minus size={14} strokeWidth={2.4} aria-hidden="true" />
                <span>Shrink −{formatMetric(step)}</span>
              </button>
              <button
                aria-label={`Expand ${activeEdge} edge`}
                onClick={() =>
                  onResizeEdge(activeEdge, activeEdge === "left" || activeEdge === "top" ? -step : step)
                }
                type="button"
              >
                <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
                <span>Expand +{formatMetric(step)}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="fine-position-footer">
        <span className="fine-position-hint">Arrows nudge {formatMetric(step)}× · Shift + Arrows 0.25×</span>
        <div className="fine-position-footer-actions">
          <button
            className="fine-footer-button"
            onClick={onResetPlacement}
            title="Reset widget placement"
            type="button"
          >
            <RotateCcw size={12} strokeWidth={2.3} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            className="fine-footer-button"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              onOpenOptions({ x: rect.left, y: rect.top - 12 });
            }}
            type="button"
          >
            <SlidersHorizontal size={12} strokeWidth={2.3} aria-hidden="true" />
            <span>Options</span>
          </button>
        </div>
      </div>
    </motion.aside>
  );
}
