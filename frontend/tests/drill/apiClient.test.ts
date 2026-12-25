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
});
