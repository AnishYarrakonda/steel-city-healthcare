import { useState, type PointerEvent } from "react";
import hearing from "./hearing.json";
import results from "./results.json";

const INK = "#16201d", MUTED = "#5a6560", GRID = "#e4e7e5", MARK = "#b23c0c", FONT = 13;

export function HearingChart() {
  const [on, setOn] = useState<number>();
  const W = 560, H = 320, L = 46, R = 64, T = 16, B = 44;
  const shown = ["20s", "60s", "70s", "80+"].map((l) => hearing.groups.find((g) => g.label === l)!);
  const x = (hz: number) => L + (Math.log2(hz / 500) / 4) * (W - L - R), y = (db: number) => T + (db / 80) * (H - T - B);
  const tone = ["#a9b2ae", "#7d8984", "#4b5752", MARK];
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W;
    setOn(hearing.hz.map((h, i) => [Math.abs(x(h) - px), i]).sort((a, b) => a[0] - b[0])[0][1]);
  };
  const khz = (h: number) => (h < 1000 ? `${h} Hz` : `${h / 1000} kHz`);
  return (
    <figure>
      <figcaption><b>The quietest sound people can hear, by age</b><br />Typical better ear, in decibels. Lower on the chart is worse.</figcaption>
      <div className="plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Hearing gets worse with age, most of all at high pitch. At 80 and older the typical person needs 25 decibels at 500 hertz and 75 at 8 kilohertz." onPointerMove={move} onPointerLeave={() => setOn(undefined)} fontSize={FONT}>
          {[0, 20, 40, 60, 80].map((d) => <g key={d}><line x1={L} x2={W - R} y1={y(d)} y2={y(d)} stroke={GRID} /><text x={L - 10} y={y(d) + 4} textAnchor="end" fill={MUTED}>{d}</text></g>)}
          {[500, 1000, 2000, 4000, 8000].map((h) => <text key={h} x={x(h)} y={H - 18} textAnchor="middle" fill={MUTED}>{khz(h)}</text>)}
          {on !== undefined && <line x1={x(hearing.hz[on])} x2={x(hearing.hz[on])} y1={T} y2={H - B} stroke={MUTED} />}
          {shown.map((g, k) => (
            <g key={g.label}>
              <polyline points={g.typical.map((v, i) => `${x(hearing.hz[i])},${y(v)}`).join(" ")} fill="none" stroke={tone[k]} strokeWidth={k === 3 ? 3 : 2} strokeLinejoin="round" />
              {on !== undefined && <circle cx={x(hearing.hz[on])} cy={y(g.typical[on])} r={4.5} fill={tone[k]} stroke="#fff" strokeWidth={2} />}
              <text x={W - R + 10} y={y(g.typical[6]) + 4} fill={INK} fontWeight={k === 3 ? 700 : 400}>{g.label}</text>
            </g>
          ))}
        </svg>
        {on !== undefined && <div className="tip" style={{ left: `${(x(hearing.hz[on]) / W) * 100}%` }} data-flip={on > 3 || undefined}><b>{khz(hearing.hz[on])}</b>{shown.map((g) => <span key={g.label}>{g.label}: {g.typical[on]} dB</span>)}</div>}
      </div>
    </figure>
  );
}

export function TestChart() {
  const [on, setOn] = useState<number>();
  const W = 560, H = 320, L = 52, R = 16, T = 16, B = 44;
  const x = (v: number) => L + v * (W - L - R), y = (v: number) => H - B - v * (H - T - B), pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <figure>
      <figcaption><b>Words the model predicted, against words listeners caught</b><br />Each dot is about {results.bins[0][2]} sentences. On the line is a perfect guess.</figcaption>
      <div className="plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Ten groups of sentences. Predicted and actual: ${results.bins.map((b) => `${pct(b[0])} and ${pct(b[1])}`).join(", ")}.`} fontSize={FONT} onPointerLeave={() => setOn(undefined)}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={GRID} /><text x={L - 10} y={y(v) + 4} textAnchor="end" fill={MUTED}>{pct(v)}</text><text x={x(v)} y={H - 24} textAnchor={v === 1 ? "end" : "middle"} fill={MUTED}>{pct(v)}</text></g>)}
          <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" fill={MUTED}>Predicted</text>
          <text x={L + 8} y={T + 18} fill={MUTED}>Caught</text>
          <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke={MUTED} strokeWidth={1} />
          {results.bins.map((b, i) => <g key={i} onPointerEnter={() => setOn(i)}><circle cx={x(b[0])} cy={y(b[1])} r={16} fill="transparent" /><circle cx={x(b[0])} cy={y(b[1])} r={on === i ? 7 : 5.5} fill={MARK} stroke="#fff" strokeWidth={2} /></g>)}
        </svg>
        {on !== undefined && <div className="tip" style={{ left: `${(x(results.bins[on][0]) / W) * 100}%` }} data-flip={results.bins[on][0] > 0.5 || undefined}><b>{pct(results.bins[on][1])} caught</b><span>{pct(results.bins[on][0])} predicted</span></div>}
      </div>
    </figure>
  );
}
