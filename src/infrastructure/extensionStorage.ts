import type { StateStorage } from "zustand/middleware";

type ExtensionStateStorageOptions = {
  legacyStorageKey: string;
  getSchemaVersion: (value: Record<string, unknown>) => number;
};

const readTimeoutMs = 10_000;

let pendingWrite: Promise<void> = Promise.resolve();
let lastWriteError: Error | null = null;
const lastWrittenByKey = new Map<string, string>();

export function isSelfStorageWrite(key: string, newValue: unknown): boolean {
  return typeof newValue === "string" && lastWrittenByKey.get(key) === newValue;
}

export function createExtensionStateStorage({ legacyStorageKey, getSchemaVersion }: ExtensionStateStorageOptions): StateStorage {
  return {
    getItem: async (key) => {
      const chromeLocal = getChromeLocalStorage();

      if (chromeLocal) {
        return new Promise((resolve, reject) => {
          let settled = false;
          let timeout: ReturnType<typeof setTimeout>;

          const finish = (action: () => void) => {
            if (settled) {
              return;
            }

            settled = true;
            clearTimeout(timeout);
            action();
          };

          timeout = setTimeout(() => {
            finish(() => reject(new Error("Reading SnapTab data timed out. Try reloading the page.")));
          }, readTimeoutMs);

          try {
            chromeLocal.get([key, legacyStorageKey], (items) => {
              const error = getChromeRuntime()?.lastError;
              if (error) {
                finish(() => reject(new Error(error.message ?? "Chrome storage read failed")));
                return;
              }

              if (!items || typeof items !== "object") {
                finish(() => reject(new Error("Chrome storage returned no data.")));
                return;
              }

              try {
                const value = items[key] ?? items[legacyStorageKey];
                if (!value) {
                  finish(() => resolve(null));
                  return;
                }

                const parsed = typeof value === "string" ? parseStorageValue(value) : toRecord(value);
                if (isZustandStorageValue(parsed)) {
                  finish(() => resolve(JSON.stringify(parsed)));
                  return;
                }

                finish(() => resolve(JSON.stringify({ state: parsed, version: getSchemaVersion(parsed) })));
              } catch (error) {
                finish(() => reject(toError(error, "Chrome storage read failed")));
              }
            });
          } catch (error) {
            finish(() => reject(toError(error, "Chrome storage read failed")));
          }
        });
      }

      const value = window.localStorage.getItem(key) ?? window.localStorage.getItem(legacyStorageKey);
      if (!value) {
        return null;
      }

      const parsed = parseStorageValue(value);
      return JSON.stringify(isZustandStorageValue(parsed) ? parsed : { state: parsed, version: getSchemaVersion(parsed) });
    },
    setItem: async (key, value) => {
      const chromeLocal = getChromeLocalStorage();

      lastWrittenByKey.set(key, value);

      if (chromeLocal) {
        const write = new Promise<void>((resolve, reject) => {
          try {
            chromeLocal.set({ [key]: value }, () => {
              const error = getChromeRuntime()?.lastError;
              if (error) {
                lastWrittenByKey.delete(key);
                reject(new Error(error.message ?? "Chrome storage write failed"));
                return;
              }

              resolve();
            });
          } catch (error) {
            lastWrittenByKey.delete(key);
            reject(toError(error, "Chrome storage write failed"));
          }
        });

        // Zustand persist does not await setItem(), so an unhandled rejection here would
        // be invisible to the UI. Track the error and let callers await it instead.
        await trackWrite(write);
        return;
      }

      await trackWrite(
        Promise.resolve().then(() => {
          window.localStorage.setItem(key, value);
        })
      );
    },
    removeItem: async (key) => {
      const chromeLocal = getChromeLocalStorage();

      const remove = chromeLocal?.remove;
      if (remove) {
        await new Promise<void>((resolve, reject) => {
          remove([key], () => {
            const error = getChromeRuntime()?.lastError;
            if (error) {
              reject(new Error(error.message ?? "Chrome storage remove failed"));
              return;
            }

            resolve();
          });
        });
        return;
      }

      window.localStorage.removeItem(key);
    }
  };
}

export async function awaitPendingStorageWrite(): Promise<Error | null> {
  await pendingWrite;
  return lastWriteError;
}

function trackWrite(write: Promise<void>) {
  pendingWrite = write.then(
    () => {
      lastWriteError = null;
    },
    (error: unknown) => {
      lastWriteError = toError(error, "SnapTab could not save your changes.");
    }
  );

  return pendingWrite;
}

function getChromeRuntime() {
  return typeof chrome !== "undefined" ? chrome?.runtime : undefined;
}

export function getChromeLocalStorage() {
  return typeof chrome !== "undefined" ? chrome?.storage?.local : undefined;
}

function toError(error: unknown, fallback: string) {
  return error instanceof Error ? error : new Error(fallback);
}

function parseStorageValue(value: string): Record<string, unknown> {
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function toRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function isZustandStorageValue(value: unknown): value is { state: unknown; version: number } {
  return (
    typeof value === "object" &&
    value !== null &&
    "state" in value &&
    "version" in value &&
    typeof value.version === "number"
  );
}
