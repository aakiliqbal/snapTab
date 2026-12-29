import { useEffect, useState } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function readOsReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Reads the OS `prefers-reduced-motion` preference directly (independent of
 * Framer Motion's `<MotionConfig reducedMotion="always">`), so brief one-shot
 * page transitions and settings previews still work in Battery Saver mode
 * while always respecting the user's OS accessibility setting.
 */
export function useOsReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(readOsReducedMotion);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const media = window.matchMedia(REDUCED_MOTION_QUERY);
    setReduced(media.matches);
    const handleChange = (event: MediaQueryListEvent) => setReduced(event.matches);

    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", handleChange);
      return () => media.removeEventListener("change", handleChange);
    }

    media.addListener?.(handleChange);
    return () => media.removeListener?.(handleChange);
  }, []);

  return reduced;
}
