import { create } from "zustand";

type HydrationState = {
  hasHydrated: boolean;
  hydrationError: string | null;
  markHydrated: () => void;
  markHydrationError: (message: string) => void;
  resetHydration: () => void;
};

// Persisted store hydration status lives outside useTabStore so updating it never
// triggers another full chrome.storage write.
export const useHydrationStore = create<HydrationState>((set, get) => ({
  hasHydrated: false,
  hydrationError: null,
  markHydrated: () => {
    if (get().hasHydrated && get().hydrationError === null) {
      return;
    }

    set({ hasHydrated: true, hydrationError: null });
  },
  markHydrationError: (message) => {
    // A failed background rehydrate should not replace a UI that is already
    // showing usable state; only block when the initial load never succeeded.
    if (get().hasHydrated) {
      console.error("SnapTab could not refresh saved data.", message);
      return;
    }

    set({ hasHydrated: false, hydrationError: message });
  },
  resetHydration: () => {
    set({ hasHydrated: false, hydrationError: null });
  }
}));
