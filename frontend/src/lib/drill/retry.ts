// Lowercases and strips punctuation for comparing fixes.
const norm = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim();

// A further take is offered only when the main fix did not change.
export function offerThird(previousFix: string, currentFix: string): boolean {
  return norm(previousFix) === norm(currentFix);
}
