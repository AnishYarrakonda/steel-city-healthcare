/** Comparing what was said with what came through. */
const NUMBERS: Record<string, string> = Object.fromEntries(
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty"
    .split(" ").map((w, i) => [w, String(i)]),
);
Object.assign(NUMBERS, { thirty: "30", forty: "40", fifty: "50", sixty: "60", seventy: "70", eighty: "80", ninety: "90" });

export const plain = (w: string) => {
  const s = w.toLowerCase().replace(/[^a-z0-9']/g, "");
  return NUMBERS[s] ?? s;
};
export const split = (t: string) => t.trim().split(/\s+/).filter((w) => plain(w));

/** Words too small to warn about unless nothing else was lost. */
export const SMALL = new Set("a an and are as at be by for from in is it its of on or that the their this to was with you your".split(" "));

/**
 * Words the speech model gets wrong even with perfect hearing, such as its own spelling of a
 * drug name. They say nothing about the listener, so later comparisons treat them as correct.
 */
export function habits(said: string[], clean: string[]) {
  const known: Record<string, string> = {};
  if (said.length === clean.length) said.forEach((w, i) => { if (plain(w) !== plain(clean[i])) known[plain(clean[i])] = w; });
  return known;
}

/** Longest run of words both sides share, in order. Returns which words on each side matched. */
export function compare(said: string[], got: string[]) {
  const a = said.map(plain), b = got.map(plain);
  const L = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const keptA = a.map(() => false), keptB = b.map(() => false);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) { keptA[i++] = true; keptB[j++] = true; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return { said: keptA, got: keptB };
}

/**
 * Several transcripts of one clip, settled by vote. `best` is the one closest to the majority, where
 * hiding a loss counts double. A word is lost when most transcripts, or the one shown, lost it.
 */
export function vote(said: string[], transcripts: string[][]) {
  const kept = transcripts.map((t) => compare(said, t).said);
  const most = said.map((_, i) => kept.filter((k) => !k[i]).length > transcripts.length / 2);
  const apart = kept.map((k) => k.reduce((n, v, i) => n + (v === most[i] ? (v ? 2 : 1) : 0), 0));
  const best = Math.max(0, apart.indexOf(Math.min(...apart)));
  return { lost: most.map((m, i) => m || !kept[best]?.[i]), best };
}

/** A speech model stuck in a loop, or one that gave up. Its text means nothing, so it isn't shown. */
export function unreadable(text: string, confidence: number, said: number) {
  const w = split(text).map(plain);
  if (w.length < Math.max(1, said * 0.3) || w.length > said * 2 + 4 || confidence < -1.1) return true;
  for (let n = 1; n <= 4; n++)
    for (let i = 0; i + n * 4 <= w.length; i++) {
      const g = w.slice(i, i + n).join(" ");
      if ([1, 2, 3].every((k) => w.slice(i + n * k, i + n * (k + 1)).join(" ") === g)) return true;
    }
  return false;
}
