import type { TargetAndTransition, Variants } from "motion/react";
import type { ShortcutPageAnimation } from "../../../domain/canvas";

export type PageAnimationOption = {
  id: ShortcutPageAnimation;
  label: string;
  description: string;
};

/**
 * Full page transition catalog combining SnapTab classics with every
 * ScrollEffect ported from Supernova launcher's PageTransformers.kt.
 */
export const shortcutPageAnimations: PageAnimationOption[] = [
  { id: "slide", label: "Simple (Parallax)", description: "Smooth swipe with subtle parallax lag" },
  { id: "cube", label: "Cube (3D)", description: "Rotating 3D convex cube turn" },
  { id: "cylinder", label: "Cylinder (3D)", description: "Curved 3D drum around the seam" },
  { id: "revolvingDoor", label: "Revolving Door", description: "3D door swing through viewer plane" },
  { id: "flip", label: "Flip (Horizontal)", description: "Card flip in place around center Y" },
  { id: "flipVertical", label: "Flip (Vertical)", description: "Card flip in place around center X" },
  { id: "tablet", label: "Tablet", description: "Gentle tilted 3D plane turn" },
  { id: "depth", label: "Depth", description: "Incoming page rises from behind" },
  { id: "stack", label: "Card Stack", description: "Incoming card glides over fading page" },
  { id: "zoom", label: "Zoom", description: "Scales down and fades between pages" },
  { id: "zoomFade", label: "Zoom Fade", description: "Soft zoom cross-dissolve" },
  { id: "inAndOut", label: "In and Out", description: "Dips back mid-turn and settles forward" },
  { id: "glass", label: "Glass", description: "Cross-fade with incoming scale settle" },
  { id: "wipe", label: "Wipe", description: "Clean vertical edge wipe reveal" },
  { id: "throw", label: "Throw", description: "Outgoing page tilts and flies away" },
  { id: "accordion", label: "Accordion", description: "Folds and unfolds from page edges" },
  { id: "wheel", label: "Wheel", description: "Curved arc swing across pages" },
  { id: "fade", label: "Fade", description: "Gentle cross-dissolve between pages" },
  { id: "none", label: "None", description: "Instant page switch" }
];

export const PAGE_TURN_SPRING = {
  type: "spring" as const,
  stiffness: 300,
  damping: 32,
  mass: 0.8
};

const PERSPECTIVE_ANIMATIONS = new Set<ShortcutPageAnimation>([
  "cube",
  "cylinder",
  "flip",
  "flipVertical",
  "tablet",
  "revolvingDoor"
]);

export function isPerspectiveAnimation(animation: ShortcutPageAnimation): boolean {
  return PERSPECTIVE_ANIMATIONS.has(animation);
}

const MIN_SCALE = 0.72;
const MIN_ALPHA = 0.35;
const SIMPLE_PARALLAX = 0.15;
const CARD_SHRINK = 0.06;
const TABLET_ANGLE = 20;
const IN_OUT_DEPTH = 0.3;
const GLASS_SCALE = 0.08;
const ZOOM_FADE_DEPTH = 0.25;
const THROW_HOLD = 0.5;
const THROW_LIFT = 0.7;
const THROW_ROTATION = 20;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Shared continuous CSS transform equivalent of Supernova's PageTransformers.kt.
 * In CSS every page starts at translateX(0), whereas Android ViewPager2 pre-translates
 * each page by `position * width` — adjustments are baked in below.
 */
export function computeScrubTransform(animation: ShortcutPageAnimation, pos: number): string {
  const abs = Math.abs(pos);
  switch (animation) {
    case "none":
      return "none";
    case "fade":
      return "translateX(0%)";
    case "slide": {
      const x = pos * 100 - pos * (1 - abs) * SIMPLE_PARALLAX * 200;
      return `translateX(${x.toFixed(3)}%)`;
    }
    case "zoom": {
      const scale = Math.max(MIN_SCALE, 1 - abs);
      return `translateX(${(pos * 100).toFixed(3)}%) scale(${scale.toFixed(4)})`;
    }
    case "zoomFade": {
      const scale = 1 - ZOOM_FADE_DEPTH * Math.min(1, abs);
      return `translateX(${(pos * 100).toFixed(3)}%) scale(${scale.toFixed(4)})`;
    }
    case "accordion": {
      const scaleX = Math.max(0.02, 1 - abs);
      return `translateX(${(pos * 100).toFixed(3)}%) scaleX(${scaleX.toFixed(4)})`;
    }
    case "flip":
      return `translateX(0%) rotateY(${(90 * pos).toFixed(2)}deg)`;
    case "flipVertical":
      return `translateX(0%) rotateX(${(-90 * pos).toFixed(2)}deg)`;
    case "depth": {
      if (pos <= 0) {
        return `translateX(${(pos * 100).toFixed(3)}%) scale(1)`;
      }
      const scale = MIN_SCALE + (1 - MIN_SCALE) * (1 - abs);
      return `translateX(0%) scale(${scale.toFixed(4)})`;
    }
    case "cube":
      return `translateX(${(pos * 100).toFixed(3)}%) rotateY(${(90 * pos).toFixed(2)}deg)`;
    case "cylinder": {
      const rotY = 58 * pos;
      const depthZ = Math.round(Math.sin(abs * Math.PI * 0.5) * 90);
      return `translateX(${(pos * 100).toFixed(3)}%) translateZ(-${depthZ}px) rotateY(${rotY.toFixed(2)}deg)`;
    }
    case "revolvingDoor":
      return `translateX(${(pos * 100).toFixed(3)}%) rotateY(${(-90 * pos).toFixed(2)}deg)`;
    case "stack": {
      if (pos <= 0) {
        const scale = Math.max(0.84, 1 + pos * CARD_SHRINK);
        return `translateX(0%) scale(${scale.toFixed(4)})`;
      }
      return `translateX(${(pos * 100).toFixed(3)}%) scale(1)`;
    }
    case "tablet":
      return `translateX(${(pos * 100).toFixed(3)}%) rotateY(${(-TABLET_ANGLE * pos).toFixed(2)}deg)`;
    case "inAndOut": {
      const f = Math.min(1, abs);
      const dip = 1 - Math.abs(1 - 2 * f);
      const scale = 1 - IN_OUT_DEPTH * dip;
      return `translateX(${(pos * 100).toFixed(3)}%) scale(${scale.toFixed(4)})`;
    }
    case "glass": {
      const scale = pos > 0 ? 1 + GLASS_SCALE * pos : 1;
      return `translateX(0%) scale(${scale.toFixed(4)})`;
    }
    case "wipe":
      return "translateX(0%)";
    case "throw": {
      if (pos <= 0) {
        const x = pos * 100 - pos * THROW_HOLD * 100;
        const y = pos * THROW_LIFT * 100;
        const rot = THROW_ROTATION * pos;
        return `translateX(${x.toFixed(3)}%) translateY(${y.toFixed(3)}%) rotateZ(${rot.toFixed(2)}deg)`;
      }
      return `translateX(${(pos * 100).toFixed(3)}%)`;
    }
    case "wheel":
      return `translateX(${(pos * 88).toFixed(3)}%) translateY(${(abs * 14).toFixed(3)}%) rotateZ(${(pos * 14).toFixed(2)}deg)`;
    default:
      return `translateX(${(pos * 100).toFixed(3)}%)`;
  }
}

export function computeScrubOrigin(animation: ShortcutPageAnimation, pos: number): string {
  if (animation === "wheel") return "50% 150%";
  if (animation === "cylinder" || animation === "cube" || animation === "revolvingDoor") {
    return pos < 0 ? "100% 50%" : "0% 50%";
  }
  if (animation === "accordion") {
    return pos < 0 ? "100% 50%" : "0% 50%";
  }
  return "50% 50%";
}

export function computeScrubOpacity(animation: ShortcutPageAnimation, pos: number): number {
  const abs = Math.abs(pos);
  if (animation === "none") return abs < 0.5 ? 1 : 0;
  if (abs >= 0.995) return 0;

  switch (animation) {
    case "flip":
    case "flipVertical":
      return abs > 0.5 ? 0 : 1;
    case "zoom":
    case "accordion":
      return clamp(1 - abs, MIN_ALPHA, 1);
    case "zoomFade":
    case "glass":
    case "fade":
      return clamp(1 - abs, 0, 1);
    case "depth":
      return pos <= 0 ? 1 : clamp(1 - pos, 0, 1);
    case "stack":
      return pos <= 0 ? clamp(1 + pos, 0, 1) : 1;
    case "throw":
      return pos <= 0 ? clamp(1 + pos, 0, 1) : 1;
    case "cylinder":
      return clamp(1 - abs * 0.42, 0, 1);
    case "cube":
    case "revolvingDoor":
      return clamp(1 - abs * 0.45, 0, 1);
    case "wheel":
      return clamp(1 - abs * 0.9, 0, 1);
    case "wipe":
    case "tablet":
    case "inAndOut":
    case "slide":
    default:
      return 1;
  }
}

export function computeScrubClipPath(animation: ShortcutPageAnimation, pos: number): string {
  if (animation !== "wipe") return "none";
  const abs = Math.abs(pos);
  if (abs >= 0.995) return "inset(0 100% 0 0)";
  if (pos < 0) {
    const rightInset = clamp(-pos * 100, 0, 100);
    return `inset(0 ${rightInset.toFixed(2)}% 0 0)`;
  }
  const leftInset = clamp(pos * 100, 0, 100);
  return `inset(0 0 0 ${leftInset.toFixed(2)}%)`;
}

export function computeScrubZIndex(animation: ShortcutPageAnimation, pos: number): number {
  if (animation === "stack" || animation === "glass") {
    return pos > 0 && pos < 1 ? 2 : 1;
  }
  if (animation === "depth") {
    return pos <= 0 ? 2 : 1;
  }
  if (animation === "throw") {
    return pos <= 0 ? 2 : 1;
  }
  return Math.round((1 - Math.min(1, Math.abs(pos))) * 10);
}

/**
 * Single-page trackpad/wheel gesture controller.
 * Fixes macOS trackpad inertia double-swiping while keeping rapid consecutive flicks crisp:
 *  1) clamping each swipe gesture strictly to [-1, +1] page from its starting page,
 *  2) swallowing monotonic inertia tails and lift-off bounce ticks after commit,
 *  3) detecting genuine ramping new flicks (relative to tail minimum) and direction reversals,
 *  4) committing swiftly at 0.45 progress or after 70ms idle with a critically-damped spring.
 */
export function createWheelPageSwipeController() {
  let gestureBase: number | null = null;
  let lastEventTime = 0;
  let lastAbsDelta = 0;
  let tailMinAbsDelta = 0;
  let lastSign = 0;
  let committed = false;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;

  function reset() {
    gestureBase = null;
    committed = false;
    lastAbsDelta = 0;
    tailMinAbsDelta = 0;
    lastSign = 0;
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
  }

  return {
    handle(
      deltaPx: number,
      sensitivity: number,
      getCurrent: () => number,
      setProgress: (value: number) => void,
      onCommit: (targetPageIndex: number, direction: 1 | -1) => void
    ) {
      const now = performance.now();
      const gap = now - lastEventTime;
      const absDelta = Math.abs(deltaPx);
      const sign = deltaPx >= 0 ? 1 : -1;

      const isPause = lastEventTime === 0 || gap > 140;
      const isStrongReversal = committed && sign !== lastSign && absDelta >= 10;
      const isNewFlickSpike =
        committed &&
        sign === lastSign &&
        absDelta >= 22 &&
        absDelta > tailMinAbsDelta * 2.6 &&
        absDelta > lastAbsDelta + 8;

      const isNewGesture = gestureBase === null || isPause || isStrongReversal || isNewFlickSpike;

      lastEventTime = now;
      lastAbsDelta = absDelta;

      if (isNewGesture) {
        if (settleTimer) {
          clearTimeout(settleTimer);
          settleTimer = null;
        }
        gestureBase = Math.round(getCurrent());
        committed = false;
        tailMinAbsDelta = absDelta;
        lastSign = sign;
      } else if (committed) {
        // Track decaying tail floor so a ramping new flick breaks out cleanly,
        // while monotonic macOS inertia and tiny lift-off bounces stay swallowed.
        if (sign === lastSign && absDelta < tailMinAbsDelta) {
          tailMinAbsDelta = absDelta;
        }
        return;
      } else {
        lastSign = sign;
      }

      const base = gestureBase ?? Math.round(getCurrent());
      const next = clamp(getCurrent() + deltaPx / sensitivity, base - 1, base + 1);
      setProgress(next);

      if (settleTimer) {
        clearTimeout(settleTimer);
      }

      const moved = next - base;
      const commitNow = () => {
        settleTimer = null;
        let target = Math.round(getCurrent());
        if (target === base && Math.abs(moved) > 0.16) {
          target = base + (moved > 0 ? 1 : -1);
        }
        target = clamp(target, base - 1, base + 1);
        committed = true;
        tailMinAbsDelta = absDelta;
        onCommit(target, target >= base ? 1 : -1);
      };

      if (Math.abs(moved) >= 0.45) {
        commitNow();
      } else {
        settleTimer = setTimeout(commitNow, 70);
      }
    },
    dispose() {
      reset();
    }
  };
}

export type PageTransitionCustom = {
  direction: 1 | -1;
  animation: ShortcutPageAnimation;
  instant: boolean;
  reducedMotion: boolean;
};

const springEase = [0.22, 1, 0.36, 1] as const;

const neutralPose: TargetAndTransition = {
  x: "0%",
  y: "0%",
  rotateY: 0,
  rotateX: 0,
  rotateZ: 0,
  scale: 1,
  scaleX: 1,
  opacity: 1
};

/** Fallback discrete variants (used for mini-preview and drag-session states). */
export const shortcutPageVariants: Variants = {
  initial: (custom: PageTransitionCustom): TargetAndTransition => {
    const { direction, animation, instant, reducedMotion } = custom;
    if (instant || animation === "none") {
      return { ...neutralPose, zIndex: 1 };
    }
    if (reducedMotion || animation === "fade") {
      return { ...neutralPose, opacity: 0, zIndex: 1 };
    }
    if (animation === "flipVertical") {
      return { ...neutralPose, rotateX: direction * -75, opacity: 0, zIndex: 2 };
    }
    if (animation === "flip") {
      return { ...neutralPose, rotateY: direction * 75, opacity: 0, zIndex: 2 };
    }
    if (animation === "cube" || animation === "revolvingDoor") {
      return {
        ...neutralPose,
        x: `${direction * 100}%`,
        rotateY: animation === "cube" ? direction * 68 : direction * -68,
        opacity: 0.55,
        transformOrigin: direction > 0 ? "0% 50%" : "100% 50%",
        zIndex: 2
      };
    }
    if (animation === "zoom" || animation === "zoomFade" || animation === "depth") {
      return { ...neutralPose, scale: 0.78, opacity: 0, zIndex: animation === "depth" ? 0 : 2 };
    }
    if (animation === "wheel") {
      return { ...neutralPose, x: `${direction * 88}%`, y: "14%", rotateZ: direction * 14, opacity: 0, transformOrigin: "50% 150%", zIndex: 1 };
    }
    if (animation === "accordion") {
      return { ...neutralPose, x: `${direction * 40}%`, scaleX: 0.15, opacity: 0.35, transformOrigin: direction > 0 ? "100% 50%" : "0% 50%", zIndex: 1 };
    }
    return { ...neutralPose, x: `${direction * 100}%`, opacity: 0.75, zIndex: 2 };
  },
  animate: (custom: PageTransitionCustom): TargetAndTransition => {
    const { animation, instant, reducedMotion } = custom;
    if (instant || animation === "none") {
      return { ...neutralPose, zIndex: 2, transition: { duration: 0 } };
    }
    if (reducedMotion || animation === "fade") {
      return { ...neutralPose, zIndex: 2, transition: { duration: 0.2, ease: "easeOut" } };
    }
    return {
      ...neutralPose,
      transformOrigin: animation === "wheel" ? "50% 150%" : "50% 50%",
      zIndex: 2,
      transition: { duration: 0.3, ease: springEase }
    };
  },
  exit: (custom: PageTransitionCustom): TargetAndTransition => {
    const { direction, animation, instant, reducedMotion } = custom;
    if (instant || animation === "none") {
      return { ...neutralPose, opacity: 0, zIndex: 0, transition: { duration: 0 } };
    }
    if (reducedMotion || animation === "fade") {
      return { ...neutralPose, opacity: 0, zIndex: 0, transition: { duration: 0.16, ease: "easeOut" } };
    }
    if (animation === "flipVertical") {
      return { ...neutralPose, rotateX: direction * 75, opacity: 0, zIndex: 1, transition: { duration: 0.28, ease: springEase } };
    }
    if (animation === "flip") {
      return { ...neutralPose, rotateY: direction * -75, opacity: 0, zIndex: 1, transition: { duration: 0.28, ease: springEase } };
    }
    if (animation === "throw") {
      return { ...neutralPose, x: `${direction * -30}%`, y: "-45%", rotateZ: direction * -18, opacity: 0, zIndex: 3, transition: { duration: 0.32, ease: springEase } };
    }
    return { ...neutralPose, x: `${direction * -100}%`, opacity: 0.3, zIndex: 0, transition: { duration: 0.28, ease: springEase } };
  }
};
