export interface QueuedMutation {
  id: string;
  url: string;
  method: "POST" | "PATCH" | "PUT" | "DELETE";
  headers: Record<string, string>;
  body: string | null;
  label: string;
  createdAt: string;
}

const DB_NAME = "pawonai-offline-db";
const DB_VERSION = 1;
const STORE_NAME = "mutation_queue";
export const OFFLINE_QUEUE_EVENT = "pawon:offline-queue-changed";

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
  });
}

function emitQueueChanged(offline = false) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT, { detail: { offline } }));
  }
}

export async function listOfflineMutations(): Promise<QueuedMutation[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as QueuedMutation[]) ?? [];
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function enqueueOfflineMutation(
  item: Omit<QueuedMutation, "id" | "createdAt">
): Promise<QueuedMutation | null> {
  try {
    const db = await openOfflineDb();
    const record: QueuedMutation = {
      ...item,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    emitQueueChanged(true);
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.ready
        .then((reg) => {
          const syncReg = reg as ServiceWorkerRegistration & {
            sync?: { register: (tag: string) => Promise<void> };
          };
          if (syncReg.sync) {
            return syncReg.sync.register("pawon-sync-mutations");
          }
          return undefined;
        })
        .catch(() => {});
    }
    return record;
  } catch {
    return null;
  }
}

export async function removeOfflineMutation(id: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    emitQueueChanged(true);
  } catch {
    // ignore
  }
}

let flushingPromise: Promise<{ synced: number; remaining: number }> | null = null;

export async function flushOfflineMutations(): Promise<{
  synced: number;
  remaining: number;
}> {
  if (flushingPromise) return flushingPromise;
  flushingPromise = (async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const items = await listOfflineMutations();
      return { synced: 0, remaining: items.length };
    }
    const items = await listOfflineMutations();
    let synced = 0;
    for (const item of items) {
      try {
        const res = await fetch(item.url, {
          method: item.method,
          headers: item.headers,
          body: item.body ?? undefined,
          credentials: "same-origin",
        });
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
          await removeOfflineMutation(item.id);
          if (res.ok) synced += 1;
        } else {
          break;
        }
      } catch {
        break;
      }
    }
    const remaining = (await listOfflineMutations()).length;
    return { synced, remaining };
  })();

  try {
    return await flushingPromise;
  } finally {
    flushingPromise = null;
  }
}
