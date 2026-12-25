import type { Metrics } from "./types";

const FILLERS = new Set(["um", "uh", "er", "ah", "hmm"]);
const I = new Set(["i", "me", "my", "mine", "myself"]);
const WE = new Set(["we", "us", "our", "ours", "ourselves"]);

// Normalizes curly apostrophes and strips punctuation/case so "Uh," matches "uh" and "I’ve" matches "i've".
const bare = (text: string) =>
  text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\p{L}\p{N}']/gu, "");

const isI = (token: string) => I.has(token) || token.startsWith("i'");
const isWe = (token: string) => WE.has(token) || token.startsWith("we'");

const round1 = (n: number) => Math.round(n * 10) / 10;

// Computes delivery numbers from a transcript and recording length.
export function metrics(transcript: string, seconds: number): Metrics {
  const raw = transcript.trim() ? transcript.trim().split(/\s+/) : [];
  if (raw.length === 0) {
    return { words: 0, seconds: 0, wpm: 0, fillers: 0, fillersPer100: 0, i: 0, we: 0 };
  }
  const tokens = raw.map(bare);
  const len = round1(seconds);
  const fillers = tokens.filter((t) => FILLERS.has(t)).length;
  return {
    words: raw.length,
    seconds: len,
    wpm: len > 0 ? Math.round((raw.length / len) * 60) : 0,
    fillers,
    fillersPer100: round1((fillers / raw.length) * 100),
    i: tokens.filter(isI).length,
    we: tokens.filter(isWe).length,
  };
}
