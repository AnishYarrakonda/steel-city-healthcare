/** Hearing loss simulation and the signal helpers around it. Runs on 16 kHz mono audio. */
export const RATE = 16000;
const N = 512, HOP = 128, BINS = N / 2 + 1;
const WIN = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
const WIN_SUM = WIN.reduce((a, b) => a + b, 0);

/** Quietest free-field level a young, healthy ear can hear, in dB SPL (ISO 389-7). */
const QUIET_HZ = [125, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000];
const QUIET_DB = [22.1, 11.4, 4.4, 2.4, 2.4, 2.4, -1.3, -5.8, -5.4, 4.3, 12.6];

const BANDS = Array.from({ length: 20 }, (_, i) => 100 * 2 ** (i / 3)).filter((c) => c < (RATE / 2) * 0.95);

/** How much each FFT bin belongs to each third-octave band. Rows sum to 1. */
const WEIGHTS = Array.from({ length: BINS }, (_, k) => {
  const f = (k * RATE) / N;
  const row = BANDS.map((c) => Math.max(0, 1 - Math.abs(Math.log2(Math.max(f, 20)) - Math.log2(c)) * 3));
  if (f < BANDS[0]) row[0] = 1;
  if (f > BANDS[BANDS.length - 1]) row[row.length - 1] = 1;
  const s = row.reduce((a, b) => a + b, 0) || 1;
  return row.map((v) => v / s);
});

function interpLog(hz: number[], db: number[], at: number) {
  if (at <= hz[0]) return db[0];
  for (let i = 1; i < hz.length; i++) {
    if (at <= hz[i]) {
      const t = Math.log2(at / hz[i - 1]) / Math.log2(hz[i] / hz[i - 1]);
      return db[i - 1] + t * (db[i] - db[i - 1]);
    }
  }
  return db[db.length - 1];
}

function fft(re: Float64Array, im: Float64Array, inverse: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len, half = len >> 1;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(ang * k), s = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const j = i + half, tr = re[j] * c - im[j] * s, ti = re[j] * s + im[j] * c;
        re[j] = re[i] - tr; im[j] = im[i] - ti; re[i] += tr; im[i] += ti;
      }
    }
  }
}

/** Loudness of the talking parts only, so pauses don't drag the level down. */
export function activeRms(x: Float32Array) {
  const w = 400, p: number[] = [];
  for (let i = 0; i + w <= x.length; i += w) {
    let s = 0;
    for (let j = i; j < i + w; j++) s += x[j] * x[j];
    p.push(s / w);
  }
  const top = Math.max(...p, 0), on = p.filter((v) => v > top * 1e-3);
  return on.length ? Math.sqrt(on.reduce((a, b) => a + b, 0) / on.length) : 0;
}

/**
 * Turn speech into what reaches a listener with the given hearing test.
 * Sound under the listener's threshold disappears. Sound above it comes back faster than
 * normal as it gets louder, which is how inner-ear hearing loss behaves.
 */
export function throughEars(x: Float32Array, hz: number[], loss: number[], speechDb: number): Float32Array {
  const unit = 10 ** ((speechDb - 94) / 20) / (activeRms(x) || 1);
  const lossAt = BANDS.map((c) => interpLog(hz, loss, c)), quietAt = BANDS.map((c) => interpLog(QUIET_HZ, QUIET_DB, c));
  const pad = N / 2, total = Math.ceil((x.length + N) / HOP) * HOP + N;
  const src = new Float64Array(total), out = new Float64Array(total), norm = new Float64Array(total);
  for (let i = 0; i < x.length; i++) src[i + pad] = x[i] * unit;
  const re = new Float64Array(N), im = new Float64Array(N), gain = new Float64Array(BANDS.length);
  for (let at = 0; at + N <= total; at += HOP) {
    for (let i = 0; i < N; i++) { re[i] = src[at + i] * WIN[i]; im[i] = 0; }
    fft(re, im, false);
    for (let b = 0; b < BANDS.length; b++) {
      let power = 0;
      for (let k = 0; k < BINS; k++) if (WEIGHTS[k][b] > 0.5) power += (re[k] * re[k] + im[k] * im[k]) / (WIN_SUM * WIN_SUM);
      const above = 10 * Math.log10((power * 2) / 1.5 + 1e-20) + 94 - quietAt[b];
      const heard = above >= 100 ? above : ((above - lossAt[b]) * 100) / Math.max(100 - lossAt[b], 5);
      gain[b] = heard > 0 ? Math.min(1, 10 ** ((heard - above) / 20)) : 1e-4;
    }
    for (let k = 0; k < BINS; k++) {
      let g = 0;
      for (let b = 0; b < BANDS.length; b++) g += WEIGHTS[k][b] * gain[b];
      re[k] *= g; im[k] *= g;
      if (k > 0 && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; }
    }
    fft(re, im, true);
    for (let i = 0; i < N; i++) { out[at + i] += (re[i] / N) * WIN[i]; norm[at + i] += WIN[i] * WIN[i]; }
  }
  const y = new Float32Array(x.length);
  for (let i = 0; i < y.length; i++) y[i] = out[i + pad] / (norm[i + pad] || 1) / unit;
  return y;
}

/** Same loudness for every clip before it goes to the speech model. */
export function level(x: Float32Array, target = 0.05) {
  const g = target / (activeRms(x) + 1e-9);
  return x.map((v) => Math.max(-1, Math.min(1, v * g)));
}

/** Cut silence from both ends, leaving a short breath. */
export function trim(x: Float32Array) {
  const w = 400;
  let peak = 0;
  const p: number[] = [];
  for (let i = 0; i + w <= x.length; i += w) {
    let s = 0;
    for (let j = i; j < i + w; j++) s += x[j] * x[j];
    p.push(s / w); peak = Math.max(peak, s / w);
  }
  const first = p.findIndex((v) => v > peak * 0.01), last = p.findLastIndex((v) => v > peak * 0.01);
  return first < 0 ? x : x.slice(Math.max(0, first * w - 2400), Math.min(x.length, (last + 1) * w + 2400));
}

/** Spectrogram in dB, columns by rows, lowest pitch first. `ref` keeps two pictures on one scale. */
export function spectrogram(x: Float32Array, cols: number, rows: number) {
  const out = new Float32Array(cols * rows), re = new Float64Array(N), im = new Float64Array(N);
  for (let c = 0; c < cols; c++) {
    const mid = Math.round(((c + 0.5) / cols) * x.length) - N / 2;
    for (let i = 0; i < N; i++) { re[i] = (x[mid + i] || 0) * WIN[i]; im[i] = 0; }
    fft(re, im, false);
    for (let r = 0; r < rows; r++) {
      const lo = (r / rows) * (BINS - 1), k = Math.floor(lo), t = lo - k;
      const a = re[k] ** 2 + im[k] ** 2, k2 = Math.min(k + 1, BINS - 1), b = re[k2] ** 2 + im[k2] ** 2;
      out[c * rows + r] = 10 * Math.log10(a + (b - a) * t + 1e-12);
    }
  }
  return out;
}
