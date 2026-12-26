import { KEY } from "./store";

export const DIRTY_KEY = `${KEY}:dirty`;
export const OWNER_KEY = `${KEY}:owner`;
const DEBOUNCE_MS = 1000;

type StorageLike = Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "removeItem">>;
type LoadResult = { data: unknown | null; userId: string };

// Wraps browser storage to sync drill state with the server on load and after edits.
export function createSyncedStorage(
  storage: StorageLike,
  load: () => Promise<LoadResult>,
  save: (data: unknown, ownerId: string) => Promise<void>,
) {
  let version = 0;
  let confirmedOwner: string | null = null;
  let inFlight = false;
  let pending = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const isDirty = () => Boolean(storage.getItem(DIRTY_KEY));
  const markDirty = () => storage.setItem(DIRTY_KEY, "1");
  const removeKey = (key: string) => {
    if (storage.removeItem) storage.removeItem(key);
    else storage.setItem(key, "");
  };
  const clearDirty = () => removeKey(DIRTY_KEY);
  const cancelTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  // Reads and parses the stored drill document, or returns null when missing or invalid.
  function readLocal(): unknown | null {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  // Sends one upload at a time and stops on 409 owner mismatch until the next start.
  async function flush(): Promise<void> {
    if (confirmedOwner === null) return;
    if (inFlight) {
      pending = true;
      return;
    }
    inFlight = true;
    try {
      do {
        pending = false;
        const owner = confirmedOwner;
        const local = readLocal();
        if (owner === null || local === null) break;
        const versionAtStart = version;
        try {
          await save(local, owner);
          if (version === versionAtStart) clearDirty();
        } catch (err) {
          if ((err as { status?: number })?.status === 409) {
            confirmedOwner = null;
            cancelTimer();
          }
          // Keep dirty flag so the next open or edit retries the upload.
          break;
        }
      } while (pending && confirmedOwner !== null);
    } finally {
      inFlight = false;
    }
  }

  // Schedules a single debounced upload after the latest write.
  function schedule() {
    cancelTimer();
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, DEBOUNCE_MS);
  }

  return {
    getItem: (key: string) => storage.getItem(key),

    confirmed: () => confirmedOwner !== null,

    setItem(key: string, value: string) {
      storage.setItem(key, value);
      if (key !== KEY) return;
      version += 1;
      markDirty();
      if (confirmedOwner !== null) schedule();
    },

    // Loads server state and confirms the owner; returns true when local state was replaced.
    async start(): Promise<boolean> {
      const startVersion = version;
      let loaded: LoadResult;
      try {
        loaded = await load();
      } catch {
        return false;
      }

      const storedOwner = storage.getItem(OWNER_KEY);
      if (storedOwner && storedOwner !== loaded.userId) {
        clearDirty();
        removeKey(KEY);
        storage.setItem(OWNER_KEY, loaded.userId);
        confirmedOwner = loaded.userId;
        if (loaded.data !== null && loaded.data !== undefined) {
          storage.setItem(KEY, JSON.stringify(loaded.data));
        }
        return true;
      }

      if (!storedOwner) {
        storage.setItem(OWNER_KEY, loaded.userId);
      }
      confirmedOwner = loaded.userId;

      if (version !== startVersion) {
        schedule();
        return false;
      }

      if (isDirty()) {
        await flush();
        return false;
      }

      if (loaded.data !== null && loaded.data !== undefined) {
        storage.setItem(KEY, JSON.stringify(loaded.data));
        return true;
      }

      if (readLocal() !== null) {
        await flush();
      }
      return false;
    },
  };
}
