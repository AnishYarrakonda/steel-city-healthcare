import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Mic, Printer, Square, Volume2 } from "lucide-react";
import hearing from "./hearing.json";
import recordings from "./samples.json";
import model from "./wordmodel.json";
import { About } from "./About";
import { MAX_SECONDS, decode, play, record, stop } from "./audio";
import { activeRms, level, throughEars } from "./sound";
import { listen, modelState, type Heard } from "./speech";
import { Spectrogram, loudest } from "./Spectrogram";
import { SMALL, compare, habits, plain, split, unreadable, vote } from "./words";

type Slips = Record<string, string>;
type Clip = { key: string; audio: Float32Array; text?: string; ids?: number[]; habits?: Slips };
type Result = { got: string[]; risky: number[]; caught: number; lost: boolean };
const samples = recordings as { id: string; name: string; source: string; text: string; ids: number[]; slips: Slips }[];
const VOICES = [["In a quiet voice", 50], ["In a normal voice", 60], ["In a raised voice", 70]] as const;
const TABS = ["20s", "60s", "70s", "80+"];
const WHITE: [number, number, number] = [255, 255, 255], TINT: [number, number, number] = [244, 241, 234];

const bare = (w: string) => w.replace(/^[^\w]+|[^\w]+$/g, "");
const unique = (words: string[]) => [...new Set(words)];
/** Chance a listener caught each word. Fitted to answers typed by people with hearing loss. */
function chances(words: Heard["words"]) {
  const mean = words.reduce((a, w) => a + w.score, 0) / (words.length || 1);
  return words.map((w, i) => 1 / (1 + Math.exp(-(model.bias + model.score * Math.log1p(-w.score) + model.sentence * mean + model.position * (i / words.length)))));
}

/** The words to double-check, neighbours joined into phrases. Numbers first, then the least certain. */
function phrases(said: string[], risky: number[]) {
  if (risky.length > said.length * 0.6) return "all of it";
  const groups: number[][] = [];
  for (const i of [...risky].sort((a, b) => a - b)) if (groups.at(-1)?.at(-1) === i - 1) groups.at(-1)!.push(i); else groups.push([i]);
  const rank = (g: number[]) => (g.some((i) => /\d/.test(plain(said[i]))) ? -1 : Math.min(...g.map((i) => risky.indexOf(i))));
  groups.sort((a, b) => rank(a) - rank(b));
  const shown = unique(groups.slice(0, 3).map((g) => bare(g.map((i) => said[i]).join(" ")))), more = groups.slice(3).flat().length;
  return shown.join(", ") + (more ? ` and ${more} more` : "");
}

/** Settle what came through. Small words are only worth flagging when nothing else was lost. */
function settle({ copies, words }: Heard, said: string[], known: Slips): Result {
  const p = chances(words), clear = copies.filter((c) => !unreadable(c.text, c.confidence, said.length));
  const caught = p.reduce((a, b) => a + b, 0) / p.length;
  if (clear.length <= copies.length / 2) return { got: [], risky: [], caught, lost: true };
  const read = clear.map((c) => split(c.text).map((w) => known[plain(w)] ?? w)), v = vote(said, read);
  const lost = said.map((_, i) => i).filter((i) => v.lost[i]), big = lost.filter((i) => !SMALL.has(plain(said[i])));
  return { got: read[v.best], risky: (big.length ? big : lost).sort((a, b) => (p[a] ?? 0) - (p[b] ?? 0)), caught, lost: false };
}

export function App() {
  const engine = useSyncExternalStore(modelState.subscribe, modelState.get);
  const [clip, setClip] = useState<Clip>();
  const [source, setSource] = useState(samples[0].id);
  const [age, setAge] = useState("80+");
  const [worse, setWorse] = useState(false);
  const [db, setDb] = useState(60);
  const [result, setResult] = useState<Result>();
  const [note, setNote] = useState("");
  const [taping, setTaping] = useState<{ stop: () => void }>();
  const [seconds, setSeconds] = useState(0);
  const [at, setAt] = useState<{ side: "said" | "heard"; at: number } | null>(null);
  const cache = useRef(new Map<string, Result>());
  const mine = useRef<Clip>(undefined);
  const group = hearing.groups.find((g) => g.label === age)!;
  const loss = worse ? group.worse : group.typical;

  const open = useCallback((c?: Clip) => { stop(); setAt(null); setResult(undefined); setNote(""); setClip(c); }, []);

  useEffect(() => {
    if (source === "mine") return;
    let live = true;
    const s = samples.find((v) => v.id === source)!;
    open();
    fetch(`/samples/${s.id}.wav`).then((r) => r.arrayBuffer()).then(decode)
      .then((audio) => live && setClip({ key: s.id, audio, text: s.text, ids: s.ids, habits: s.slips }))
      .catch(() => live && setNote("That recording didn't load. Check your connection and pick it again."));
    return () => { live = false; };
  }, [source, open]);

  // Read a new recording clean first. That gives its transcript and the model's own slips, For the examples, its known slips are in samples.json.
  useEffect(() => {
    if (!clip || clip.habits) return;
    let live = true;
    listen(level(clip.audio)).then(({ copies }) => {
      if (!live) return;
      const first = split(copies[0].text), said = split(copies[vote(first, copies.map((c) => split(c.text))).best].text);
      const text = said.join(" "), own = copies.find((c) => split(c.text).join(" ") === text) ?? copies[0];
      if (said.length < 3 || unreadable(own.text, own.confidence, said.length)) return setNote("Couldn't make that out, even before any hearing loss. Try again, closer to the microphone.");
      const c = { ...clip, text, ids: own.ids, habits: Object.assign({}, ...copies.map((c) => habits(said, split(c.text)))) };
      mine.current = c;
      setClip(c);
    }, () => live && setNote("Couldn't read that recording. Try again."));
    return () => { live = false; };
  }, [clip]);

  const reached = useMemo(() => clip && throughEars(clip.audio, hearing.hz, loss, db), [clip, loss, db]);
  const key = clip && `${clip.key}/${age}/${worse}/${db}`;
  useEffect(() => {
    if (!clip?.ids || !clip.habits || !reached || !key) return setResult(undefined);
    const old = cache.current.get(key);
    if (old) return setResult(old);
    let live = true;
    setResult(undefined);
    listen(level(reached), clip.ids).then((heard) => {
      const r = settle(heard, split(clip.text!), clip.habits!);
      cache.current.set(key, r);
      if (live) setResult(r);
    }, () => live && setNote("The speech model stopped. Reload the page to try again."));
    return () => { live = false; };
  }, [clip, reached, key]);

  const scale = useMemo(() => (clip ? { peak: loudest(clip.audio), gain: 0.12 / (activeRms(clip.audio) || 1) } : { peak: 0, gain: 1 }), [clip]);
  const hear = (side: "said" | "heard", from = 0) => {
    const x = side === "said" ? clip?.audio : reached;
    if (!x) return;
    if (at?.side === side && from === 0) { stop(); setAt(null); return; }
    play(x, scale.gain, from, (t) => setAt(t === null ? null : { side, at: t }));
  };

  async function startTape() {
    stop(); setAt(null);
    try {
      const tape = await record(), t0 = Date.now();
      setSource("mine"); open(); setSeconds(0); setTaping(tape);
      const tick = setInterval(() => { const s = (Date.now() - t0) / 1000; setSeconds(Math.floor(s)); if (s >= MAX_SECONDS) tape.stop(); }, 200);
      try {
        const audio = await tape.clip;
        if (audio.length < 24000) setNote("That was too short. Say a full sentence."); else setClip({ key: `mine-${t0}`, audio });
      } catch { setNote("That recording couldn't be read. Try again."); }
      clearInterval(tick); setTaping(undefined);
    } catch { setSource("mine"); open(); setNote("No microphone. Allow it in your browser, or pick one of the recordings above."); }
  }

  const said = clip?.text ? split(clip.text) : [];
  const got = result?.got ?? [], risky = result?.risky ?? [];
  const same = compare(said, got), sample = samples.find((s) => s.id === source);
  // What the normal voice lost, to show what raising it did.
  const before = clip && db > 60 ? cache.current.get(`${clip.key}/${age}/${worse}/60`) : undefined, was = before?.risky ?? [];
  const fixed = unique(was.filter((w) => !risky.includes(w)).map((i) => bare(said[i])));
  // The estimate is off by about 26 points for a single sentence, so a percentage would look too exact.
  const tenths = Math.max(1, Math.min(9, Math.round((result?.caught ?? 0) * 10)));
  const busy = engine.phase === "loading" ? `Loading the speech model, ${Math.round(engine.progress * 100)}%` : "Listening";

  return (
    <>
      <div className="page">
        <header>
          <h1><img src="/favicon.svg" alt="" width="28" height="28" />Heard at 80 <span>What older patients may miss when you talk</span></h1>
          <nav><a href="#how">How it works</a><a href="https://github.com/AnishYarrakonda/steel-city-healthcare">Code</a></nav>
        </header>
        <main>
          <div className="tabs from" role="group" aria-label="What was said">
            <button aria-pressed={source === "mine"} onClick={() => { if (source !== "mine") { setSource("mine"); open(mine.current); } }}>Your voice</button>
            {samples.map((s) => <button key={s.id} aria-pressed={source === s.id} onClick={() => setSource(s.id)} disabled={!!taping}>{s.name}</button>)}
          </div>
          <div className="tabs to" role="group" aria-label="Listener's age">
            {TABS.map((t) => <button key={t} aria-pressed={age === t} onClick={() => setAge(t)}>{`Age ${t}`}</button>)}
          </div>

          <section className="panel said" aria-label="What was said">
            <p className="words" aria-live="polite">
              {taping ? <span className="quiet">Recording, {seconds} of {MAX_SECONDS} seconds</span>
                : note ? <span className="quiet">{note}</span>
                : clip?.text ? said.map((w, i) => <span key={i} ><span className={result && risky.includes(i) ? "gone" : ""}>{w}</span> </span>)
                : <span className="quiet">{clip ? busy : source === "mine" ? "Say one instruction you'd give a patient." : ""}</span>}
            </p>
            <Spectrogram audio={clip?.audio} peak={scale.peak} at={at?.side === "said" ? at.at : null} paper={WHITE} label="Sound as spoken. Play" onSeek={(t) => hear("said", t)} />
            <div className="tools">
              <button className={taping ? "main on" : "main"} onClick={() => (taping ? taping.stop() : startTape())}>{taping ? <Square /> : <Mic />}{taping ? "Stop" : "Record"}</button>
              <button onClick={() => hear("said")} disabled={!clip}>{at?.side === "said" ? <Square /> : <Volume2 />}{at?.side === "said" ? "Stop" : "Play"}</button>
              <select aria-label="How loud the speaker talks" value={db} onChange={(e) => setDb(+e.target.value)}>{VOICES.map(([n, v]) => <option key={v} value={v}>{n}</option>)}</select>
            </div>
          </section>

          <section className="panel heard" aria-label="What came through">
            <p className="words" aria-live="polite">
              {result ? result.lost ? said.map((w, i) => <span key={i} className="blank" aria-hidden>{w}</span>) : got.map((w, i) => <span key={i} className={same.got[i] ? "" : "wrong"}>{w} </span>)
                : engine.phase === "failed" ? <span className="quiet">The speech model didn't load. Reload the page to try again. You can still play both sounds.</span>
                : clip && !note && !taping ? <span className="quiet">{busy}</span> : null}
              {result?.lost && <span className="sr">Too little came through to write down.</span>}
            </p>
            <Spectrogram audio={reached} peak={scale.peak} at={at?.side === "heard" ? at.at : null} paper={TINT} label="Sound that gets through. Play" onSeek={(t) => hear("heard", t)} />
            <div className="tools">
              <button onClick={() => hear("heard")} disabled={!reached}>{at?.side === "heard" ? <Square /> : <Volume2 />}{at?.side === "heard" ? "Stop" : "Play"}</button>
              {reached && age !== "20s" && <span className="hint">Quiet on purpose</span>}
              <select aria-label="How well they hear for their age" value={worse ? "worse" : "typical"} onChange={(e) => setWorse(e.target.value === "worse")}>
                <option value="typical">Typical hearing</option><option value="worse">Hears worse than most</option>
              </select>
            </div>
          </section>

          {result && (
            <section className="sum">
              <p className="big">{result.lost ? "Too little came through to write down." : risky.length ? <>Double-check: {phrases(said, risky)}</> : "Every word came through."}</p>
              {risky.length > 0 && (
                <p>A person would catch an estimated <b>{tenths} in 10</b> words. The underlined ones are most at risk. <a href="#how">How we know</a></p>
              )}
              {before && (before.lost || was.length > 0) && <p>{before.lost && !result.lost ? "Raising your voice brought the words back." : fixed.length ? <>Raising your voice fixed: <b>{fixed.join(", ")}</b></> : "Raising your voice didn't help here. Try other words, or show it in writing."}</p>}
              <div className="acts">
                {db < 70 && (result.lost || risky.length > 0) && <button onClick={() => setDb(70)}>Try a raised voice</button>}
                <button onClick={() => window.print()}><Printer />Print it for them</button>
              </div>
            </section>
          )}
          {sample && <p className="credit">Source: CDC podcast “{sample.source}”, free at <a href="https://tools.cdc.gov/podcasts/">tools.cdc.gov</a>. CDC doesn't endorse this app.</p>}
        </main>
        <About />
      </div>
      <div className="card" aria-hidden>
        <p className="say">{said.map((w, i) => <span key={i} ><span className={result && risky.includes(i) ? "gone" : ""}>{w}</span> </span>)}</p>
        <p>{result && !result.lost && risky.length > 0 ? "Underlined words are easy to mishear. Point to them as you read this aloud." : "Point to each word as you read this aloud."}</p>
        <p>Then ask: “Can you tell me that back in your own words?”</p>
      </div>
    </>
  );
}
