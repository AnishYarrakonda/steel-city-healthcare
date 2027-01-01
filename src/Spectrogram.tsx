import { useEffect, useRef } from "react";
import { spectrogram } from "./sound";

const COLS = 960, ROWS = 144, RANGE = 58;

/** A picture of the sound: time runs left to right, pitch bottom to top. Click to play from there. */
export function Spectrogram({ audio, peak, at, label, paper, onSeek }: {
  audio?: Float32Array; peak: number; at: number | null; label: string; paper: [number, number, number]; onSeek: (at: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    const img = g.createImageData(COLS, ROWS), s = audio && spectrogram(audio, COLS, ROWS), ink = [22, 32, 29];
    for (let c = 0; c < COLS; c++)
      for (let r = 0; r < ROWS; r++) {
        const v = s ? Math.max(0, Math.min(1, 1 + (s[c * ROWS + r] - peak) / RANGE)) ** 1.15 : 0, i = ((ROWS - 1 - r) * COLS + c) * 4;
        for (let k = 0; k < 3; k++) img.data[i + k] = paper[k] + (ink[k] - paper[k]) * v;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  }, [audio, peak, paper]);
  return (
    <button className="spec" aria-label={label} disabled={!audio}
      onClick={(e) => { const b = ref.current!.getBoundingClientRect(); onSeek(e.detail ? Math.max(0, Math.min(0.98, (e.clientX - b.left) / b.width)) : 0); }}>
      <span className="pitch" aria-hidden><span>High</span><span>Low</span></span>
      <span className="pic"><canvas ref={ref} width={COLS} height={ROWS} />{at !== null && <i style={{ left: `${at * 100}%` }} />}</span>
    </button>
  );
}
export const loudest = (x: Float32Array) => spectrogram(x, COLS, ROWS).reduce((a, b) => Math.max(a, b), -120);
