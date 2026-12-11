import { useEffect, useRef, type RefObject } from "react";

/**
 * Restores focus to the previously focused element when a dialog unmounts,
 * and moves focus inside the dialog if no descendant already holds focus.
 */
export function useDialogFocus<T extends HTMLElement>(containerRef: RefObject<T | null>) {
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const active = document.activeElement;
    previousFocusRef.current = active instanceof HTMLElement ? active : null;

    const container = containerRef.current;
    if (container && (!active || !container.contains(active))) {
      const focusTarget =
        container.querySelector<HTMLElement>("[autofocus], input:not([type='hidden']):not(:disabled), select:not(:disabled), button:not(:disabled)") ??
        container;
      if (focusTarget === container && !container.hasAttribute("tabindex")) {
        container.setAttribute("tabindex", "-1");
      }
      focusTarget.focus({ preventScroll: true });
    }

    return () => {
      const previous = previousFocusRef.current;
      if (previous && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [containerRef]);
}
