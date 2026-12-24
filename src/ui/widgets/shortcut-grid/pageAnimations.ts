import type { TargetAndTransition, Variants } from "motion/react";
import type { ShortcutPageAnimation } from "../../../domain/canvas";

export type PageAnimationOption = {
  id: ShortcutPageAnimation;
  label: string;
  description: string;
};

export const shortcutPageAnimations: PageAnimationOption[] = [
  { id: "slide", label: "Slide", description: "Clean horizontal launcher swipe" },
  { id: "cube", label: "Cube (3D)", description: "Rotating 3D perspective page turn" },
  { id: "cylinder", label: "Cylinder (3D)", description: "Continuous 3D drum — tiles curve behind the active page" },
  { id: "stack", label: "Card Stack", description: "Incoming page glides over receding depth" },
  { id: "wheel", label: "Wheel", description: "Curved arc swing across pages" },
  { id: "accordion", label: "Accordion", description: "Folds and unfolds from page edges" },
  { id: "fade", label: "Fade", description: "Gentle cross-dissolve between pages" },
  { id: "none", label: "None", description: "Instant page switch" }
];

export type PageTransitionCustom = {
  direction: 1 | -1;
  animation: ShortcutPageAnimation;
  instant: boolean;
  reducedMotion: boolean;
};

const springEase = [0.22, 1, 0.36, 1] as const;
const stackEase = [0.16, 1, 0.3, 1] as const;

const neutralPose: TargetAndTransition = {
  x: "0%",
  y: "0%",
  rotateY: 0,
  rotateZ: 0,
  scale: 1,
  scaleX: 1,
  opacity: 1
};

export const shortcutPageVariants: Variants = {
  initial: (custom: PageTransitionCustom): TargetAndTransition => {
    const { direction, animation, instant, reducedMotion } = custom;
    if (instant || animation === "none") {
      return { ...neutralPose, zIndex: 1 };
    }
    if (reducedMotion || animation === "fade") {
      return { ...neutralPose, opacity: 0, zIndex: 1 };
    }

    switch (animation) {
      case "cylinder":
        return {
          ...neutralPose,
          x: `${direction * 72}%`,
          rotateY: direction * 72,
          scale: 0.82,
          opacity: 0.25,
          transformOrigin: "50% 50%",
          zIndex: 0
        };
      case "cube":
        return {
          ...neutralPose,
          x: `${direction * 100}%`,
          rotateY: direction * 68,
          opacity: 0.55,
          transformOrigin: direction > 0 ? "0% 50%" : "100% 50%",
          zIndex: 2
        };
      case "stack":
        return {
          ...neutralPose,
          x: `${direction * 100}%`,
          opacity: 0.9,
          zIndex: 2
        };
      case "wheel":
        return {
          ...neutralPose,
          x: `${direction * 88}%`,
          y: "14%",
          rotateZ: direction * 14,
          opacity: 0,
          transformOrigin: "50% 150%",
          zIndex: 1
        };
      case "accordion":
        return {
          ...neutralPose,
          x: `${direction * 40}%`,
          scaleX: 0.2,
          opacity: 0.35,
          transformOrigin: direction > 0 ? "100% 50%" : "0% 50%",
          zIndex: 1
        };
      case "slide":
      default:
        return {
          ...neutralPose,
          x: `${direction * 100}%`,
          opacity: 0.55,
          zIndex: 1
        };
    }
  },

  animate: (custom: PageTransitionCustom): TargetAndTransition => {
    const { animation, instant, reducedMotion } = custom;
    if (instant || animation === "none") {
      return { ...neutralPose, zIndex: 2, transition: { duration: 0 } };
    }
    if (reducedMotion || animation === "fade") {
      return { ...neutralPose, zIndex: 2, transition: { duration: 0.18, ease: "easeOut" } };
    }

    const duration =
      animation === "cube" ? 0.34 : animation === "wheel" ? 0.32 : animation === "slide" ? 0.28 : 0.3;
    const ease = animation === "stack" ? stackEase : springEase;

    return {
      ...neutralPose,
      transformOrigin: animation === "wheel" ? "50% 150%" : "50% 50%",
      zIndex: 2,
      transition: { duration, ease }
    };
  },

  exit: (custom: PageTransitionCustom): TargetAndTransition => {
    const { direction, animation, instant, reducedMotion } = custom;
    if (instant || animation === "none") {
      return { ...neutralPose, opacity: 0, zIndex: 0, transition: { duration: 0 } };
    }
    if (reducedMotion || animation === "fade") {
      return { ...neutralPose, opacity: 0, zIndex: 0, transition: { duration: 0.14, ease: "easeOut" } };
    }

    switch (animation) {
      case "cylinder":
        return {
          ...neutralPose,
          x: `${direction * -72}%`,
          rotateY: direction * -72,
          scale: 0.82,
          opacity: 0.2,
          transformOrigin: "50% 50%",
          zIndex: 0,
          transition: { duration: 0.38, ease: springEase }
        };
      case "cube":
        return {
          ...neutralPose,
          x: `${direction * -100}%`,
          rotateY: direction * -68,
          opacity: 0.35,
          transformOrigin: direction > 0 ? "100% 50%" : "0% 50%",
          zIndex: 1,
          transition: { duration: 0.34, ease: springEase }
        };
      case "stack":
        return {
          ...neutralPose,
          x: `${direction * -18}%`,
          scale: 0.9,
          opacity: 0,
          zIndex: 0,
          transition: { duration: 0.28, ease: stackEase }
        };
      case "wheel":
        return {
          ...neutralPose,
          x: `${direction * -88}%`,
          y: "14%",
          rotateZ: direction * -14,
          opacity: 0,
          transformOrigin: "50% 150%",
          zIndex: 0,
          transition: { duration: 0.32, ease: springEase }
        };
      case "accordion":
        return {
          ...neutralPose,
          x: `${direction * -40}%`,
          scaleX: 0.2,
          opacity: 0.2,
          transformOrigin: direction > 0 ? "0% 50%" : "100% 50%",
          zIndex: 0,
          transition: { duration: 0.3, ease: springEase }
        };
      case "slide":
      default:
        return {
          ...neutralPose,
          x: `${direction * -100}%`,
          opacity: 0.4,
          zIndex: 0,
          transition: { duration: 0.28, ease: springEase }
        };
    }
  }
};
