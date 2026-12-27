import { useState, type FormEvent } from "react";
import type { LiveWallpaperConfig, LiveWallpaperQuality, PerformanceMode, TabState } from "../../domain/tabState";
import { useWallpaperSource } from "../media";
import {
  LIVE_BACKGROUNDS,
  getLiveBackgroundMeta,
  getLivePresetMeta,
  type LiveBackgroundId
} from "../wallpaper/liveBackgrounds";

type SourceTab = "live" | "upload" | "url";

type WallpaperSettingsSectionProps = {
  changeWallpaperSetting: (key: "dim" | "blur", value: number) => void;
  performanceMode: PerformanceMode;
  resetWallpaper: () => void;
  setLiveWallpaper: (id: LiveBackgroundId) => void;
  setWallpaperFromUrl: (url: string) => void;
  updateLiveWallpaperConfig: (patch: Partial<LiveWallpaperConfig>) => void;
  wallpaper: TabState["wallpaper"];
  uploadWallpaper: (file: File | null) => void;
  wallpaperMessage: string | null;
};

export function WallpaperSettingsSection({
  changeWallpaperSetting,
  performanceMode,
  resetWallpaper,
  setLiveWallpaper,
  setWallpaperFromUrl,
  updateLiveWallpaperConfig,
  wallpaper,
  uploadWallpaper,
  wallpaperMessage
}: WallpaperSettingsSectionProps) {
  const wallpaperSource = useWallpaperSource(wallpaper);
  const isRemoteUrl =
    !wallpaper.mediaId &&
    Boolean(wallpaper.value) &&
    (wallpaper.type === "image" || wallpaper.type === "video");
  const initialTab: SourceTab =
    wallpaper.type === "live" ? "live" : isRemoteUrl ? "url" : wallpaper.type === "none" ? "live" : "upload";

  const [sourceTab, setSourceTab] = useState<SourceTab>(initialTab);
  const [urlDraft, setUrlDraft] = useState(isRemoteUrl && wallpaper.value ? wallpaper.value : "");

  const activeLiveMeta = wallpaper.type === "live" ? getLiveBackgroundMeta(wallpaper.value) : null;
  const activePresetMeta = activeLiveMeta
    ? getLivePresetMeta(activeLiveMeta.id, wallpaper.liveConfig?.preset)
    : null;
  const speedMultiplier = wallpaper.liveConfig?.speed ?? 1;
  const mouseEnabled = wallpaper.liveConfig?.mouseInteraction !== false;
  const liveQuality: LiveWallpaperQuality =
    wallpaper.liveConfig?.quality && wallpaper.liveConfig.quality !== "auto"
      ? wallpaper.liveConfig.quality
      : performanceMode === "saver"
        ? "low"
        : performanceMode === "quality"
          ? "high"
          : "medium";
  const effectiveMaxFps: 30 | 60 = wallpaper.liveConfig?.maxFps ?? (performanceMode === "saver" ? 30 : 60);
  const pauseWhenInactive = wallpaper.liveConfig?.pauseWhenInactive !== false;

  function applyUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWallpaperFromUrl(urlDraft);
  }

  return (
    <section className="settings-group" id="settings-section-wallpaper">
      <h2>Wallpaper</h2>

      <div className="wallpaper-preview">
        <div
          className="wallpaper-preview-image"
          aria-hidden="true"
          style={activeLiveMeta ? { background: activeLiveMeta.preview } : undefined}
        >
          {activeLiveMeta ? (
            <span className="wallpaper-live-badge">
              {activeLiveMeta.name}
              {activePresetMeta ? ` · ${activePresetMeta.label}` : ""}
            </span>
          ) : wallpaperSource?.kind === "image" ? (
            <img src={wallpaperSource.url} alt="" />
          ) : wallpaperSource?.kind === "video" ? (
            <video src={wallpaperSource.url} autoPlay loop muted playsInline />
          ) : null}
        </div>
      </div>

      <div className="wallpaper-source-tabs" role="tablist" aria-label="Wallpaper source">
        {(
          [
            { id: "live", label: "Live" },
            { id: "upload", label: "Upload" },
            { id: "url", label: "URL" }
          ] as const
        ).map((tab) => (
          <button
            aria-selected={sourceTab === tab.id}
            className={sourceTab === tab.id ? "active" : ""}
            key={tab.id}
            onClick={() => setSourceTab(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {sourceTab === "live" ? (
        <div className="live-wallpaper-panel">
          <div className="live-wallpaper-grid" role="group" aria-label="Live backgrounds">
            {LIVE_BACKGROUNDS.map((bg) => {
              const active = wallpaper.type === "live" && wallpaper.value === bg.id;
              return (
                <button
                  aria-pressed={active}
                  className={`live-wallpaper-card${active ? " active" : ""}`}
                  key={bg.id}
                  onClick={() => setLiveWallpaper(bg.id)}
                  type="button"
                >
                  <span className="live-wallpaper-swatch" style={{ background: bg.preview }} />
                  <span className="live-wallpaper-meta">
                    <strong>{bg.name}</strong>
                    <small>{bg.description}</small>
                  </span>
                </button>
              );
            })}
          </div>

          {activeLiveMeta ? (
            <div className="live-preset-section">
              <div className="live-preset-header">
                <span>Preset</span>
                {speedMultiplier !== 1 || !mouseEnabled ? (
                  <button
                    className="live-preset-reset"
                    onClick={() =>
                      updateLiveWallpaperConfig({
                        preset: activeLiveMeta.defaultPresetId,
                        speed: 1,
                        mouseInteraction: true
                      })
                    }
                    type="button"
                  >
                    Reset
                  </button>
                ) : null}
              </div>

              <div className="live-preset-chips" role="group" aria-label={`${activeLiveMeta.name} presets`}>
                {activeLiveMeta.presets.map((preset) => {
                  const active = activePresetMeta?.id === preset.id;
                  return (
                    <button
                      aria-pressed={active}
                      className={`live-preset-chip${active ? " active" : ""}`}
                      key={preset.id}
                      onClick={() => updateLiveWallpaperConfig({ preset: preset.id })}
                      type="button"
                    >
                      <span className="live-preset-dot" style={{ background: preset.dot }} aria-hidden="true" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="live-tune-row">
                <label className="live-speed-control">
                  <span className="live-speed-label">
                    <span>Speed</span>
                    <output>{speedMultiplier.toFixed(1)}×</output>
                  </span>
                  <input
                    max="2"
                    min="0.2"
                    onChange={(event) => updateLiveWallpaperConfig({ speed: Number(event.target.value) })}
                    step="0.1"
                    type="range"
                    value={speedMultiplier}
                  />
                </label>

                <label className="live-mouse-toggle">
                  <span>Mouse reaction</span>
                  <input
                    checked={mouseEnabled}
                    onChange={(event) => updateLiveWallpaperConfig({ mouseInteraction: event.target.checked })}
                    type="checkbox"
                  />
                </label>
              </div>

              <div className="live-power-controls">
                <label className="live-power-select">
                  <span>Render quality</span>
                  <select
                    onChange={(event) =>
                      updateLiveWallpaperConfig({ quality: event.target.value as LiveWallpaperQuality })
                    }
                    value={liveQuality}
                  >
                    <option value="low">Low (best battery)</option>
                    <option value="medium">Medium (balanced)</option>
                    <option value="high">High (Retina)</option>
                  </select>
                </label>
                <label className="live-power-select">
                  <span>Frame rate</span>
                  <select
                    onChange={(event) =>
                      updateLiveWallpaperConfig({ maxFps: Number(event.target.value) as 30 | 60 })
                    }
                    value={effectiveMaxFps}
                  >
                    <option value={30}>30 FPS (saver)</option>
                    <option value={60}>60 FPS (smooth)</option>
                  </select>
                </label>
                <label className="live-mouse-toggle live-pause-toggle">
                  <span>Pause when unfocused</span>
                  <input
                    checked={pauseWhenInactive}
                    onChange={(event) => updateLiveWallpaperConfig({ pauseWhenInactive: event.target.checked })}
                    type="checkbox"
                  />
                </label>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {sourceTab === "upload" ? (
        <div className="wallpaper-tab-panel">
          <div className="settings-action-row">
            <label className="upload-button" aria-label="Upload wallpaper">
              Choose file
              <input
                accept="image/*,video/mp4,video/webm,video/ogg"
                type="file"
                onChange={(event) => {
                  uploadWallpaper(event.target.files?.[0] ?? null);
                  event.currentTarget.value = "";
                }}
              />
            </label>
          </div>
          <p className="launcher-message">
            Images (JPG, PNG, WebP, GIF) up to 4K. Videos (MP4, WebM, Ogg) up to 300 MB. Stored locally in browser storage.
          </p>
        </div>
      ) : null}

      {sourceTab === "url" ? (
        <div className="wallpaper-tab-panel">
          <form className="wallpaper-url-form" onSubmit={applyUrl}>
            <input
              aria-label="Wallpaper URL"
              onChange={(event) => setUrlDraft(event.target.value)}
              placeholder="https://example.com/wallpaper.mp4"
              type="url"
              value={urlDraft}
            />
            <button className="launcher-action" type="submit">
              Apply
            </button>
          </form>
          <p className="launcher-message">
            Paste a direct image or video URL (MP4, WebM, Ogg). Streams without using browser storage.
          </p>
        </div>
      ) : null}

      <div className="wallpaper-appearance-controls">
        <label>
          <span className="wallpaper-slider-label">
            <span>Dim</span>
            <output>{wallpaper.dim}%</output>
          </span>
          <input
            type="range"
            min="0"
            max="80"
            step="5"
            value={wallpaper.dim}
            onChange={(event) => changeWallpaperSetting("dim", Number(event.target.value))}
          />
        </label>
        <label>
          <span className="wallpaper-slider-label">
            <span>Blur</span>
            <output>{wallpaper.blur}px</output>
          </span>
          <input
            type="range"
            min="0"
            max="24"
            step="1"
            value={wallpaper.blur}
            onChange={(event) => changeWallpaperSetting("blur", Number(event.target.value))}
          />
        </label>
        <button className="launcher-action wallpaper-clear-btn" type="button" onClick={resetWallpaper}>
          Clear wallpaper
        </button>
      </div>

      {wallpaperMessage ? <p className="launcher-message">{wallpaperMessage}</p> : null}
    </section>
  );
}
