import type { Check, Metrics, PartName, Take } from "./types";

// One answer framework for every question: CEL (Claim, Evidence, Link), with STARR as the evidence.
export const PARTS: { name: PartName; step: string; max: number }[] = [
  { name: "Claim", step: "C", max: 15 },
  { name: "Situation", step: "E · S+T", max: 10 },
  { name: "Action", step: "E · A", max: 20 },
  { name: "Result", step: "E · R", max: 15 },
  { name: "Reflect", step: "E · R", max: 10 },
  { name: "Link", step: "L", max: 10 },
];

export type RuleId = "iNotWe" | "pace" | "fillers";

// Delivery rules checked in code from the timed transcript.
const RULES: { id: RuleId; name: string; max: number; ok: (m: Metrics) => boolean }[] = [
  { id: "iNotWe", name: "I, not we", max: 10, ok: (m) => m.i > 0 && m.i >= m.we },
  { id: "pace", name: "Pace 120–180 words/min", max: 5, ok: (m) => m.wpm >= 120 && m.wpm <= 180 },
  {
    id: "fillers",
    name: "Fillers 3 or fewer per 100 words",
    max: 5,
    ok: (m) => m.words > 0 && m.fillersPer100 <= 3,
  },
];

export const READY = 70;

export type Row = { id?: RuleId; name: string; points: number; max: number };

// Score out of 100: level 1 to 4 per framework part, plus the delivery rules.
export function score(checks: Check[], m: Metrics): { total: number; rows: Row[] } {
  const rows: Row[] = [
    ...PARTS.map(({ name, max }) => {
      const level = checks.find((c) => c.name === name)?.level ?? 1;
      return { name, max, points: Math.round((max * (level - 1)) / 3) };
    }),
    ...RULES.map(({ id, name, max, ok }) => ({ id, name, max, points: ok(m) ? max : 0 })),
  ];
  return { total: rows.reduce((sum, r) => sum + r.points, 0), rows };
}

// Score of one saved take.
export const total = (t: Take) => score(t.feedback.checks, t.metrics).total;

// The take with the highest score; the earlier one wins a tie.
export function best(takes: Take[]): Take | undefined {
  return takes.reduce<Take | undefined>((b, t) => (!b || total(t) > total(b) ? t : b), undefined);
}

// How many questions have a best take at or above the ready mark.
export function ready(takesPerQuestion: Take[][]): number {
  return takesPerQuestion.filter((ts) => {
    const b = best(ts);
    return b !== undefined && total(b) >= READY;
  }).length;
}
