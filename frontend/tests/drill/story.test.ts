import { describe, expect, it } from "vitest";
import { cleanCompare } from "@/lib/drill/story";

describe("cleanCompare", () => {
  it("returns null for non-objects and invalid coverage scores", () => {
    expect(cleanCompare(null)).toBeNull();
    expect(cleanCompare("oops")).toBeNull();
    expect(cleanCompare({})).toBeNull();
    expect(cleanCompare({ coverageScore: null })).toBeNull();
    expect(cleanCompare({ coverageScore: "72" })).toBeNull();
    expect(cleanCompare({ coverageScore: Number.NaN })).toBeNull();
    expect(cleanCompare({ coverageScore: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it("rounds and clamps coverageScore between 0 and 100", () => {
    expect(cleanCompare({ coverageScore: -12 })?.coverageScore).toBe(0);
    expect(cleanCompare({ coverageScore: 145 })?.coverageScore).toBe(100);
    expect(cleanCompare({ coverageScore: 72.6 })?.coverageScore).toBe(73);
  });

  it("keeps only strings in arrays and text fields", () => {
    expect(
      cleanCompare({
        coverageScore: 60,
        missedParts: ["Result", 42, { bad: true }, "Metrics"],
        addedParts: "not an array",
        feedback: { nested: "bad" },
        suggestedUpdates: ["not a string"],
      }),
    ).toEqual({
      coverageScore: 60,
      missedParts: ["Result", "Metrics"],
      addedParts: [],
      feedback: "",
    });

    expect(
      cleanCompare({
        coverageScore: 80,
        feedback: "Solid structure.",
        suggestedUpdates: "Add a metric.",
      }),
    ).toEqual({
      coverageScore: 80,
      missedParts: [],
      addedParts: [],
      feedback: "Solid structure.",
      suggestedUpdates: "Add a metric.",
    });
  });
});
