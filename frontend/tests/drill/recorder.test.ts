import { afterEach, describe, expect, it, vi } from "vitest";
import { browserRecorder } from "@/lib/drill/recorder";

function mockStream() {
  const stop = vi.fn();
  return {
    stop,
    stream: { getTracks: () => [{ stop }] } as unknown as MediaStream,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("browserRecorder", () => {
  it("stops stream tracks if MediaRecorder constructor throws", async () => {
    const first = mockStream();
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia: vi.fn(async () => first.stream) },
    });
    const FakeMediaRecorder = vi.fn(function () {
      throw new Error("unsupported");
    }) as unknown as typeof MediaRecorder;
    FakeMediaRecorder.isTypeSupported = vi.fn(() => false);
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);

    const rec = browserRecorder();
    await expect(rec.start()).rejects.toThrow("unsupported");
    expect(first.stop).toHaveBeenCalledTimes(1);
  });

  it("stops the previous stream if start is called again", async () => {
    const first = mockStream();
    const second = mockStream();
    const getUserMedia = vi
      .fn()
      .mockResolvedValueOnce(first.stream)
      .mockResolvedValueOnce(second.stream);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });

    const FakeMediaRecorder = vi.fn(function (this: Record<string, unknown>) {
      this.mimeType = "audio/webm";
      this.start = vi.fn();
      this.stop = vi.fn();
    }) as unknown as typeof MediaRecorder;
    FakeMediaRecorder.isTypeSupported = vi.fn(() => true);
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);

    const rec = browserRecorder();
    await rec.start();
    await rec.start();
    expect(first.stop).toHaveBeenCalledTimes(1);
    expect(second.stop).not.toHaveBeenCalled();
  });
});
