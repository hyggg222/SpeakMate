import { describe, expect, it } from "vitest";
import { best, ready, score } from "@/lib/drill/framework";
import type { Metrics, PartName, Take } from "@/lib/drill/types";
import { feedback } from "./fixtures";

const NAMES: PartName[] = ["Claim", "Situation", "Action", "Result", "Reflect", "Link"];

const m = (extra: Partial<Metrics> = {}): Metrics => ({
  words: 300,
  seconds: 120,
  wpm: 150,
  fillers: 3,
  fillersPer100: 1,
  i: 6,
  we: 1,
  ...extra,
});

const at = (level: 1 | 2 | 3 | 4) =>
  feedback("x", { checks: NAMES.map((name) => ({ name, level, note: "" })) });

const take = (n: number, total: 1 | 2 | 3 | 4): Take => ({
  id: String(n),
  questionId: "q",
  n,
  transcript: "",
  seconds: 120,
  metrics: m(),
  feedback: at(total),
  createdAt: "",
});

describe("score", () => {
  it("gives 100 for every part strong and clean delivery", () => {
    expect(score(at(4).checks, m()).total).toBe(100);
  });

  it("gives 0 for every part missing and poor delivery", () => {
    const poor = m({ wpm: 210, fillersPer100: 8, i: 1, we: 5 });
    expect(score(at(1).checks, poor).total).toBe(0);
  });

  it("weights each part and each delivery rule", () => {
    const rows = score(feedback("x").checks, m({ fillersPer100: 25 })).rows;
    expect(rows.map((r) => [r.name, r.points, r.max])).toEqual([
      ["Claim", 10, 15],
      ["Situation", 7, 10],
      ["Action", 7, 20],
      ["Result", 5, 15],
      ["Reflect", 0, 10],
      ["Link", 3, 10],
      ["I, not we", 10, 10],
      ["Pace 120–180 words/min", 5, 5],
      ["Fillers 3 or fewer per 100 words", 0, 5],
    ]);
    expect(score(feedback("x").checks, m({ fillersPer100: 25 })).total).toBe(47);
  });

  it("counts a part the review left out as 0", () => {
    const rows = score([{ name: "Claim", level: 4, note: "" }], m()).rows;
    expect(rows.find((r) => r.name === "Action")?.points).toBe(0);
  });

  it("checks the edges of each delivery rule", () => {
    const rule = (name: string, extra: Partial<Metrics>) =>
      score([], m(extra)).rows.find((r) => r.name === name)?.points;

    expect(rule("I, not we", { i: 2, we: 2 })).toBe(10);
    expect(rule("I, not we", { i: 0, we: 0 })).toBe(0);

    expect(rule("Pace 120–180 words/min", { wpm: 120 })).toBe(5);
    expect(rule("Pace 120–180 words/min", { wpm: 180 })).toBe(5);
    expect(rule("Pace 120–180 words/min", { wpm: 119 })).toBe(0);
    expect(rule("Pace 120–180 words/min", { wpm: 181 })).toBe(0);

    expect(rule("Fillers 3 or fewer per 100 words", { fillersPer100: 3 })).toBe(5);
    expect(rule("Fillers 3 or fewer per 100 words", { fillersPer100: 3.1 })).toBe(0);
    expect(rule("Fillers 3 or fewer per 100 words", { words: 0, fillersPer100: 0 })).toBe(0);
  });
});

describe("best", () => {
  it("picks the highest score, the earlier take on a tie", () => {
    expect(best([take(1, 2), take(2, 4), take(3, 4), take(4, 1)])?.n).toBe(2);
    expect(best([])).toBeUndefined();
  });

  it("counts questions whose best is 70 or more as ready", () => {
    expect(ready([[take(1, 4)], [take(1, 1), take(2, 2)], []])).toBe(1);
  });
});
