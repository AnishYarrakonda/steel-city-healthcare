import test from "node:test";
import assert from "node:assert/strict";
import { RATE, activeRms, throughEars } from "../src/sound.ts";
import { compare, split, unreadable, habits, vote } from "../src/words.ts";
import { readFileSync } from "node:fs";

const hearing = JSON.parse(readFileSync(new URL("../src/hearing.json", import.meta.url)));
const old = hearing.groups.at(-1).typical, none = old.map(() => 0);
const tone = (hz) => Float32Array.from({ length: RATE }, (_, i) => 0.1 * Math.sin((2 * Math.PI * hz * i) / RATE));
const drop = (hz, loss, db) => 20 * Math.log10(activeRms(throughEars(tone(hz), hearing.hz, loss, db).slice(2000, 14000)) / activeRms(tone(hz)));

test("perfect hearing leaves sound within 1 dB", () => { for (const hz of [250, 1000, 4000]) assert.ok(Math.abs(drop(hz, none, 60)) < 1); });
test("at 80, high pitches lose more than low ones", () => { assert.ok(drop(4000, old, 60) < drop(500, old, 60) - 15); });
test("a tone under the listener's threshold disappears", () => { assert.ok(drop(6000, old, 50) < -60); });
test("loud sound loses less than soft sound", () => { assert.ok(drop(1000, old, 80) > drop(1000, old, 50) + 5); });
test("numbers match whether spelled or written as digits", () => { assert.deepEqual(compare(split("Three days"), split("3 days.")).said, [true, true]); });
test("finds the words that changed", () => { assert.deepEqual(compare(split("Ask if tests will"), split("Ask if pests will")).said, [true, true, false, true]); });
test("looping or empty output is not shown as a transcript", () => {
  assert.ok(unreadable("", 0, 10)); assert.ok(unreadable("nineteen times nineteen times nineteen times nineteen times", -0.2, 10));
  assert.ok(!unreadable("Three days or less is often enough.", -0.1, 7));
});
test("the model's own spelling slips don't count against the listener", () => { assert.deepEqual(habits(["and", "naproxen."], ["and", "neproxine."]), { neproxine: "naproxen." }); });
test("most listens decide which words are lost, and the closest transcript is shown", () => {
  const v = vote(split("Three days or less"), ["Created or less", "Greetings or less", "Three days or left"].map(split));
  assert.deepEqual(v, { lost: [true, true, false, false], best: 0 });
});
