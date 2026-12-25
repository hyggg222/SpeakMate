import { describe, expect, it } from "vitest";
import { offerThird } from "@/lib/drill/retry";

describe("offerThird", () => {
  it("offers a third take when the main fix did not change", () => {
    expect(offerThird("Open with your result.", "open with your result")).toBe(true);
  });

  it("moves on when the main fix changed", () => {
    expect(offerThird("Open with your result.", "Say I, not we.")).toBe(false);
  });
});
