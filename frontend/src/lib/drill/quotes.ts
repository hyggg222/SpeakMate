import type { Feedback } from "./types";

// Lowercases and collapses whitespace.
const norm = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

// True when the quote appears word for word in the transcript.
export function inTranscript(quote: string, transcript: string): boolean {
  const q = norm(quote);
  return q.length > 0 && norm(transcript).includes(q);
}

// Drops every quote the user never said.
export function keepQuotes(feedback: Feedback, transcript: string): Feedback {
  return {
    ...feedback,
    checks: feedback.checks.map(({ quote, ...check }) =>
      quote && inTranscript(quote, transcript) ? { ...check, quote } : check,
    ),
  };
}
