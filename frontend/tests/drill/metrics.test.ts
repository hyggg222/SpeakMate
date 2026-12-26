import { describe, expect, it } from "vitest";
import { metrics } from "@/lib/drill/metrics";

describe("metrics", () => {
  it("counts pace, fillers with punctuation, and I vs we", () => {
    expect(metrics("So um we built it. Uh, I did my part", 6)).toEqual({
      words: 10,
      seconds: 6,
      wpm: 100,
      fillers: 2,
      fillersPer100: 20,
      i: 2,
      we: 1,
    });
  });

  it("leaves like to the AI", () => {
    expect(metrics("like hmm", 2).fillers).toBe(1);
  });

  it("returns wpm 0 when seconds is 0", () => {
    expect(metrics("hello world", 0)).toEqual({
      words: 2,
      seconds: 0,
      wpm: 0,
      fillers: 0,
      fillersPer100: 0,
      i: 0,
      we: 0,
    });
  });

  it("rounds seconds to one decimal", () => {
    expect(metrics("one two", 1.24).seconds).toBe(1.2);
  });

  it("counts contractions and curly apostrophes for I and we", () => {
    const res = metrics("I\u2019ve led the rollout and I'm proud. I'd say we shipped it.", 10);
    expect(res.i).toBe(3);
    expect(res.we).toBe(1);
    expect(metrics("We're ready and we\u2019ve tested it.", 5).we).toBe(2);
    expect(metrics("It was mine, by myself.", 5).i).toBe(2);
    expect(metrics("It was ours, by ourselves.", 5).we).toBe(2);
  });

  it("returns zeros for empty transcript", () => {
    expect(metrics("", 5)).toEqual({
      words: 0,
      seconds: 0,
      wpm: 0,
      fillers: 0,
      fillersPer100: 0,
      i: 0,
      we: 0,
    });
    expect(metrics("   ", 5)).toEqual({
      words: 0,
      seconds: 0,
      wpm: 0,
      fillers: 0,
      fillersPer100: 0,
      i: 0,
      we: 0,
    });
  });
});
