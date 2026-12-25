import { useEffect, useState } from "react";
import { Check, Palette, Sparkles } from "lucide-react";
import type { DynamicWallpaperPalette } from "../wallpaper/wallpaperPalette";

const CURATED_WIDGET_COLORS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: "#0f172a", label: "Midnight" },
  { hex: "#1e293b", label: "Slate" },
  { hex: "#172554", label: "Navy" },
  { hex: "#1e1b4b", label: "Indigo" },
  { hex: "#3b0764", label: "Plum" },
  { hex: "#4a044e", label: "Berry" },
  { hex: "#064e3b", label: "Forest" },
  { hex: "#115e59", label: "Teal" },
  { hex: "#431407", label: "Ember" },
  { hex: "#27272a", label: "Graphite" },
  { hex: "#e2e8f0", label: "Frost" },
  { hex: "#f8fafc", label: "Pearl" }
];

type WidgetSettingsSectionProps = {
  changeWidgetColor: (color: string) => void;
  changeWidgetOpacity: (value: number) => void;
  dynamicPalette: DynamicWallpaperPalette | null;
  dynamicWidgetColor: boolean;
  toggleDynamicWidgetColor: (enabled: boolean) => void;
  widgetColor: string;
  widgetOpacity: number;
};

export function WidgetSettingsSection({
  changeWidgetColor,
  changeWidgetOpacity,
  dynamicPalette,
  dynamicWidgetColor,
  toggleDynamicWidgetColor,
  widgetColor,
  widgetOpacity
}: WidgetSettingsSectionProps) {
  const safeColor = /^#[0-9a-f]{6}$/i.test(widgetColor) ? widgetColor.toLowerCase() : "#0f172a";
  const [hexDraft, setHexDraft] = useState(safeColor.toUpperCase());

  useEffect(() => {
    setHexDraft(safeColor.toUpperCase());
  }, [safeColor]);

  function handleHexInput(raw: string) {
    const cleaned = raw.startsWith("#") ? raw : `#${raw}`;
    setHexDraft(cleaned.toUpperCase().slice(0, 7));
    if (/^#[0-9a-f]{6}$/i.test(cleaned)) {
      changeWidgetColor(cleaned);
    }
  }

  return (
    <section className="settings-group" id="settings-section-widgets" aria-labelledby="settings-widgets-title">
      <h2 id="settings-widgets-title">Widgets</h2>

      <label>
        <span className="wallpaper-slider-label">
          <span>Translucency</span>
          <output>{widgetOpacity}%</output>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={widgetOpacity}
          onChange={(event) => changeWidgetOpacity(Number(event.target.value))}
        />
      </label>

      <div className="widget-color-panel">
        <div className="widget-color-header">
          <span className="widget-color-title">Widget color</span>
          <div className="widget-color-mode-tabs" role="group" aria-label="Widget color mode">
            <button
              aria-pressed={!dynamicWidgetColor}
              className={!dynamicWidgetColor ? "active" : ""}
              onClick={() => toggleDynamicWidgetColor(false)}
              type="button"
            >
              <Palette size={12} aria-hidden="true" />
              <span>Custom</span>
            </button>
            <button
              aria-pressed={dynamicWidgetColor}
              className={dynamicWidgetColor ? "active" : ""}
              onClick={() => toggleDynamicWidgetColor(true)}
              type="button"
            >
              <Sparkles size={12} aria-hidden="true" />
              <span>Dynamic</span>
            </button>
          </div>
        </div>

        {dynamicWidgetColor ? (
          <div className="widget-dynamic-preview">
            <span
              className="widget-dynamic-swatch"
              aria-hidden="true"
              style={{
                background: dynamicPalette
                  ? `linear-gradient(135deg, ${dynamicPalette.surface} 18%, ${dynamicPalette.accent} 100%)`
                  : `linear-gradient(135deg, ${safeColor} 18%, var(--theme-accent, #7dd3fc) 100%)`
              }}
            />
            <div className="widget-dynamic-meta">
              <strong>{dynamicPalette ? dynamicPalette.sourceLabel : "Matching wallpaper..."}</strong>
              <span>
                {dynamicPalette
                  ? `${dynamicPalette.surface.toUpperCase()} · ${dynamicPalette.accent.toUpperCase()}`
                  : safeColor.toUpperCase()}
              </span>
            </div>
          </div>
        ) : (
          <div className="widget-color-picker-body">
            <div className="widget-color-swatches" role="group" aria-label="Widget color presets">
              {CURATED_WIDGET_COLORS.map((swatch) => {
                const active = swatch.hex.toLowerCase() === safeColor;
                const isLight = swatch.hex === "#e2e8f0" || swatch.hex === "#f8fafc";
                return (
                  <button
                    aria-label={`${swatch.label} (${swatch.hex})`}
                    aria-pressed={active}
                    className={`widget-color-swatch${active ? " active" : ""}`}
                    key={swatch.hex}
                    onClick={() => changeWidgetColor(swatch.hex)}
                    style={{ background: swatch.hex }}
                    title={swatch.label}
                    type="button"
                  >
                    {active ? (
                      <Check
                        size={13}
                        strokeWidth={3}
                        color={isLight ? "#0f172a" : "#ffffff"}
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="widget-hex-bar">
              <label className="widget-hex-swatch-trigger" title="Open fine color picker">
                <span style={{ background: safeColor }} aria-hidden="true" />
                <input
                  aria-label="Global widget color picker"
                  type="color"
                  value={safeColor}
                  onChange={(event) => changeWidgetColor(event.target.value)}
                />
              </label>
              <input
                aria-label="Global widget hex color"
                className="widget-hex-input"
                maxLength={7}
                onChange={(event) => handleHexInput(event.target.value)}
                onBlur={() => setHexDraft(safeColor.toUpperCase())}
                placeholder="#0F172A"
                spellCheck={false}
                value={hexDraft}
              />
              <span className="widget-hex-hint">Custom</span>
            </div>
          </div>
        )}
      </div>

      <p className="launcher-message">
        {dynamicWidgetColor
          ? "Adapts every widget's surface and gradient automatically when the wallpaper changes."
          : "Sets every widget's translucency and color now. You can adjust widgets individually afterward."}
      </p>
    </section>
  );
}
