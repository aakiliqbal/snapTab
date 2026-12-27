import { BatteryCharging, Gauge, Sparkles } from "lucide-react";
import type { PerformanceMode } from "../../domain/tabState";

type PerformanceSettingsSectionProps = {
  changePerformanceMode: (mode: PerformanceMode) => void;
  performanceMode: PerformanceMode;
};

const MODES: ReadonlyArray<{
  id: PerformanceMode;
  label: string;
  description: string;
  icon: typeof Sparkles;
}> = [
  {
    id: "quality",
    label: "Quality",
    description: "Full Retina shaders, glass blur, and smooth animations.",
    icon: Sparkles
  },
  {
    id: "balanced",
    label: "Balanced",
    description: "Smart pixel budget on live wallpapers and lighter blur. Recommended.",
    icon: Gauge
  },
  {
    id: "saver",
    label: "Battery Saver",
    description: "Low-res 30 FPS wallpapers, no glass blur, minimal motion. Best for older laptops.",
    icon: BatteryCharging
  }
];

export function PerformanceSettingsSection({
  changePerformanceMode,
  performanceMode
}: PerformanceSettingsSectionProps) {
  return (
    <section
      aria-labelledby="performance-settings-title"
      className="settings-group"
      id="settings-section-performance"
    >
      <div className="settings-group-heading">
        <h2 id="performance-settings-title">Performance</h2>
        <p>Tune GPU, CPU, and battery usage across wallpapers, glass effects, and animations.</p>
      </div>

      <div aria-label="Performance mode" className="perf-mode-grid" role="radiogroup">
        {MODES.map((mode) => {
          const active = mode.id === performanceMode;
          const Icon = mode.icon;
          return (
            <button
              aria-checked={active}
              className={`perf-mode-card${active ? " active" : ""}`}
              key={mode.id}
              onClick={() => changePerformanceMode(mode.id)}
              role="radio"
              type="button"
            >
              <span className="perf-mode-head">
                <Icon size={15} aria-hidden="true" />
                <strong>{mode.label}</strong>
              </span>
              <span className="perf-mode-desc">{mode.description}</span>
            </button>
          );
        })}
      </div>
      <p className="launcher-message">
        Applies preset power settings to live wallpapers and installed widgets now. You can adjust them individually afterward.
      </p>
    </section>
  );
}
