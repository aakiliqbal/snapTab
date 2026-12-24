import { afterEach, describe, expect, it, vi } from "vitest";
import {
  awaitPendingStorageWrite,
  createExtensionStateStorage,
  isSelfStorageWrite
} from "../../../src/infrastructure/extensionStorage";

function createStorage() {
  return createExtensionStateStorage({
    legacyStorageKey: "legacyState",
    getSchemaVersion: () => 2
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("extension storage reads", () => {
  it("rejects with Chrome's read error instead of leaving hydration pending", async () => {
    const runtime: { lastError?: { message: string } } = {};
    vi.stubGlobal("chrome", {
      runtime,
      storage: {
        local: {
          get: (_keys: string[], callback: (items: Record<string, unknown> | undefined) => void) => {
            runtime.lastError = { message: "read failed" };
            callback(undefined);
          }
        }
      }
    });

    await expect(createStorage().getItem("snapTabState")).rejects.toThrow("read failed");
  });

  it("rejects when Chrome returns no data", async () => {
    vi.stubGlobal("chrome", {
      runtime: {},
      storage: {
        local: {
          get: (_keys: string[], callback: (items: Record<string, unknown> | undefined) => void) => {
            callback(undefined);
          }
        }
      }
    });

    await expect(createStorage().getItem("snapTabState")).rejects.toThrow("no data");
  });

  it("returns the persisted Zustand value", async () => {
    const stored = JSON.stringify({ state: { schemaVersion: 2 }, version: 2 });
    vi.stubGlobal("chrome", {
      runtime: {},
      storage: {
        local: {
          get: (_keys: string[], callback: (items: Record<string, unknown> | undefined) => void) => {
            callback({ snapTabState: stored });
          }
        }
      }
    });

    await expect(createStorage().getItem("snapTabState")).resolves.toBe(stored);
  });
});

describe("extension storage writes", () => {
  it("records write errors so callers can surface quota failures", async () => {
    const runtime: { lastError?: { message: string } } = {};
    vi.stubGlobal("chrome", {
      runtime,
      storage: {
        local: {
          set: (_items: Record<string, unknown>, callback?: () => void) => {
            runtime.lastError = { message: "QUOTA_BYTES quota exceeded" };
            callback?.();
          }
        }
      }
    });

    await createStorage().setItem("snapTabState", "value");

    const error = await awaitPendingStorageWrite();
    expect(error).toBeInstanceOf(Error);
    expect(error?.message).toContain("quota exceeded");
  });

  it("clears the previous write error after a successful write", async () => {
    vi.stubGlobal("chrome", {
      runtime: {},
      storage: {
        local: {
          set: (_items: Record<string, unknown>, callback?: () => void) => {
            callback?.();
          }
        }
      }
    });

    await createStorage().setItem("snapTabState", "value");
    await expect(awaitPendingStorageWrite()).resolves.toBeNull();
  });

  it("identifies self-written storage values so tabs skip redundant rehydration", async () => {
    vi.stubGlobal("chrome", {
      runtime: {},
      storage: {
        local: {
          set: (_items: Record<string, unknown>, callback?: () => void) => {
            callback?.();
          }
        }
      }
    });

    await createStorage().setItem("snapTabState", "self-payload");
    expect(isSelfStorageWrite("snapTabState", "self-payload")).toBe(true);
    expect(isSelfStorageWrite("snapTabState", "other-tab-payload")).toBe(false);
    expect(isSelfStorageWrite("otherKey", "self-payload")).toBe(false);
  });
});
