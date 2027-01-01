import results from "./results.json";
import { HearingChart, TestChart } from "./Charts";

export function About() {
  return (
    <section id="how" className="how">
      <h2>How it works</h2>
      <div className="cols">
        <div>
          <HearingChart />
          <h3>Take away the sound</h3>
          <p>Age takes high pitches first, and that is where s, f, t and th live. The CDC tested the hearing of 15,883 adults between 1999 and 2018. The app uses the typical result for each age to remove the parts of your voice that fall below what they can hear. In a quiet room, typical hearing at 60 or 70 still gets every example. At 80 it doesn't.</p>
        </div>
        <div>
          <TestChart />
          <h3>Check it against people</h3>
          <p>A speech model listens to what is left and writes it down. It does this five times and flags the words that most tries lost. A second, much smaller model turns its certainty into a share of words caught. That share was tested on {results.sentences} sentences typed out by {results.listeners} people with hearing loss. Each was scored by a version that had never seen that person. Correlation {results.correlation}, where 1 is perfect. Its error was about {Math.round(results.rmse)} points, and it guesses too high in the middle of the chart.</p>
        </div>
      </div>
      <h3>What it can't tell you</h3>
      <ul>
        <li>The words on the right are one way to mishear it. A person may hear something else, or use context to get it right.</li>
        <li>It can warn about a word that gets through. In the same test, which was noisy, it flagged {Math.round((results.flagged.words / (results.flagged.words + results.other.words)) * 100)}% of words. Listeners missed {Math.round(results.flagged.missed * 100)}% of those and {Math.round(results.other.missed * 100)}% of the rest.</li>
        <li>It assumes a quiet room and no hearing aid. Clinics are noisier, so expect worse. The people in the test heard British English through hearing aids, in noise.</li>
        <li>It isn't a hearing test. Two people the same age can hear very differently.</li>
      </ul>
      <h3>Your voice stays here</h3>
      <p>Everything runs in this browser tab. Recordings are never uploaded or saved.</p>
      <footer>
        <p>Sources: <a href="https://wwwn.cdc.gov/nchs/nhanes/">CDC NHANES hearing tests</a>, <a href="https://zenodo.org/records/17045970">Clarity Prediction Challenge 2</a>, <a href="https://tools.cdc.gov/podcasts/">CDC podcasts</a>, <a href="https://github.com/moonshine-ai/moonshine">Moonshine</a> speech model.</p>
        <p>Built by Anish Yarrakonda</p>
      </footer>
    </section>
  );
}
