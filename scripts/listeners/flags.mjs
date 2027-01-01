/**
 * Were the words the app would flag the ones listeners missed? Uses the app's own code to pick them.
 * A word counts as flagged when both ears lost it, and as missed when the listener didn't type it.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { SMALL, compare, plain, split, vote } from "../../src/words.ts";

const file = new URL("../../src/results.json", import.meta.url), count = { flagged: [0, 0], other: [0, 0] }, right = [], real = [];
for (const x of JSON.parse(readFileSync(process.argv[2]))) {
  const said = split(x.prompt), typed = compare(said, split(x.response)).said;
  const ears = ["l", "r"].map((side) => x.runs.filter((r) => r[0] === side).map((r) => split(r[2])));
  const [l, r] = ears.map((e) => vote(said, e).lost);
  said.forEach((w, i) => { if (!SMALL.has(plain(w))) { const c = l[i] && r[i] ? count.flagged : count.other; c[0]++; c[1] += !typed[i]; } });
  right.push(Math.max(...ears.map((e) => compare(said, e[0]).said.filter(Boolean).length / said.length)));
  real.push(x.correctness / 100);
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, a = mean(right), b = mean(real);
const sum = (f) => right.reduce((s, _, i) => s + f(right[i] - a, real[i] - b), 0);
const round = (v) => Math.round(v * 100) / 100, out = {
  ...JSON.parse(readFileSync(file)), transcript_correlation: round(sum((p, q) => p * q) / Math.sqrt(sum((p) => p * p) * sum((_, q) => q * q))),
  flagged: { words: count.flagged[0], missed: round(count.flagged[1] / count.flagged[0]) }, other: { words: count.other[0], missed: round(count.other[1] / count.other[0]) },
};
writeFileSync(file, JSON.stringify(out));
console.log(out.flagged, out.other, out.transcript_correlation);
