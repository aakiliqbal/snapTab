export type LiveBackgroundId =
  | "topography"
  | "balatro"
  | "gradient-waves"
  | "acid-squares";

export type LiveWallpaperPreset = {
  id: string;
  label: string;
  dot: string;
  props: Record<string, unknown>;
};

export type LiveBackgroundMeta = {
  id: LiveBackgroundId;
  name: string;
  description: string;
  preview: string;
  fallbackBackground: string;
  defaultPresetId: string;
  baseSpeed: number;
  baseProps: Record<string, unknown>;
  presets: readonly LiveWallpaperPreset[];
};

export const DEFAULT_LIVE_BACKGROUND_ID: LiveBackgroundId = "topography";

export const LIVE_BACKGROUNDS: readonly LiveBackgroundMeta[] = [
  {
    id: "topography",
    name: "Topography",
    description: "Glowing contour terrain",
    preview:
      "radial-gradient(circle at 50% 68%, rgba(79, 124, 255, 0.55), transparent 52%), repeating-radial-gradient(circle at 50% 85%, transparent 0 8px, rgba(125, 211, 252, 0.22) 8px 9.5px), linear-gradient(180deg, #050a14, #0d1d30)",
    fallbackBackground: "linear-gradient(180deg, #050a14, #0d1d30)",
    defaultPresetId: "ridgeline",
    baseSpeed: 0.25,
    baseProps: {
      color: "#4f7cff",
      lineCount: 22,
      lineWidth: 1.2,
      majorLines: true,
      elevation: 1,
      foreground: 0.2,
      scale: 1,
      detail: 0.35,
      tilt: 32,
      speed: 0.25,
      direction: "forward",
      morph: 0.2,
      glow: 0.6,
      depthOfField: 0.4,
      fog: 0.35,
      brightness: 1,
      hoverEffect: "lift",
      clickEffect: "pulse",
      markers: "none",
      glitch: 0
    },
    presets: [
      { id: "ridgeline", label: "Ridgeline", dot: "#4f7cff", props: {} },
      {
        id: "sonar",
        label: "Sonar",
        dot: "#2fe0c8",
        props: {
          color: "#2fe0c8",
          tilt: 24,
          lineCount: 26,
          glow: 1,
          depthOfField: 0.7,
          hoverEffect: "light",
          markers: "dots",
          glitch: 0.35
        }
      },
      {
        id: "ember",
        label: "Ember",
        dot: "#ff8a3d",
        props: {
          color: "#ff8a3d",
          lineCount: 32,
          elevation: 1.35,
          scale: 1.2,
          detail: 0.55,
          speed: 0.35,
          glow: 0.8
        }
      },
      {
        id: "atlas",
        label: "Atlas",
        dot: "#e2e8f0",
        props: {
          color: "#ffffff",
          tilt: 90,
          lineCount: 16,
          scale: 0.7,
          speed: 0.12,
          direction: "right",
          glow: 0.3,
          depthOfField: 0,
          hoverEffect: "trace",
          markers: "plus"
        }
      },
      {
        id: "alpenglow",
        label: "Alpenglow",
        dot: "#ff8fa3",
        props: {
          color: "#ff8fa3",
          elevation: 1.6,
          scale: 0.9,
          tilt: 24,
          lineCount: 24,
          fog: 0.5,
          clickEffect: "peak"
        }
      },
      {
        id: "dunes",
        label: "Dunes",
        dot: "#ffc46b",
        props: {
          color: "#ffc46b",
          elevation: 0.5,
          scale: 1.8,
          lineCount: 34,
          detail: 0.15,
          direction: "right",
          speed: 0.45,
          majorLines: false
        }
      },
      {
        id: "mono",
        label: "Mono",
        dot: "#a1a1aa",
        props: {
          color: "#d4d4d8",
          glow: 0.15,
          depthOfField: 0,
          majorLines: false,
          lineWidth: 1,
          brightness: 1.1
        }
      }
    ]
  },
  {
    id: "balatro",
    name: "Balatro",
    description: "Hypnotic swirling paint shader",
    preview:
      "radial-gradient(circle at 28% 36%, rgba(222, 68, 59, 0.78), transparent 46%), radial-gradient(circle at 74% 64%, rgba(0, 107, 180, 0.76), transparent 48%), linear-gradient(135deg, #162325, #0e1719)",
    fallbackBackground: "linear-gradient(135deg, #162325, #0e1719)",
    defaultPresetId: "classic",
    baseSpeed: 1,
    baseProps: {
      color1: "#DE443B",
      color2: "#006BB4",
      color3: "#162325",
      contrast: 3.5,
      lighting: 0.4,
      swirl: 0.25,
      speed: 1,
      rotationSpeed: 0,
      scale: 1,
      detail: 5,
      pixelSize: 1.5,
      crt: 0,
      mouseStrength: 1,
      clickSwirl: true
    },
    presets: [
      { id: "classic", label: "Classic", dot: "#DE443B", props: {} },
      {
        id: "felt",
        label: "Felt",
        dot: "#3BA55C",
        props: { color1: "#3BA55C", color2: "#E3B341", color3: "#0E2A1D", swirl: 0.35, lighting: 0.5 }
      },
      {
        id: "ember",
        label: "Ember",
        dot: "#FF7A2F",
        props: { color1: "#FF7A2F", color2: "#FFD166", color3: "#2A0F0A", scale: 1.4, speed: 0.7 }
      },
      {
        id: "vortex",
        label: "Vortex",
        dot: "#006BB4",
        props: { swirl: 0.8, rotationSpeed: -3, contrast: 2.5 }
      },
      {
        id: "ocean",
        label: "Ocean",
        dot: "#1FB6C9",
        props: { color1: "#1FB6C9", color2: "#0B4F8A", color3: "#04131F", lighting: 0.7, detail: 6 }
      },
      {
        id: "mono",
        label: "Mono",
        dot: "#D9D9DE",
        props: {
          color1: "#D9D9DE",
          color2: "#55555E",
          color3: "#0E0E12",
          pixelSize: 0,
          detail: 4,
          scale: 1.5,
          speed: 0.5
        }
      },
      { id: "arcade", label: "Arcade", dot: "#FACC15", props: { pixelSize: 4, crt: 1 } }
    ]
  },
  {
    id: "gradient-waves",
    name: "Gradient Waves",
    description: "Atmospheric flowing waves",
    preview:
      "radial-gradient(ellipse at 30% 42%, rgba(82, 39, 255, 0.7), transparent 55%), radial-gradient(ellipse at 72% 62%, rgba(255, 159, 252, 0.56), transparent 54%), linear-gradient(180deg, #090d1f, #111b36)",
    fallbackBackground: "linear-gradient(180deg, #090d1f, #111b36)",
    defaultPresetId: "dusk",
    baseSpeed: 0.4,
    baseProps: {
      horizonColor: "#5227FF",
      waveColor: "#FF9FFC",
      crestColor: "#FFFFFF",
      speed: 0.4,
      amplitude: 2.5,
      waveScale: 0.6,
      waveRatio: 0.9,
      swell: 35,
      turbulence: 20,
      tilt: 64,
      zoom: 1,
      height: 5.5,
      fogDepth: 15,
      relief: 1,
      lightAngle: 120,
      sheen: 0,
      brightness: 1,
      opacity: 1,
      grain: 0.2,
      quality: "medium",
      swellOnClick: true
    },
    presets: [
      { id: "dusk", label: "Dusk", dot: "#FF9FFC", props: {} },
      {
        id: "ocean",
        label: "Ocean",
        dot: "#38bdf8",
        props: {
          horizonColor: "#1e3a8a",
          waveColor: "#38bdf8",
          crestColor: "#e0f2fe",
          speed: 0.5,
          amplitude: 1.8,
          waveScale: 0.9,
          swell: 25,
          turbulence: 28,
          lightAngle: 150
        }
      },
      {
        id: "dune",
        label: "Dune",
        dot: "#fb923c",
        props: {
          horizonColor: "#7c2d12",
          waveColor: "#fb923c",
          crestColor: "#fef3c7",
          speed: 0.2,
          amplitude: 3.2,
          waveScale: 0.45,
          waveRatio: 0.6,
          swell: 40,
          turbulence: 12,
          lightAngle: 60
        }
      },
      {
        id: "silk",
        label: "Silk",
        dot: "#a1a1aa",
        props: {
          horizonColor: "#27272a",
          waveColor: "#a1a1aa",
          crestColor: "#ffffff",
          speed: 0.25,
          amplitude: 2.2,
          waveScale: 0.5,
          swell: 30,
          turbulence: 16,
          lightAngle: 130
        }
      },
      {
        id: "aurora",
        label: "Aurora",
        dot: "#34d399",
        props: {
          horizonColor: "#064e3b",
          waveColor: "#34d399",
          crestColor: "#d1fae5",
          speed: 0.35,
          amplitude: 2.6,
          waveScale: 0.7,
          swell: 38,
          turbulence: 24,
          fogDepth: 12,
          lightAngle: 170
        }
      }
    ]
  },
  {
    id: "acid-squares",
    name: "Acid Squares",
    description: "Glossy rippling 3D tiles",
    preview:
      "radial-gradient(circle at 30% 35%, rgba(255, 79, 184, 0.62), transparent 45%), radial-gradient(circle at 72% 68%, rgba(59, 107, 255, 0.54), transparent 46%), linear-gradient(135deg, #090d12, #111a1d)",
    fallbackBackground: "linear-gradient(135deg, #090d12, #111a1d)",
    defaultPresetId: "neon",
    baseSpeed: 0.6,
    baseProps: {
      accentColor: "#ff4fb8",
      secondaryColor: "#3b6bff",
      tileSize: 1,
      gap: 0.12,
      roundness: 0.25,
      softness: 0.5,
      bulge: 0.3,
      rotation: 35,
      gloss: 0.6,
      waves: 1,
      waveScale: 1,
      speed: 0.6,
      shape: "square",
      pulse: 1,
      pulseSpeed: 0.45,
      pulseSpacing: 1,
      pulseWidth: 1,
      pulseOrigin: "center",
      lighting: "split",
      brightness: 1,
      tilt: 0.7,
      zoom: 1,
      grain: 0.12,
      detail: "medium",
      pulseOnClick: true
    },
    presets: [
      { id: "neon", label: "Neon", dot: "#ff4fb8", props: {} },
      {
        id: "acid",
        label: "Acid",
        dot: "#c6ff3d",
        props: { accentColor: "#c6ff3d", secondaryColor: "#2b6cff", roundness: 0.12, softness: 0.35, gloss: 0.7 }
      },
      {
        id: "graphite",
        label: "Graphite",
        dot: "#8b93a7",
        props: {
          accentColor: "#ffffff",
          secondaryColor: "#8b93a7",
          lighting: "backlit",
          gloss: 0.95,
          bulge: 0,
          softness: 0.25,
          roundness: 0.12,
          gap: 0.08,
          tilt: 0.85,
          waves: 0.8
        }
      },
      {
        id: "pixel",
        label: "Pixel",
        dot: "#7cf7ff",
        props: {
          accentColor: "#7cf7ff",
          secondaryColor: "#8b5cf6",
          tilt: 0.05,
          tileSize: 0.45,
          gap: 0.16,
          roundness: 0.3,
          waves: 0.35,
          waveScale: 0.7,
          shape: "round",
          pulse: 1.4,
          pulseWidth: 0.7,
          rotation: 0
        }
      },
      {
        id: "cushion",
        label: "Cushion",
        dot: "#ffb38a",
        props: {
          accentColor: "#ffb38a",
          secondaryColor: "#9c7bff",
          lighting: "overhead",
          tileSize: 1.8,
          gap: 0.1,
          roundness: 0.65,
          softness: 1,
          bulge: 1,
          gloss: 0.3,
          speed: 0.35,
          waves: 0.7,
          waveScale: 1.6
        }
      },
      {
        id: "ember",
        label: "Ember",
        dot: "#ff7a1a",
        props: {
          accentColor: "#ff7a1a",
          secondaryColor: "#d61f45",
          waves: 1.25,
          waveScale: 0.8,
          tilt: 0.8,
          grain: 0.2,
          gloss: 0.55,
          rotation: 15
        }
      },
      {
        id: "glacier",
        label: "Glacier",
        dot: "#8ff3ff",
        props: {
          accentColor: "#8ff3ff",
          secondaryColor: "#3355ff",
          lighting: "overhead",
          rotation: 0,
          gap: 0.2,
          roundness: 0.2,
          pulseOrigin: "random",
          shape: "round",
          waves: 0.6
        }
      }
    ]
  }
];

const LIVE_BACKGROUND_IDS = new Set<string>(LIVE_BACKGROUNDS.map((bg) => bg.id));

export function isLiveBackgroundId(value: unknown): value is LiveBackgroundId {
  return typeof value === "string" && LIVE_BACKGROUND_IDS.has(value);
}

export function getLiveBackgroundMeta(id: string | null | undefined): LiveBackgroundMeta {
  return LIVE_BACKGROUNDS.find((bg) => bg.id === id) ?? LIVE_BACKGROUNDS[0];
}

export function getLivePresetMeta(
  id: string | null | undefined,
  presetId: string | null | undefined
): LiveWallpaperPreset {
  const meta = getLiveBackgroundMeta(id);
  return meta.presets.find((preset) => preset.id === presetId) ?? meta.presets[0];
}

export function resolveLiveBackgroundProps(
  id: LiveBackgroundId,
  config?: { preset?: string; speed?: number; mouseInteraction?: boolean }
): Record<string, unknown> {
  const meta = getLiveBackgroundMeta(id);
  const preset = getLivePresetMeta(id, config?.preset);
  const merged: Record<string, unknown> = {
    ...meta.baseProps,
    ...preset.props,
    intro: true
  };
  const speedMultiplier =
    typeof config?.speed === "number" && Number.isFinite(config.speed)
      ? Math.min(2.5, Math.max(0.2, config.speed))
      : 1;
  const presetSpeed = typeof merged.speed === "number" ? merged.speed : meta.baseSpeed;
  merged.speed = Number((presetSpeed * speedMultiplier).toFixed(3));
  merged.mouseInteraction = config?.mouseInteraction !== false;
  if (id === "balatro") {
    merged.clickSwirl = merged.mouseInteraction;
  } else if (id === "topography") {
    merged.clickEffect = merged.mouseInteraction ? (merged.clickEffect ?? "pulse") : "none";
  } else if (id === "gradient-waves") {
    merged.swellOnClick = merged.mouseInteraction;
  } else if (id === "acid-squares") {
    merged.pulseOnClick = merged.mouseInteraction;
  }
  return merged;
}
