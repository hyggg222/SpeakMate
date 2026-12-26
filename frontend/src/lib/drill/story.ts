import type { StoryCompare } from "./types";

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];

// Checks a raw story comparison from the API and returns a safe copy, or null if unusable.
export function cleanCompare(raw: unknown): StoryCompare | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.coverageScore !== "number" || !Number.isFinite(r.coverageScore)) return null;
  return {
    coverageScore: Math.max(0, Math.min(100, Math.round(r.coverageScore))),
    missedParts: strings(r.missedParts),
    addedParts: strings(r.addedParts),
    feedback: typeof r.feedback === "string" ? r.feedback : "",
    ...(typeof r.suggestedUpdates === "string" ? { suggestedUpdates: r.suggestedUpdates } : {}),
  };
}
