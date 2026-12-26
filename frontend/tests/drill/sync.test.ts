import { afterEach, describe, expect, it, vi } from "vitest";
import { createSyncedStorage, DIRTY_KEY, OWNER_KEY } from "@/lib/drill/sync";

const KEY = "speakmate:drill:v1";

const doc = (resume: string, question?: string) => ({
  profile: { resume, updatedAt: "2026-12-26T00:00:00.000Z" },
  folders: [],
  questions: question ? [{ id: "q1", folderId: "general", text: question }] : [],
  takes: [],
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createSyncedStorage", () => {
  it("replaces browser copy with server copy when clean", async () => {
    localStorage.setItem(KEY, JSON.stringify(doc("Old local")));
    const remote = doc("From server", "Why Shopee?");
    const load = vi.fn(async () => ({ data: remote, userId: "u1" }));
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    const replaced = await sync.start();

    expect(replaced).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(remote);
    expect(localStorage.getItem(OWNER_KEY)).toBe("u1");
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("uploads and keeps the browser copy when dirty for the same owner", async () => {
    const local = doc("Unsent local");
    const remote = doc("Older server");
    localStorage.setItem(OWNER_KEY, "u1");
    localStorage.setItem(KEY, JSON.stringify(local));
    localStorage.setItem(DIRTY_KEY, "1");
    const load = vi.fn(async () => ({ data: remote, userId: "u1" }));
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    const replaced = await sync.start();

    expect(replaced).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(local);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(local, "u1");
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
  });

  it("uploads browser data once when the server has no document", async () => {
    const local = doc("Only in browser");
    localStorage.setItem(KEY, JSON.stringify(local));
    const load = vi.fn(async () => ({ data: null, userId: "u1" }));
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    const replaced = await sync.start();

    expect(replaced).toBe(false);
    expect(localStorage.getItem(OWNER_KEY)).toBe("u1");
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(local, "u1");
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
  });

  it("adopts local browser data when no owner is stored", async () => {
    const local = doc("Guest data");
    localStorage.setItem(KEY, JSON.stringify(local));
    localStorage.setItem(DIRTY_KEY, "1");
    const load = vi.fn(async () => ({ data: doc("Server"), userId: "u2" }));
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    const replaced = await sync.start();

    expect(replaced).toBe(false);
    expect(localStorage.getItem(OWNER_KEY)).toBe("u2");
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(local);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(local, "u2");
  });

  it("drops local copy and dirty flag when owner differs", async () => {
    localStorage.setItem(OWNER_KEY, "user-a");
    localStorage.setItem(KEY, JSON.stringify(doc("User A private resume")));
    localStorage.setItem(DIRTY_KEY, "1");
    const serverB = doc("User B resume");
    const load = vi.fn(async () => ({ data: serverB, userId: "user-b" }));
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    const replaced = await sync.start();

    expect(replaced).toBe(true);
    expect(localStorage.getItem(OWNER_KEY)).toBe("user-b");
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(serverB);
    expect(save).not.toHaveBeenCalled();
  });

  it("drops local copy and clears to empty when owner differs and server has nothing", async () => {
    localStorage.setItem(OWNER_KEY, "user-a");
    localStorage.setItem(KEY, JSON.stringify(doc("User A private resume")));
    localStorage.setItem(DIRTY_KEY, "1");
    const load = vi.fn(async () => ({ data: null, userId: "user-b" }));
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    const replaced = await sync.start();

    expect(replaced).toBe(true);
    expect(localStorage.getItem(OWNER_KEY)).toBe("user-b");
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("does not upload before start confirms the owner, then uploads after start", async () => {
    vi.useFakeTimers();
    localStorage.setItem(OWNER_KEY, "u1");
    const load = vi.fn(async () => ({ data: doc("Old server"), userId: "u1" }));
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    sync.setItem(KEY, JSON.stringify(doc("Before start")));
    await vi.advanceTimersByTimeAsync(2000);

    expect(localStorage.getItem(DIRTY_KEY)).toBe("1");
    expect(save).not.toHaveBeenCalled();

    const replaced = await sync.start();
    expect(replaced).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(doc("Before start"), "u1");
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
  });

  it("batches a burst of writes into one upload after 1 second", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => ({ data: null, userId: "u1" }));
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    await sync.start();
    sync.setItem(KEY, JSON.stringify(doc("First")));
    await vi.advanceTimersByTimeAsync(400);
    sync.setItem(KEY, JSON.stringify(doc("Second")));
    await vi.advanceTimersByTimeAsync(999);

    expect(localStorage.getItem(DIRTY_KEY)).toBe("1");
    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(doc("Second"), "u1");
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
  });

  it("sends a second write after a slow upload finishes, never two at once", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => ({ data: null, userId: "u1" }));
    let inFlight = 0;
    let maxInFlight = 0;
    const resolvers: Array<() => void> = [];
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          inFlight += 1;
          maxInFlight = Math.max(maxInFlight, inFlight);
          resolvers.push(() => {
            inFlight -= 1;
            resolve();
          });
        }),
    );

    const sync = createSyncedStorage(localStorage, load, save);
    await sync.start();

    sync.setItem(KEY, JSON.stringify(doc("First")));
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenNthCalledWith(1, doc("First"), "u1");

    sync.setItem(KEY, JSON.stringify(doc("Second")));
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(maxInFlight).toBe(1);

    resolvers[0]();
    await vi.runAllTimersAsync();

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenNthCalledWith(2, doc("Second"), "u1");
    expect(maxInFlight).toBe(1);
    expect(localStorage.getItem(DIRTY_KEY)).toBe("1");

    resolvers[1]();
    await Promise.resolve();
    await Promise.resolve();
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
  });

  it("keeps dirty when an upload fails", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => ({ data: null, userId: "u1" }));
    const save = vi.fn(async () => {
      throw new Error("offline");
    });

    const sync = createSyncedStorage(localStorage, load, save);
    await sync.start();
    sync.setItem(KEY, JSON.stringify(doc("Local edit")));
    await vi.advanceTimersByTimeAsync(1000);

    expect(save).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(DIRTY_KEY)).toBe("1");
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(doc("Local edit"));
  });

  it("stops further uploads after a 409 owner mismatch error and keeps dirty", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => ({ data: null, userId: "u1" }));
    const conflict = Object.assign(new Error("Owner mismatch"), { status: 409 });
    const save = vi.fn(async () => {
      throw conflict;
    });

    const sync = createSyncedStorage(localStorage, load, save);
    await sync.start();

    sync.setItem(KEY, JSON.stringify(doc("User A edit")));
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(doc("User A edit"), "u1");
    expect(localStorage.getItem(DIRTY_KEY)).toBe("1");

    sync.setItem(KEY, JSON.stringify(doc("Later edit")));
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(DIRTY_KEY)).toBe("1");
  });

  it("ignores the load result when a write happened during the load", async () => {
    vi.useFakeTimers();
    let resolveLoad!: (value: { data: unknown | null; userId: string }) => void;
    const load = vi.fn(
      () =>
        new Promise<{ data: unknown | null; userId: string }>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const save = vi.fn(async () => {});
    localStorage.setItem(OWNER_KEY, "u1");
    localStorage.setItem(KEY, JSON.stringify(doc("Initial")));

    const sync = createSyncedStorage(localStorage, load, save);
    const loading = sync.start();
    sync.setItem(KEY, JSON.stringify(doc("Newer local")));
    resolveLoad({ data: doc("Stale server"), userId: "u1" });
    const replaced = await loading;

    expect(replaced).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(doc("Newer local"));
    expect(localStorage.getItem(DIRTY_KEY)).toBe("1");

    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(doc("Newer local"), "u1");
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
  });

  it("leaves local data unchanged when download fails", async () => {
    const local = doc("Keep me");
    localStorage.setItem(KEY, JSON.stringify(local));
    const load = vi.fn(async () => {
      throw new Error("401");
    });
    const save = vi.fn(async () => {});

    const sync = createSyncedStorage(localStorage, load, save);
    const replaced = await sync.start();

    expect(replaced).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(local);
    expect(save).not.toHaveBeenCalled();
  });
});
