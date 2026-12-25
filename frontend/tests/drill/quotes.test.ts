import { describe, expect, it } from "vitest";
import { inTranscript, keepQuotes } from "@/lib/drill/quotes";
import type { Feedback } from "@/lib/drill/types";

const transcript = "So um we built  a dashboard in React.\nIt was used by forty staff.";

describe("inTranscript", () => {
  it("ignores case and spacing", () => {
    expect(inTranscript("WE BUILT a   dashboard", transcript)).toBe(true);
  });

  it("rejects words that were never said", () => {
    expect(inTranscript("used by 40 staff", transcript)).toBe(false);
  });
});

describe("keepQuotes", () => {
  it("drops quotes that are not in the transcript", () => {
    const feedback: Feedback = {
      mainFix: "x",
      say: "y",
      checks: [
        { name: "Claim", level: 3, note: "ok", quote: "we built a dashboard" },
        { name: "Action", level: 2, note: "vague", quote: "cut errors by 40%" },
      ],
      worked: [],
      fixNext: [],
      improved: "",
      followUp: "",
    };
    const kept = keepQuotes(feedback, transcript);
    expect(kept.checks[0].quote).toBe("we built a dashboard");
    expect(kept.checks[1].quote).toBeUndefined();
  });
});
