import {
  getLiveBackgroundMeta,
  getLivePresetMeta,
  isLiveBackgroundId
} from "./liveBackgrounds";
import type { TabState } from "../../domain/tabState";

export type DynamicWallpaperPalette = {
  /** Base surface hex used for widget backgrounds. */
  surface: string;
  /** Vibrant accent hex used for the widget corner gradient. */
  accent: string;
  /** Short human-readable label for where the color came from. */
  sourceLabel: string;
};

function clampChannel(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function hexToRgb(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!match) return null;
  return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((channel) => clampChannel(channel).toString(16).padStart(2, "0"))
      .join("")
  );
}

/** Darken/soften a vibrant color so widget cards stay legible on top of it. */
function toneSurfaceFromAccent(hex: string, mixToward = "#0c1220", weight = 0.68): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(mixToward);
  if (!a || !b) return "#0f172a";
  return rgbToHex(
    a[0] * (1 - weight) + b[0] * weight,
    a[1] * (1 - weight) + b[1] * weight,
    a[2] * (1 - weight) + b[2] * weight
  );
}

export function getLiveWallpaperPalette(
  wallpaperId: string | null | undefined,
  presetId?: string | null
): DynamicWallpaperPalette {
  const meta = getLiveBackgroundMeta(wallpaperId);
  const preset = getLivePresetMeta(meta.id, presetId);
  const merged = { ...meta.baseProps, ...preset.props };

  let accent = preset.dot;
  let surfaceBase = "#0f172a";

  if (meta.id === "topography") {
    accent = typeof merged.color === "string" ? merged.color : preset.dot;
    surfaceBase = toneSurfaceFromAccent(accent, "#07101c", 0.72);
  } else if (meta.id === "balatro") {
    const c1 = typeof merged.color1 === "string" ? merged.color1 : preset.dot;
    const c2 = typeof merged.color2 === "string" ? merged.color2 : c1;
    const c3 = typeof merged.color3 === "string" ? merged.color3 : "#162325";
    accent = c1;
    surfaceBase = toneSurfaceFromAccent(c2, c3, 0.58);
  } else if (meta.id === "gradient-waves") {
    const horizon = typeof merged.horizonColor === "string" ? merged.horizonColor : "#1e1b4b";
    const wave = typeof merged.waveColor === "string" ? merged.waveColor : preset.dot;
    accent = wave;
    surfaceBase = toneSurfaceFromAccent(horizon, "#090d1f", 0.45);
  } else if (meta.id === "acid-squares") {
    const a1 = typeof merged.accentColor === "string" ? merged.accentColor : preset.dot;
    const a2 = typeof merged.secondaryColor === "string" ? merged.secondaryColor : a1;
    accent = a1;
    surfaceBase = toneSurfaceFromAccent(a2, "#090d12", 0.68);
  }

  return {
    surface: surfaceBase,
    accent: /^#[0-9a-f]{6}$/i.test(accent) ? accent.toLowerCase() : "#7dd3fc",
    sourceLabel: `${meta.name} · ${preset.label}`
  };
}

function sampleCanvasColors(
  source: HTMLImageElement | HTMLVideoElement
): { surface: string; accent: string } | null {
  try {
    const size = 24;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(source, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;

    let bestSat = -1;
    let bestR = 125;
    let bestG = 211;
    let bestB = 252;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 120) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      rSum += r;
      gSum += g;
      bSum += b;
      count += 1;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const l = (max + min) / 510;
      const sat = max === min ? 0 : (max - min) / (l > 0.5 ? 510 - max - min : max + min);
      // Prefer saturated mid-tone pixels for the corner gradient accent.
      const score = sat * (1 - Math.abs(l - 0.52) * 1.4);
      if (score > bestSat) {
        bestSat = score;
        bestR = r;
        bestG = g;
        bestB = b;
      }
    }

    if (count === 0) return null;
    const avgHex = rgbToHex(rSum / count, gSum / count, bSum / count);
    const accentHex = rgbToHex(bestR, bestG, bestB);
    return {
      surface: toneSurfaceFromAccent(avgHex, "#0b1120", 0.52),
      accent: accentHex
    };
  } catch {
    // Tainted cross-origin media cannot be read back — caller uses fallback.
    return null;
  }
}

export async function extractWallpaperPalette(
  wallpaper: TabState["wallpaper"],
  mediaUrl: string | null,
  fallbackAccent = "#7dd3fc"
): Promise<DynamicWallpaperPalette> {
  if (wallpaper.type === "live" && isLiveBackgroundId(wallpaper.value)) {
    return getLiveWallpaperPalette(wallpaper.value, wallpaper.liveConfig?.preset);
  }

  if (mediaUrl && (wallpaper.type === "image" || wallpaper.type === "dataUrl")) {
    const sampled = await new Promise<{ surface: string; accent: string } | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      const finish = (value: { surface: string; accent: string } | null) => {
        img.onload = null;
        img.onerror = null;
        resolve(value);
      };
      img.onload = () => finish(sampleCanvasColors(img));
      img.onerror = () => finish(null);
      img.src = mediaUrl;
    });

    if (sampled) {
      return { ...sampled, sourceLabel: "Sampled from wallpaper" };
    }
  }

  if (mediaUrl && wallpaper.type === "video") {
    const sampled = await new Promise<{ surface: string; accent: string } | null>((resolve) => {
      const video = document.createElement("video");
      video.crossOrigin = "anonymous";
      video.muted = true;
      video.playsInline = true;
      const timer = window.setTimeout(() => resolve(null), 2500);
      const cleanup = () => {
        window.clearTimeout(timer);
        video.onloadeddata = null;
        video.onerror = null;
        video.removeAttribute("src");
        video.load();
      };
      video.onloadeddata = () => {
        const result = sampleCanvasColors(video);
        cleanup();
        resolve(result);
      };
      video.onerror = () => {
        cleanup();
        resolve(null);
      };
      video.src = mediaUrl;
    });

    if (sampled) {
      return { ...sampled, sourceLabel: "Sampled from video frame" };
    }
  }

  return {
    surface: toneSurfaceFromAccent(fallbackAccent, "#0f172a", 0.72),
    accent: fallbackAccent,
    sourceLabel: "Theme fallback"
  };
}
