import { RATE, trim } from "./sound";

let ctx: AudioContext | undefined, node: AudioBufferSourceNode | undefined;
export const MAX_SECONDS = 12;
const context = () => (ctx ??= new AudioContext());

export async function decode(data: ArrayBuffer): Promise<Float32Array> {
  const raw = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(data);
  const mono = new Float32Array(raw.length);
  for (let c = 0; c < raw.numberOfChannels; c++) raw.getChannelData(c).forEach((v, i) => (mono[i] += v / raw.numberOfChannels));
  return mono;
}

export function stop() {
  if (!node) return;
  const n = node;
  node = undefined;
  n.onended = null;
  n.stop();
}

/** Play from a point in the clip. `onTick` gets the position from 0 to 1, or null when it ends. */
export function play(x: Float32Array, gain: number, from: number, onTick: (at: number | null) => void) {
  stop();
  const c = context(), b = c.createBuffer(1, x.length, RATE), n = c.createBufferSource(), g = c.createGain();
  void c.resume();
  b.getChannelData(0).set(x);
  n.buffer = b; g.gain.value = gain;
  n.connect(g).connect(c.destination);
  const t0 = c.currentTime;
  node = n;
  n.onended = () => { if (node === n) { node = undefined; onTick(null); } };
  n.start(0, from * b.duration);
  const step = () => {
    if (node !== n) return;
    onTick(Math.min(1, from + (c.currentTime - t0) / b.duration));
    requestAnimationFrame(step);
  };
  step();
}

/** Record from the microphone. Nothing is sent anywhere. */
export async function record() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const rec = new MediaRecorder(stream), parts: Blob[] = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  const clip = new Promise<Float32Array>((ok, no) => {
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      try { ok(trim((await decode(await new Blob(parts, { type: rec.mimeType }).arrayBuffer())).slice(0, (MAX_SECONDS + 1) * RATE))); } catch (e) { no(e); }
    };
  });
  rec.start();
  return { clip, stop: () => rec.state !== "inactive" && rec.stop() };
}
