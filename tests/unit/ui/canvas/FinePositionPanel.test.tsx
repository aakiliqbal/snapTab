// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanvasSurface } from "../../../../src/ui/canvas/CanvasSurface";
import { FinePositionPanel } from "../../../../src/ui/canvas/FinePositionPanel";
import { WidgetFrame } from "../../../../src/ui/widgets/WidgetFrame";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

describe("Canvas grid overlay and Smart Launcher Fine Positioning", () => {
  let root: ReturnType<typeof createRoot> | undefined;
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    if (root) {
      act(() => root?.unmount());
    }
    container?.remove();
    root = undefined;
    container = undefined;
  });

  function mount(element: React.ReactNode) {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root?.render(element);
    });
    return container;
  }

  const metrics = {
    columns: 24,
    rows: 14,
    width: 1440,
    height: 840,
    cellWidth: 60,
    cellHeight: 60
  };

  it("renders grid & sub-grid overlays in edit mode and drop preview with overlap state and guides", () => {
    const idleHost = mount(
      <CanvasSurface editMode={false} metrics={metrics}>
        <div />
      </CanvasSurface>
    );
    expect(idleHost.querySelector(".canvas-grid-overlay")).toBeNull();
    act(() => root?.unmount());
    container?.remove();

    const halfGridHost = mount(
      <CanvasSurface
        dropPreview={{
          widgetId: "weather",
          placement: { x: 4, y: 5, width: 6, height: 4, zIndex: 8 },
          step: 0.5,
          valid: false,
          guides: [
            { axis: "x", label: "Align", cellPosition: 4 },
            { axis: "y", label: "Middle", cellPosition: 7 }
          ]
        }}
        editMode={true}
        gridStep={0.5}
        metrics={metrics}
      >
        <div />
      </CanvasSurface>
    );

    const gridOverlay = halfGridHost.querySelector(".canvas-grid-overlay");
    expect(gridOverlay).not.toBeNull();
    expect(gridOverlay?.classList.contains("subgrid-half")).toBe(true);
    const preview = halfGridHost.querySelector(".canvas-drop-preview");
    expect(preview).not.toBeNull();
    expect(preview?.classList.contains("invalid")).toBe(true);
    expect(preview?.textContent).toContain("Overlaps widget");
    expect(halfGridHost.querySelectorAll(".canvas-alignment-guide")).toHaveLength(2);
    act(() => root?.unmount());
    container?.remove();

    const quarterGridHost = mount(
      <CanvasSurface editMode={true} gridStep={0.25} metrics={metrics}>
        <div />
      </CanvasSurface>
    );
    expect(quarterGridHost.querySelector(".canvas-grid-overlay")?.classList.contains("subgrid-quarter")).toBe(true);
  });

  it("wires Fine tune button, selection, and 0.25x sub-cell handle reshaping in WidgetFrame", () => {
    const onFinePosition = vi.fn();
    const onSelect = vi.fn();
    const onInteractionChange = vi.fn();
    const onMove = vi.fn();
    const onResize = vi.fn();

    const host = mount(
      <WidgetFrame
        editMode={true}
        enabled={true}
        isSelected={false}
        label="Weather Widget"
        metrics={metrics}
        onFinePosition={onFinePosition}
        onInteractionChange={onInteractionChange}
        onMove={onMove}
        onResize={onResize}
        onSelect={onSelect}
        placement={{ x: 2, y: 2, width: 1, height: 1, zIndex: 8 }}
        snapStep={0.25}
        widgetId="weather"
      >
        <div>Weather</div>
      </WidgetFrame>
    );

    const fineTuneButton = host.querySelector<HTMLButtonElement>('button[aria-label="Fine position Weather Widget"]');
    expect(fineTuneButton).not.toBeNull();
    act(() => fineTuneButton?.click());
    expect(onFinePosition).toHaveBeenCalledWith("weather");

    const article = host.querySelector<HTMLElement>('[data-widget-id="weather"]');
    expect(article).not.toBeNull();

    act(() => {
      article?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: 120, clientY: 120 }));
    });
    expect(onSelect).toHaveBeenCalledWith("weather");
    expect(onInteractionChange).toHaveBeenCalledWith({
      widgetId: "weather",
      placement: { x: 2, y: 2, width: 1, height: 1, zIndex: 8 },
      step: 0.25,
      kind: "move",
      clientX: 120
    });

    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 150, clientY: 135 }));
    });
    expect(onInteractionChange).toHaveBeenLastCalledWith({
      widgetId: "weather",
      placement: { x: 2.5, y: 2.25, width: 1, height: 1, zIndex: 8 },
      step: 0.25,
      kind: "move",
      clientX: 150
    });

    act(() => {
      window.dispatchEvent(new PointerEvent("pointerup", { clientX: 150, clientY: 135 }));
    });
    expect(onInteractionChange).toHaveBeenLastCalledWith(null);
    expect(onMove).toHaveBeenCalledWith({ x: 2.5, y: 2.25, width: 1, height: 1, zIndex: 8 });

    const eastHandle = host.querySelector<HTMLButtonElement>('[data-resize-direction="e"]');
    expect(eastHandle).not.toBeNull();
    act(() => {
      eastHandle?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: 180, clientY: 120 }));
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 150, clientY: 120 }));
      window.dispatchEvent(new PointerEvent("pointerup", { clientX: 150, clientY: 120 }));
    });
    expect(onResize).toHaveBeenCalledWith({ x: 2, y: 2, width: 0.5, height: 1, zIndex: 8 });
  });

  it("supports 1x, 0.5x, 0.25x precision selector, Move, Center, and Resize per edge in FinePositionPanel", () => {
    const onCenter = vi.fn();
    const onChangeGridStep = vi.fn();
    const onClose = vi.fn();
    const onNudge = vi.fn();
    const onOpenOptions = vi.fn();
    const onResetPlacement = vi.fn();
    const onResizeEdge = vi.fn();

    const host = mount(
      <FinePositionPanel
        grid={{ columns: 34, rows: 19 }}
        gridStep={0.25}
        label="Weather Widget"
        onCenter={onCenter}
        onChangeGridStep={onChangeGridStep}
        onClose={onClose}
        onNudge={onNudge}
        onOpenOptions={onOpenOptions}
        onResetPlacement={onResetPlacement}
        onResizeEdge={onResizeEdge}
        placement={{ x: 4, y: 8, width: 6, height: 4, zIndex: 8 }}
        resizeAxis="both"
        widgetId="weather"
      />
    );

    expect(host.textContent).toContain("X 4 · Y 8 · 6×4");

    const stepHalfButton = Array.from(host.querySelectorAll<HTMLButtonElement>(".fine-step-segmented button")).find(
      (btn) => btn.textContent === "0.5×"
    );
    expect(stepHalfButton).not.toBeUndefined();
    act(() => stepHalfButton?.click());
    expect(onChangeGridStep).toHaveBeenCalledWith(0.5);

    const moveRightButton = host.querySelector<HTMLButtonElement>('button[aria-label="Move right"]');
    act(() => moveRightButton?.click());
    expect(onNudge).toHaveBeenCalledWith("right");

    const centerHorizontalButton = host.querySelector<HTMLButtonElement>('button[title="Center horizontally"]');
    act(() => centerHorizontalButton?.click());
    expect(onCenter).toHaveBeenCalledWith("horizontal");

    const resizeTab = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((btn) =>
      btn.textContent?.includes("Resize")
    );
    expect(resizeTab).not.toBeUndefined();
    act(() => resizeTab?.click());

    expect(host.textContent).toContain("Shrink −0.25");
    expect(host.textContent).toContain("Expand +0.25");

    const leftEdgeButton = Array.from(host.querySelectorAll<HTMLButtonElement>(".fine-edge-pills button")).find((btn) =>
      btn.textContent === "Left"
    );
    expect(leftEdgeButton).not.toBeUndefined();
    act(() => leftEdgeButton?.click());

    const expandLeft = host.querySelector<HTMLButtonElement>('button[aria-label="Expand left edge"]');
    act(() => expandLeft?.click());
    expect(onResizeEdge).toHaveBeenCalledWith("left", -0.25);

    act(() => root?.unmount());
    container?.remove();

    const horizontalOnlyHost = mount(
      <FinePositionPanel
        grid={{ columns: 34, rows: 19 }}
        gridStep={0.5}
        label="Search Widget"
        onCenter={onCenter}
        onChangeGridStep={onChangeGridStep}
        onClose={onClose}
        onNudge={onNudge}
        onOpenOptions={onOpenOptions}
        onResetPlacement={onResetPlacement}
        onResizeEdge={onResizeEdge}
        placement={{ x: 11.5, y: 2, width: 11, height: 1, zIndex: 10 }}
        resizeAxis="horizontal"
        widgetId="search"
      />
    );

    const resizeTabSearch = Array.from(horizontalOnlyHost.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (btn) => btn.textContent?.includes("Resize")
    );
    act(() => resizeTabSearch?.click());
    const edgeLabels = Array.from(horizontalOnlyHost.querySelectorAll(".fine-edge-pills button")).map(
      (btn) => btn.textContent
    );
    expect(edgeLabels).toEqual(["Left", "Right"]);
  });
});
