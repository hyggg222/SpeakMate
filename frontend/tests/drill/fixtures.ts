import { vi } from "vitest";
import type { Deps, Feedback } from "@/lib/drill/types";

// Builds feedback with a given main fix.
export function feedback(mainFix: string, extra: Partial<Feedback> = {}): Feedback {
  return {
    mainFix,
    say: "I built the filters that cut report time from 10 to 2 minutes.",
    checks: [
      { name: "Claim", level: 3, note: "direct answer", quote: "I love Shopee" },
      { name: "Situation", level: 3, note: "clear setting" },
      { name: "Action", level: 2, note: "whose part?", quote: "made up words never said" },
      { name: "Result", level: 2, note: "no number" },
      { name: "Reflect", level: 1, note: "no lesson" },
      { name: "Link", level: 2, note: "weak link to the role" },
    ],
    againstSample: "You left out the result.",
    worked: ["Clear situation."],
    fixNext: ["Add a number for the result."],
    improved: "I built the filters for a 40-person team.",
    followUp: "How did you know the filters saved time?",
    ...extra,
  };
}

// Fake recorder, transcriber, reviewer and PDF reader for tests.
export function fakes(
  mainFixes = ["Open with your result.", "Say I, not we."],
  extra: Partial<Feedback>[] = [],
) {
  let call = 0;
  const deps = {
    recorder: {
      start: vi.fn(async () => {}),
      stop: vi.fn(async () => ({ blob: new Blob(["a"]), seconds: 2 })),
    },
    transcribe: vi.fn(async () => ({ transcript: "um I like Shopee" })),
    review: vi.fn(async () => {
      const k = call++;
      return feedback(mainFixes[Math.min(k, mainFixes.length - 1)], extra[k]);
    }),
    readPdf: vi.fn(async (file: File) => `Text of ${file.name}`),
    listStories: vi.fn(async () => [
      { id: "s1", title: "Redis outage" },
      { id: "s2", title: "Team conflict" },
    ]),
    compareStory: vi.fn(async () => ({
      coverageScore: 72,
      missedParts: ["Result - no number for recovery time"],
      addedParts: ["Mentioned post-mortem checklist"],
      feedback: "Good action steps; add the recovery metric.",
    })),
    loadState: vi.fn(async (): Promise<{ data: unknown | null; userId: string }> => ({
      data: null,
      userId: "u1",
    })),
    saveState: vi.fn(async () => {}),
    onSignIn: vi.fn((_cb: () => void) => () => {}),
  } satisfies Deps;
  return deps;
}
