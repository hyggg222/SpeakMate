import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Deps } from "@/lib/drill/types";

const listStories = vi.hoisted(() =>
  vi.fn(async () => ({ data: [{ id: "s1", title: "Redis outage" }], total: 1 })),
);
const drillGetState = vi.hoisted(() =>
  vi.fn(async () => ({
    data: { profile: null, folders: [], questions: [], takes: [] },
    updatedAt: null,
    userId: "u1",
  })),
);
const drillSaveState = vi.hoisted(() =>
  vi.fn(async () => ({ updatedAt: "2026-12-26T00:00:00.000Z" })),
);
const unsubscribe = vi.hoisted(() => vi.fn());
let authListener: ((event: string, session: unknown) => void) | undefined;
const onAuthStateChange = vi.hoisted(() =>
  vi.fn((cb: (event: string, session: unknown) => void) => {
    authListener = cb;
    return { data: { subscription: { unsubscribe } } };
  }),
);
let captured: Deps | undefined;

vi.mock("next/dynamic", () => ({
  default: () => (props: { deps: Deps }) => {
    captured = props.deps;
    return null;
  },
}));
vi.mock("@/components/dashboard/Sidebar", () => ({ default: () => null }));
vi.mock("@/components/dashboard/Topbar", () => ({ default: () => null }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange,
    },
  }),
}));
vi.mock("@/lib/apiClient", () => ({
  apiClient: {
    listStories,
    drillTranscribe: vi.fn(),
    drillReview: vi.fn(),
    drillGetState,
    drillSaveState,
    compareWithStoryBank: vi.fn(),
  },
}));

import InterviewPage from "@/app/interview/page";

describe("InterviewPage deps", () => {
  it("lists up to 100 stories", async () => {
    render(<InterviewPage />);
    const out = await captured!.listStories();
    expect(listStories).toHaveBeenCalledWith({ limit: 100 });
    expect(out).toEqual([{ id: "s1", title: "Redis outage" }]);
  });

  it("wires loadState and saveState to apiClient", async () => {
    render(<InterviewPage />);
    const loaded = await captured!.loadState();
    expect(drillGetState).toHaveBeenCalledTimes(1);
    expect(loaded).toEqual({
      data: { profile: null, folders: [], questions: [], takes: [] },
      userId: "u1",
    });

    await captured!.saveState(loaded.data, loaded.userId);
    expect(drillSaveState).toHaveBeenCalledWith(loaded.data, loaded.userId);
  });

  it("wires onSignIn to Supabase auth events with a session", () => {
    render(<InterviewPage />);
    const cb = vi.fn();
    const unsub = captured!.onSignIn(cb);

    authListener?.("SIGNED_IN", null);
    authListener?.("TOKEN_REFRESHED", { access_token: "t" });
    expect(cb).not.toHaveBeenCalled();

    authListener?.("INITIAL_SESSION", { access_token: "t" });
    authListener?.("SIGNED_IN", { access_token: "t" });
    expect(cb).toHaveBeenCalledTimes(2);

    unsub();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
