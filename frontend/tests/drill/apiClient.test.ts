import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/apiClient";
import { feedback } from "./fixtures";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiClient drill methods", () => {
  it("drillTranscribe posts FormData with an audio field and returns the transcript", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ transcript: "um I like Shopee" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const blob = new Blob(["audio-bytes"], { type: "audio/webm" });
    const out = await apiClient.drillTranscribe(blob);

    expect(out).toBe("um I like Shopee");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/practice\/drill\/transcribe$/);
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get("audio")).toBeInstanceOf(Blob);
    expect((init.headers as Record<string, string>)["X-Language"]).toBe("en");
  });

  it("drillTranscribe throws the server error text on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 422,
        json: async () => ({ error: "No speech recognised" }),
      })),
    );

    await expect(apiClient.drillTranscribe(new Blob(["a"]))).rejects.toThrow("No speech recognised");
  });

  it("drillReview posts JSON to /practice/drill/review and returns feedback", async () => {
    const expected = feedback("Open with your result.");
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => expected,
    }));
    vi.stubGlobal("fetch", fetchMock);

    const input = {
      question: "Why Shopee?",
      transcript: "um I love Shopee",
      resume: "Intern",
      previousMainFix: "Say I, not we.",
    };
    const out = await apiClient.drillReview(input);

    expect(out).toEqual(expected);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/practice\/drill\/review$/);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect((init.headers as Record<string, string>)["X-Language"]).toBe("en");
    expect(JSON.parse(init.body as string)).toEqual(input);
  });

  it("drillReview throws the server error text on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => ({ error: "Failed to review answer" }),
      })),
    );

    await expect(
      apiClient.drillReview({
        question: "Why Shopee?",
        transcript: "um I love Shopee",
        resume: "Intern",
      }),
    ).rejects.toThrow("Failed to review answer");
  });

  it("compareWithStoryBank omits sessionId when null", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        data: { coverageScore: 80, missedParts: [], addedParts: [], feedback: "Good" },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await apiClient.compareWithStoryBank("s1", null, "my answer");
    const [, firstInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const firstBody = JSON.parse(firstInit.body as string);
    expect(firstBody).toEqual({ storyId: "s1", transcript: "my answer" });
    expect("sessionId" in firstBody).toBe(false);

    await apiClient.compareWithStoryBank("s1", "sess-1", "my answer");
    const [, secondInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(JSON.parse(secondInit.body as string)).toEqual({
      storyId: "s1",
      sessionId: "sess-1",
      transcript: "my answer",
    });
  });

  it("drillGetState fetches /practice/drill/state", async () => {
    const payload = { data: null, updatedAt: null, userId: "u1" };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => payload,
    }));
    vi.stubGlobal("fetch", fetchMock);

    const out = await apiClient.drillGetState();

    expect(out).toEqual(payload);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/practice\/drill\/state$/);
    expect((init.headers as Record<string, string>)["X-Language"]).toBe("en");
  });

  it("drillSaveState puts JSON data with ownerId to /practice/drill/state", async () => {
    const data = { profile: null, folders: [], questions: [], takes: [] };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ updatedAt: "2026-12-26T00:00:00.000Z" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const out = await apiClient.drillSaveState(data, "u1");

    expect(out).toEqual({ updatedAt: "2026-12-26T00:00:00.000Z" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/practice\/drill\/state$/);
    expect(init.method).toBe("PUT");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ data, ownerId: "u1" });
  });

  it("drillSaveState attaches status on 409 owner mismatch", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 409,
        json: async () => ({ error: "Owner mismatch" }),
      })),
    );

    await expect(
      apiClient.drillSaveState({ profile: null, folders: [], questions: [], takes: [] }, "u1"),
    ).rejects.toMatchObject({ message: "Owner mismatch", status: 409 });
  });
});
