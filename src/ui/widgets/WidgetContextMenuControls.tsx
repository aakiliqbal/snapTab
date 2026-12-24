import type { WidgetVisualSettings } from "../../domain/canvas";

type RangeRowProps = {
  label: string;
  max: number;
  min: number;
  step?: number;
  onChange: (value: number) => void;
  suffix: string;
  value: number;
};

export function RangeRow({ label, max, min, step = 1, onChange, suffix, value }: RangeRowProps) {
  return (
    <label className="context-range-row">
      <span>{label}</span>
      <input
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
        type="range"
        value={value}
      />
      <output>
        {value}
        {suffix}
      </output>
    </label>
  );
}

type WidgetVisualControlsProps = {
  onChange: (visual: WidgetVisualSettings) => void;
  visual: WidgetVisualSettings;
  expandedByDefault?: boolean;
};

export function WidgetVisualControls({
  onChange,
  visual,
  expandedByDefault = false
}: WidgetVisualControlsProps) {
  return (
    <>
      <RangeRow
        label="Translucence"
        max={100}
        min={0}
        onChange={(value) => onChange({ ...visual, backgroundOpacity: value })}
        suffix="%"
        value={visual.backgroundOpacity}
      />
      <details className="context-appearance-details" open={expandedByDefault}>
        <summary>Appearance</summary>
        <div className="context-appearance-grid">
          <label className="context-color-row">
            <span>Background</span>
            <input
              aria-label="Background colour"
              type="color"
              value={normalizeHexColor(visual.backgroundColor, "#0f172a")}
              onChange={(event) => onChange({ ...visual, backgroundColor: event.target.value, showBackground: true })}
            />
          </label>
          <label className="context-toggle-row">
            <span>Border</span>
            <input
              checked={visual.showBorder}
              onChange={(event) => onChange({ ...visual, showBorder: event.target.checked })}
              type="checkbox"
            />
          </label>
          {visual.showBorder ? (
            <>
              <label className="context-color-row">
                <span>Border colour</span>
                <input
                  aria-label="Border colour"
                  type="color"
                  value={normalizeHexColor(visual.borderColor, "#ffffff")}
                  onChange={(event) => onChange({ ...visual, borderColor: event.target.value })}
                />
              </label>
              <RangeRow
                label="Border opacity"
                max={100}
                min={0}
                onChange={(value) => onChange({ ...visual, borderOpacity: value })}
                suffix="%"
                value={visual.borderOpacity}
              />
            </>
          ) : null}
          <RangeRow
            label="Corner radius"
            max={40}
            min={0}
            onChange={(value) => onChange({ ...visual, radius: value })}
            suffix="px"
            value={visual.radius}
          />
          <RangeRow
            label="Shadow"
            max={60}
            min={0}
            onChange={(value) => onChange({ ...visual, shadow: value })}
            suffix=""
            value={visual.shadow}
          />
          <RangeRow
            label="Padding"
            max={40}
            min={0}
            onChange={(value) => onChange({ ...visual, padding: value })}
            suffix="px"
            value={visual.padding}
          />
        </div>
      </details>
    </>
  );
}

function normalizeHexColor(value: string, fallback: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}
