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
let captured: Deps | undefined;

vi.mock("next/dynamic", () => ({
  default: () => (props: { deps: Deps }) => {
    captured = props.deps;
    return null;
  },
}));
vi.mock("@/components/dashboard/Sidebar", () => ({ default: () => null }));
vi.mock("@/components/dashboard/Topbar", () => ({ default: () => null }));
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
});
