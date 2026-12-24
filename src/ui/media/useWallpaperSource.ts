import type { TabState } from "../../domain/tabState";
import { useMediaAssetUrl } from "./useMediaAssetUrl";

export type WallpaperSource = {
  kind: "image" | "video";
  url: string;
};

export function useWallpaperSource(wallpaper: TabState["wallpaper"]): WallpaperSource | null {
  const isRemoteUrl =
    !wallpaper.mediaId &&
    Boolean(wallpaper.value) &&
    (wallpaper.type === "image" || wallpaper.type === "video");
  const fallback = wallpaper.type === "dataUrl" || isRemoteUrl ? wallpaper.value : null;
  const url = useMediaAssetUrl(wallpaper.mediaId, fallback);

  if (!url || wallpaper.type === "none" || wallpaper.type === "live") {
    return null;
  }

  return {
    kind: wallpaper.type === "video" ? "video" : "image",
    url
  };
}
