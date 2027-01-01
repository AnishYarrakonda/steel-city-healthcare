/** Moonshine tiny speech recognition (MIT), running on this device. */
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";

const LAYERS = 6, HEADS = 8, DIM = 36, START = 1, END = 2;
ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: mjsUrl };
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
ort.env.logLevel = "error";

let encoder: ort.InferenceSession, decoder: ort.InferenceSession, vocab: string[];

async function bytes(url: string, onBytes: (n: number) => void) {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url} returned ${r.status}`);
  const parts: Uint8Array[] = [], reader = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); n += value.length; onBytes(value.length);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

const ready = (async () => {
  const total = 28180947;
  let got = 0;
  const tick = (n: number) => { got += n; self.postMessage({ type: "progress", value: Math.min(1, got / total) }); };
  const [e, d, v] = await Promise.all([bytes("/model/encoder.onnx", tick), bytes("/model/decoder.onnx", tick), fetch("/model/vocab.json").then((r) => r.json())]);
  vocab = v;
  encoder = await ort.InferenceSession.create(e);
  decoder = await ort.InferenceSession.create(d);
  self.postMessage({ type: "ready" });
})();
ready.catch((e) => self.postMessage({ type: "failed", message: String(e?.message ?? e) }));

function text(ids: number[]) {
  const out: number[] = [], enc = new TextEncoder();
  for (const id of ids) {
    const t = vocab[id] ?? "", hex = /^<0x([0-9A-F]{2})>$/.exec(t);
    if (hex) out.push(parseInt(hex[1], 16)); else if (!/^<.*>$/.test(t)) out.push(...enc.encode(t.replaceAll("▁", " ")));
  }
  return new TextDecoder().decode(new Uint8Array(out)).trim();
}

/** Greedy decoding, or, when `forced` is given, how likely the model finds exactly those words. */
async function run(encoded: ort.Tensor, samples: number, forced?: number[]) {
  const past: Record<string, ort.Tensor> = {};
  for (let i = 0; i < LAYERS; i++)
    for (const a of ["decoder", "encoder"])
      for (const b of ["key", "value"]) past[`past_key_values.${i}.${a}.${b}`] = new ort.Tensor("float32", new Float32Array(0), [0, HEADS, 1, DIM]);
  const ids: number[] = [], scores: number[] = [], steps = forced ? forced.length : Math.ceil((samples / 16000) * 6.5) + 4;
  let last = START;
  for (let i = 0; i < steps; i++) {
    const r = await decoder.run({
      input_ids: new ort.Tensor("int64", BigInt64Array.of(BigInt(last)), [1, 1]),
      encoder_hidden_states: encoded, use_cache_branch: new ort.Tensor("bool", [i > 0]), ...past,
    });
    const l = r.logits.data as Float32Array;
    let best = 0;
    for (let k = 1; k < l.length; k++) if (l[k] > l[best]) best = k;
    let sum = 0;
    for (let k = 0; k < l.length; k++) sum += Math.exp(l[k] - l[best]);
    last = forced ? forced[i] : best;
    scores.push(l[last] - l[best] - Math.log(sum));
    if (last === END) break;
    ids.push(last);
    for (const k in past) if (i === 0 || k.includes("decoder")) past[k] = r[k.replace("past_key_values", "present")];
  }
  return { ids, scores };
}

// The model can hear the same clip differently when it starts a few milliseconds later, so it listens
// several times. These cover one step of its input filters, 24 ms.
const DELAYS = [0, 80, 160, 240, 320];

/** Token scores folded into one score per word: the word is only as sure as its weakest piece. */
function perWord(ids: number[], scores: number[]) {
  const words: { text: string; score: number }[] = [];
  let group: number[] = [], low = 0;
  const close = () => { if (group.length) words.push({ text: text(group), score: low }); };
  ids.forEach((id, i) => {
    if (vocab[id].startsWith("▁")) { close(); group = []; low = 0; }
    group.push(id); low = Math.min(low, scores[i]);
  });
  close();
  return words.filter((w) => /[a-z0-9]/i.test(w.text));
}

let newest = 0, queue: Promise<unknown> = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<{ id: number; audio: Float32Array; said?: number[] }>) => {
  newest = data.id;
  queue = queue.then(async () => {
    try {
      await ready;
      const copies = [];
      let words: ReturnType<typeof perWord> = [];
      for (const delay of DELAYS) {
        await new Promise((r) => setTimeout(r)); // let newer requests in, and drop this one if there are any
        if (data.id !== newest) throw new Error("replaced");
        const audio = new Float32Array(data.audio.length + delay);
        audio.set(data.audio, delay);
        const { last_hidden_state: h } = await encoder.run({ input_values: new ort.Tensor("float32", audio, [1, audio.length]) });
        const { ids, scores } = await run(h, audio.length);
        copies.push({ ids, text: text(ids), confidence: scores.reduce((a, b) => a + b, 0) / (scores.length || 1) });
        if (!delay && data.said) words = perWord(data.said, (await run(h, audio.length, [...data.said, END])).scores);
      }
      self.postMessage({ type: "result", id: data.id, copies, words });
    } catch (e) { self.postMessage({ type: "error", id: data.id, message: String(e) }); }
  });
};
