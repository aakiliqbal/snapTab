import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, X } from "lucide-react";
import { motion } from "motion/react";
import { useDialogFocus } from "../modals/useDialogFocus";
import {
  clampIconOffset,
  clampIconZoom,
  fillIconTransform,
  fitIconTransform,
  ICON_CROP_STAGE_SIZE,
  iconCropPlacement,
  nudgeIconTransform,
  zoomIconAtPoint,
  type IconCropTransform,
  type IconImageSize
} from "../../domain/iconCrop";
import { bakeIconCrop, isRemoteImageSource, loadImageSource, removeImageBackground } from "../../infrastructure/imageProcessing";
import { getThemePreset } from "../../domain/themes";
import { useTabStore } from "../../stores/useTabStore";

export type IconStudioResult = {
  imageDataUrl: string | null;
  background: string;
};

type IconStudioProps = {
  initialSource: string;
  initialEditable: boolean;
  initialBackground: string;
  initialRemoveBackground?: boolean;
  initialTrimAfterBackgroundRemoval?: boolean;
  initialZoom?: number;
  onApply: (result: IconStudioResult) => void;
  onClose: () => void;
};

const stage = ICON_CROP_STAGE_SIZE;
const minZoomPercent = 5;
const maxZoomPercent = 600;
const palette = [
  "transparent",
  "#ffffff",
  "#0f172a",
  "#4a4a4a",
  "#f5a623",
  "#e74c3c",
  "#7ed321",
  "#4a90e2",
  "#50e3c2",
  "#bd10e0",
  "#9013fe",
  "#417505"
];

export function IconStudio({
  initialSource,
  initialEditable,
  initialBackground,
  initialRemoveBackground = false,
  initialTrimAfterBackgroundRemoval = false,
  initialZoom = 1,
  onApply,
  onClose
}: IconStudioProps) {
  const [source] = useState(initialSource);
  const [editable] = useState(initialEditable);
  const [background, setBackground] = useState(initialBackground || "transparent");
  const [removeBackground, setRemoveBackground] = useState(Boolean(initialRemoveBackground && initialEditable));
  const [processedSource, setProcessedSource] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageSize, setImageSize] = useState<IconImageSize | null>(null);
  const [transform, setTransform] = useState<IconCropTransform>({
    zoom: clampIconZoom(initialZoom),
    x: 0,
    y: 0
  });
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const studioRef = useRef<HTMLElement | null>(null);
  const themeId = useTabStore((state) => state.themeId);
  const theme = getThemePreset(themeId);
  useDialogFocus(studioRef);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; origin: IconCropTransform } | null>(null);
  const previousSizeRef = useRef<IconImageSize | null>(null);

  const displaySource = removeBackground && processedSource ? processedSource : source;

  useEffect(() => {
    if (!removeBackground || !editable || processedSource) {
      return;
    }

    let cancelled = false;
    setProcessing(true);

    removeImageBackground(source, 1024, {
      tightenSquare: initialTrimAfterBackgroundRemoval,
      outputSize: 512
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setProcessedSource(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRemoveBackground(false);
          setError("Could not remove the background from this icon.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setProcessing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [editable, initialTrimAfterBackgroundRemoval, processedSource, removeBackground, source]);

  useEffect(() => {
    let cancelled = false;

    loadImageSource(displaySource)
      .then((nextImage) => {
        if (cancelled) {
          return;
        }

        const nextSize = { width: nextImage.naturalWidth, height: nextImage.naturalHeight };
        const previous = previousSizeRef.current;
        previousSizeRef.current = nextSize;
        setImage(nextImage);
        setImageSize(nextSize);
        setError(null);
        setTransform((current) => {
          // A background removal pass returns the same picture at another
          // resolution; keeping the transform avoids resetting the crop.
          const previousRatio = previous ? previous.width / previous.height : 0;
          const nextRatio = nextSize.width / nextSize.height;
          if (!previous || Math.abs(previousRatio - nextRatio) > 0.001) {
            return { zoom: clampIconZoom(initialZoom), x: 0, y: 0 };
          }

          return clampIconOffset(nextSize, current);
        });
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not read that image. Try a different file.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [displaySource]);

  useEffect(() => {
    const node = stageRef.current;
    if (!node || !imageSize || !editable) {
      return;
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 800 : 1;
      const delta = event.deltaY * unit;
      if (!delta || rect.width === 0) {
        return;
      }

      const amount = Math.sign(-delta) * Math.min(0.6, Math.max(0.02, Math.abs(delta) / 400));
      const point = {
        x: ((event.clientX - rect.left) / rect.width) * stage,
        y: ((event.clientY - rect.top) / rect.height) * stage
      };
      setTransform((current) => zoomIconAtPoint(imageSize, current, current.zoom * Math.exp(amount), point));
    };

    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [editable, imageSize]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Capture phase plus stopPropagation keeps the shortcut dialog below
        // open: Escape should only dismiss the studio.
        event.stopPropagation();
        event.preventDefault();
        onClose();
        return;
      }

      if (!imageSize || !editable) {
        return;
      }

      const target = event.target;
      if (target instanceof HTMLElement && target.matches("input, textarea, select")) {
        return;
      }

      const step = event.shiftKey ? 1 : 10;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step]
      };

      if (moves[event.key]) {
        event.preventDefault();
        setTransform((current) => nudgeIconTransform(imageSize, current, moves[event.key][0], moves[event.key][1]));
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        setTransform((current) => zoomIconAtPoint(imageSize, current, current.zoom * 1.1, { x: stage / 2, y: stage / 2 }));
      } else if (event.key === "-") {
        event.preventDefault();
        setTransform((current) => zoomIconAtPoint(imageSize, current, current.zoom / 1.1, { x: stage / 2, y: stage / 2 }));
      }
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [editable, imageSize, onClose]);

  const placement = imageSize ? iconCropPlacement(imageSize, transform, stage, stage) : null;
  const imageStyle: CSSProperties | undefined = placement
    ? {
        width: `${(placement.width / stage) * 100}%`,
        height: `${(placement.height / stage) * 100}%`,
        left: `${(placement.x / stage) * 100}%`,
        top: `${(placement.y / stage) * 100}%`
      }
    : undefined;
  const stageStyle: CSSProperties = background === "transparent" ? {} : { background };

  function stagePoint(clientX: number, clientY: number) {
    const node = stageRef.current;
    if (!node) {
      return { x: stage / 2, y: stage / 2 };
    }

    const rect = node.getBoundingClientRect();
    if (rect.width === 0) {
      return { x: stage / 2, y: stage / 2 };
    }

    return {
      x: ((clientX - rect.left) / rect.width) * stage,
      y: ((clientY - rect.top) / rect.height) * stage
    };
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!imageSize || !editable) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: transform
    };
    setIsDragging(true);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const node = stageRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !imageSize || !node) {
      return;
    }

    const rect = node.getBoundingClientRect();
    if (rect.width === 0) {
      return;
    }

    const scale = stage / rect.width;
    setTransform(
      clampIconOffset(imageSize, {
        zoom: drag.origin.zoom,
        x: drag.origin.x + (event.clientX - drag.startX) * scale,
        y: drag.origin.y + (event.clientY - drag.startY) * scale
      })
    );
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setIsDragging(false);
    }
  }

  function setZoomPercent(value: number) {
    if (!imageSize) {
      return;
    }

    setTransform((current) =>
      clampIconOffset(imageSize, { ...current, zoom: Math.min(maxZoomPercent, Math.max(minZoomPercent, value)) / 100 })
    );
  }

  function resetFit() {
    if (imageSize) {
      setTransform(fitIconTransform(imageSize));
    }
  }

  function resetFill() {
    setTransform(fillIconTransform());
  }

  function apply() {
    if (isSaving) {
      return;
    }

    if (!editable && isRemoteImageSource(source)) {
      onApply({ imageDataUrl: source, background });
      return;
    }

    if (!image || !imageSize) {
      setError("Choose an image first.");
      return;
    }

    try {
      setIsSaving(true);
      onApply({ imageDataUrl: bakeIconCrop(image, transform), background });
    } catch (errorValue) {
      setError(
        errorValue instanceof DOMException && errorValue.name === "SecurityError"
          ? "This site does not allow copying its icon. Download the image and upload the file instead."
          : "Could not prepare that icon. Try a different image."
      );
    } finally {
      setIsSaving(false);
    }
  }

  return createPortal(
    <motion.div
      animate={{ opacity: 1 }}
      className="icon-studio-backdrop"
      data-theme={theme.id}
      exit={{ opacity: 0 }}
      initial={{ opacity: 0 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
      style={theme.tokens as CSSProperties}
      transition={{ duration: 0.16, ease: "easeOut" }}
    >
      <motion.section
        animate={{ opacity: 1, scale: 1, y: 0 }}
        aria-label="Customize icon"
        aria-modal="true"
        className="icon-studio"
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        ref={studioRef}
        role="dialog"
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className="icon-studio-header">
          <div>
            <h2>Customize icon</h2>
            <p>Crop, zoom, and choose a background.</p>
          </div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close icon editor">
            <span>Close</span>
            <span className="modal-close-icon" aria-hidden="true">
              <X size={13} strokeWidth={2.5} />
            </span>
          </button>
        </header>

        <div className="icon-studio-workspace">
          <div
            className={`icon-studio-stage${isDragging ? " grabbing" : ""}${editable ? "" : " static"}`}
            ref={stageRef}
            style={stageStyle}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onDoubleClick={() => {
              if (editable) {
                resetFill();
              }
            }}
          >
            {image ? (
              <img
                alt=""
                draggable={false}
                src={displaySource}
                style={editable && imageStyle ? imageStyle : undefined}
                className={editable ? "" : "contained"}
              />
            ) : null}
            {processing ? <span className="icon-studio-processing">Preparing…</span> : null}
          </div>

          <div className="icon-studio-previews" aria-label="Icon preview">
            <figure>
              <span className="icon-studio-preview large" style={stageStyle}>
                {image ? (
                  <img
                    alt=""
                    src={displaySource}
                    style={editable && imageStyle ? imageStyle : undefined}
                    className={editable ? "" : "contained"}
                  />
                ) : null}
              </span>
              <figcaption>Tile</figcaption>
            </figure>
            <figure>
              <span className="icon-studio-preview small" style={stageStyle}>
                {image ? (
                  <img
                    alt=""
                    src={displaySource}
                    style={editable && imageStyle ? imageStyle : undefined}
                    className={editable ? "" : "contained"}
                  />
                ) : null}
              </span>
              <figcaption>Small</figcaption>
            </figure>
          </div>
        </div>

        {editable ? (
          <div className="icon-studio-controls-group">
            <div className="icon-studio-toolbar">
              <button type="button" className="secondary-button" onClick={resetFit}>
                Fit
              </button>
              <button type="button" className="secondary-button" onClick={resetFill}>
                Fill
              </button>
              <button
                type="button"
                className="icon-studio-step"
                aria-label="Zoom out"
                onClick={() => setZoomPercent(Math.round(transform.zoom * 100 / 1.25))}
              >
                <Minus size={14} strokeWidth={2.5} aria-hidden="true" />
              </button>
              <input
                aria-label="Zoom"
                type="range"
                min={minZoomPercent}
                max={maxZoomPercent}
                step={5}
                value={Math.round(transform.zoom * 100)}
                onChange={(event) => setZoomPercent(Number(event.target.value))}
              />
              <button
                type="button"
                className="icon-studio-step"
                aria-label="Zoom in"
                onClick={() => setZoomPercent(Math.round(transform.zoom * 100 * 1.25))}
              >
                <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
              </button>
              <span className="icon-studio-zoom-value" aria-live="polite">
                {Math.round(transform.zoom * 100)}%
              </span>
            </div>
            <p className="icon-studio-hint">Scroll to zoom at the cursor, drag to move, and use arrow keys to nudge.</p>
          </div>
        ) : (
          <p className="icon-studio-hint">
            This website restricts direct pixel editing, so its icon will be saved as-is. Upload your own image file to
            crop it.
          </p>
        )}

        <div className="icon-studio-colors">
          <span>Background</span>
          <div className="icon-studio-palette">
            {palette.map((color) => (
              <button
                key={color}
                type="button"
                className={`icon-studio-swatch${color === "transparent" ? " transparent" : ""}${
                  background === color ? " selected" : ""
                }`}
                style={color === "transparent" ? undefined : { backgroundColor: color }}
                aria-label={color === "transparent" ? "Transparent background" : `Background ${color}`}
                onClick={() => setBackground(color)}
              />
            ))}
            <input
              aria-label="Custom background color"
              type="color"
              value={background === "transparent" ? "#4a90e2" : background}
              onChange={(event) => setBackground(event.target.value)}
            />
          </div>
        </div>

        {editable ? (
          <label className="icon-studio-check">
            <input
              type="checkbox"
              checked={removeBackground}
              disabled={processing}
              onChange={(event) => setRemoveBackground(event.target.checked)}
            />
            <span>Remove the icon's flat background</span>
          </label>
        ) : null}

        {error ? <p className="launcher-message">{error}</p> : null}

        <div className="icon-studio-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary-button" onClick={apply} disabled={isSaving || processing || !image}>
            {isSaving ? "Saving…" : "Use icon"}
          </button>
        </div>
      </motion.section>
    </motion.div>,
    document.body
  );
}
