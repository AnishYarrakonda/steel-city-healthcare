export type Copy = { ids: number[]; text: string; confidence: number };
/** What the model wrote each time it listened, and how likely it found each intended word. */
export type Heard = { copies: Copy[]; words: { text: string; score: number }[] };
type State = { phase: "loading" | "ready" | "failed"; progress: number };

const worker = new Worker(new URL("./speech.worker.ts", import.meta.url), { type: "module" });
const waiting = new Map<number, { ok: (h: Heard) => void; no: (e: Error) => void }>();
const listeners = new Set<() => void>();
let next = 0, state: State = { phase: "loading", progress: 0 };
const set = (s: Partial<State>) => { state = { ...state, ...s }; listeners.forEach((l) => l()); };

worker.onerror = () => set({ phase: "failed" });
worker.onmessage = ({ data }) => {
  if (data.type === "progress") set({ progress: data.value });
  else if (data.type === "ready") set({ phase: "ready", progress: 1 });
  else if (data.type === "failed") { set({ phase: "failed" }); waiting.forEach((w) => w.no(new Error(data.message))); waiting.clear(); }
  else {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.type === "error") w?.no(new Error(data.message)); else w?.ok(data);
  }
};

export const modelState = { subscribe: (l: () => void) => (listeners.add(l), () => void listeners.delete(l)), get: () => state };

/** Write down what the audio says. Pass the intended words to also score how well each one survived. */
export function listen(audio: Float32Array, said?: number[]) {
  return new Promise<Heard>((ok, no) => { const id = next++; waiting.set(id, { ok, no }); worker.postMessage({ id, audio, said }); });
}
