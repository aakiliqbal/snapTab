import type { TabState } from "../../domain/tabState";
import { useWallpaperSource } from "../media";

type WallpaperSettingsSectionProps = {
  changeWallpaperSetting: (key: "dim" | "blur", value: number) => void;
  resetWallpaper: () => void;
  wallpaper: TabState["wallpaper"];
  uploadWallpaper: (file: File | null) => void;
  wallpaperMessage: string | null;
};

export function WallpaperSettingsSection({
  changeWallpaperSetting,
  resetWallpaper,
  wallpaper,
  uploadWallpaper,
  wallpaperMessage
}: WallpaperSettingsSectionProps) {
  const wallpaperSource = useWallpaperSource(wallpaper);

  return (
    <section className="settings-group" id="settings-section-wallpaper">
      <h2>Wallpaper</h2>
      <div className="wallpaper-preview">
        <div className="wallpaper-preview-image" aria-hidden="true">
          {wallpaperSource?.kind === "image" ? (
            <img src={wallpaperSource.url} alt="" />
          ) : wallpaperSource?.kind === "video" ? (
            <video src={wallpaperSource.url} autoPlay loop muted playsInline />
          ) : null}
        </div>
      </div>
      <label>
        <span>Dim the wallpaper</span>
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
        <span>Blur</span>
        <input
          type="range"
          min="0"
          max="24"
          step="1"
          value={wallpaper.blur}
          onChange={(event) => changeWallpaperSetting("blur", Number(event.target.value))}
        />
      </label>
      <div className="settings-action-row">
        <label className="upload-button" aria-label="Upload wallpaper">
          Upload
          <input
            accept="image/*,video/mp4,video/webm,video/ogg"
            type="file"
            onChange={(event) => {
              uploadWallpaper(event.target.files?.[0] ?? null);
              event.currentTarget.value = "";
            }}
          />
        </label>
        <button className="launcher-action" type="button" onClick={resetWallpaper}>
          Reset
        </button>
      </div>
      <p className="launcher-message">
        Images (JPG, PNG, WebP, GIF) up to 4K. Videos (MP4, WebM, Ogg) up to 60 seconds.
      </p>
      {wallpaperMessage ? <p className="launcher-message">{wallpaperMessage}</p> : null}
    </section>
  );
}
