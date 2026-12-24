import type { MediaAsset } from "../domain/media";

const databaseName = "snapTabMedia";
const storeName = "assets";
const databaseVersion = 1;

let databasePromise: Promise<IDBDatabase> | null = null;
const assetCache = new Map<string, MediaAsset | null>();
const maxCachedAssets = 32;

export function isMediaStorageAvailable(): boolean {
  return getIndexedDb() !== null;
}

export async function putMediaAsset(asset: MediaAsset): Promise<void> {
  await runTransaction("readwrite", (store) => store.put(asset));
  if (asset.kind === "video") {
    // Never pin large video blobs inside the in-memory LRU cache.
    assetCache.delete(asset.id);
    return;
  }
  cacheAsset(asset.id, asset);
}

export async function getMediaAsset(id: string | null | undefined): Promise<MediaAsset | null> {
  if (!id) {
    return null;
  }

  if (assetCache.has(id)) {
    return assetCache.get(id) ?? null;
  }

  const asset = await runTransaction<MediaAsset | undefined>("readonly", (store) => store.get(id));
  const result = asset ?? null;
  if (result?.kind !== "video") {
    cacheAsset(id, result);
  }
  return result;
}

export async function deleteMediaAsset(id: string | null | undefined): Promise<void> {
  if (!id) {
    return;
  }

  await runTransaction("readwrite", (store) => store.delete(id));
  assetCache.delete(id);
}

export async function listMediaAssetIds(): Promise<string[]> {
  const keys = await runTransaction<IDBValidKey[]>("readonly", (store) => store.getAllKeys());
  return keys.map(String);
}

export async function deleteUnreferencedMediaAssets(referencedIds: Iterable<string>): Promise<number> {
  const referenced = new Set(referencedIds);
  const ids = await listMediaAssetIds();
  const staleIds = ids.filter((id) => !referenced.has(id));

  await Promise.all(staleIds.map((id) => deleteMediaAsset(id)));
  return staleIds.length;
}

function getIndexedDb(): IDBFactory | null {
  try {
    return typeof indexedDB !== "undefined" ? indexedDB : null;
  } catch {
    return null;
  }
}

function openMediaDatabase(): Promise<IDBDatabase> {
  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const factory = getIndexedDb();
    if (!factory) {
      reject(new Error("Media storage is not available in this browser."));
      return;
    }

    let request: IDBOpenDBRequest;
    let settled = false;

    const fail = (error: Error) => {
      if (settled) {
        return;
      }

      settled = true;
      reject(error);
    };

    try {
      request = factory.open(databaseName, databaseVersion);
    } catch (error) {
      fail(toError(error, "Could not open media storage."));
      return;
    }

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) {
        database.createObjectStore(storeName, { keyPath: "id" });
      }
    };

    request.onsuccess = () => {
      const database = request.result;
      if (settled) {
        database.close();
        return;
      }

      settled = true;
      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };
      resolve(database);
    };

    request.onerror = () => fail(toError(request.error, "Could not open media storage."));
    request.onblocked = () => fail(new Error("Media storage is blocked. Close other SnapTab tabs and try again."));
  }).catch((error: unknown) => {
    databasePromise = null;
    throw error;
  });

  return databasePromise;
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openMediaDatabase().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        let result = undefined as T;
        let settled = false;

        const finish = (action: () => void) => {
          if (settled) {
            return;
          }

          settled = true;
          action();
        };

        let transaction: IDBTransaction;
        try {
          transaction = database.transaction(storeName, mode);
        } catch (error) {
          reject(toError(error, "Could not access media storage."));
          return;
        }

        transaction.oncomplete = () => finish(() => resolve(result));
        transaction.onerror = () =>
          finish(() => reject(toError(transaction.error, "Could not read media storage.")));
        transaction.onabort = () =>
          finish(() => reject(toError(transaction.error, "Could not update media storage.")));

        try {
          const request = run(transaction.objectStore(storeName));
          request.onsuccess = () => {
            result = request.result;
          };
          request.onerror = () => {
            // The transaction's error handler reports the failure, including
            // quota and version errors, to the caller.
          };
        } catch (error) {
          try {
            transaction.abort();
          } catch {
            // Ignore abort failures; the original error is more useful.
          }
          finish(() => reject(toError(error, "Could not update media storage.")));
        }
      })
  );
}

function cacheAsset(id: string, asset: MediaAsset | null) {
  assetCache.delete(id);
  assetCache.set(id, asset);

  while (assetCache.size > maxCachedAssets) {
    const oldestId = assetCache.keys().next().value;
    if (oldestId === undefined) {
      break;
    }

    assetCache.delete(oldestId);
  }
}

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}
