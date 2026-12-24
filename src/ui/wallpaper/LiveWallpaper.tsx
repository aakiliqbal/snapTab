import { Component, lazy, Suspense, type ReactNode } from "react";
import {
  getLiveBackgroundMeta,
  resolveLiveBackgroundProps,
  type LiveBackgroundId
} from "./liveBackgrounds";

const Balatro = lazy(() => import("./backgrounds/Balatro"));
const Topography = lazy(() => import("./backgrounds/Topography"));
const GradientWaves = lazy(() => import("./backgrounds/GradientWaves"));
const AcidSquares = lazy(() => import("./backgrounds/AcidSquares"));

type LiveWallpaperConfig = {
  preset?: string;
  speed?: number;
  mouseInteraction?: boolean;
};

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

export function LiveWallpaper({
  id,
  config
}: {
  id: LiveBackgroundId;
  config?: LiveWallpaperConfig;
}) {
  const meta = getLiveBackgroundMeta(id);
  const props = resolveLiveBackgroundProps(id, config);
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
