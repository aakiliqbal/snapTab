import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import type { LiveWallpaperConfig, LiveWallpaperQuality, PerformanceMode } from "../../domain/tabState";
import {
  getLiveBackgroundMeta,
  resolveLiveBackgroundProps,
  type LiveBackgroundId
} from "./liveBackgrounds";

const Balatro = lazy(() => import("./backgrounds/Balatro"));
const Topography = lazy(() => import("./backgrounds/Topography"));
const GradientWaves = lazy(() => import("./backgrounds/GradientWaves"));
const AcidSquares = lazy(() => import("./backgrounds/AcidSquares"));

type LiveWallpaperErrorBoundaryState = {
  failed: boolean;
};

class LiveWallpaperErrorBoundary extends Component<
  { fallbackBackground: string; children: ReactNode },
  LiveWallpaperErrorBoundaryState
> {
  state: LiveWallpaperErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): LiveWallpaperErrorBoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <div className="live-wallpaper-fallback" style={{ background: this.props.fallbackBackground }} />;
    }
    return this.props.children;
  }
}

const QUALITY_PIXEL_BUDGET: Record<Exclude<LiveWallpaperQuality, "auto">, number> = {
  low: 0.95e6,
  medium: 1.85e6,
  high: 5.5e6
};

function computeEffectiveDpr(quality: Exclude<LiveWallpaperQuality, "auto">): number {
  if (typeof window === "undefined") return 1;
  const nativeDpr = Math.min(window.devicePixelRatio || 1, 2);
  if (quality === "high") return nativeDpr;
  const area = Math.max(1, window.innerWidth * window.innerHeight);
  const budget = QUALITY_PIXEL_BUDGET[quality];
  const capped = Math.sqrt(budget / area);
  return Number(Math.min(nativeDpr, Math.max(0.65, capped)).toFixed(2));
}

export function LiveWallpaper({
  id,
  config,
  performanceMode = "balanced"
}: {
  id: LiveBackgroundId;
  config?: LiveWallpaperConfig;
  performanceMode?: PerformanceMode;
}) {
  const pauseWhenInactive = config?.pauseWhenInactive !== false;
  const [isHidden, setIsHidden] = useState(() => (typeof document !== "undefined" ? document.hidden : false));
  // Start as true so the intro animation always plays on New Tab open (the Chrome address bar holds initial focus,
  // making document.hasFocus() return false until the user clicks the page).
  const [isFocused, setIsFocused] = useState(true);
  const [viewportTick, setViewportTick] = useState(0);

  useEffect(() => {
    const onVisibility = () => setIsHidden(document.hidden);
    const onFocus = () => setIsFocused(true);
    const onBlur = () => setIsFocused(false);
    const onResize = () => setViewportTick((n) => n + 1);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  void viewportTick;
  const requestedQuality = config?.quality ?? "auto";
  const effectiveQuality: Exclude<LiveWallpaperQuality, "auto"> =
    requestedQuality === "auto"
      ? performanceMode === "saver"
        ? "low"
        : performanceMode === "quality"
          ? "high"
          : "medium"
      : requestedQuality;

  const effectiveDpr = computeEffectiveDpr(effectiveQuality);
  const effectiveMaxFps: 30 | 60 = config?.maxFps ?? (performanceMode === "saver" ? 30 : 60);
  const paused = isHidden || (pauseWhenInactive && !isFocused);

  const meta = getLiveBackgroundMeta(id);
  const baseProps = resolveLiveBackgroundProps(id, config);
  const props: Record<string, unknown> = {
    ...baseProps,
    maxFps: effectiveMaxFps,
    paused
  };

  if (id === "balatro") {
    props.maxDevicePixelRatio = effectiveDpr;
  } else {
    props.dpr = effectiveDpr;
  }
  if (id === "gradient-waves") {
    props.quality = effectiveQuality;
  } else if (id === "acid-squares") {
    props.detail = effectiveQuality;
  }

  const fallback = <div className="live-wallpaper-fallback" style={{ background: meta.fallbackBackground }} />;

  return (
    <div className="wallpaper-media live-wallpaper-host" style={{ background: meta.fallbackBackground }}>
      <LiveWallpaperErrorBoundary fallbackBackground={meta.fallbackBackground} key={id}>
        <Suspense fallback={fallback}>
          {id === "balatro" ? (
            <Balatro {...(props as Record<string, never>)} />
          ) : id === "topography" ? (
            <Topography {...(props as Record<string, never>)} />
          ) : id === "gradient-waves" ? (
            <GradientWaves {...(props as Record<string, never>)} />
          ) : (
            <AcidSquares {...(props as Record<string, never>)} />
          )}
        </Suspense>
      </LiveWallpaperErrorBoundary>
    </div>
  );
}
