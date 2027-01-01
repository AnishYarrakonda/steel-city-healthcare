# Heard at 80

Say a medical instruction and find out which words an 80-year-old is likely to miss.

**Live: [heard-at-80.vercel.app](https://heard-at-80.vercel.app)**

![A CDC recording says "Three days or less". At 80, it comes through as "Greetings or less".](docs/1-three-days-or-less.png)

## Try it in 30 seconds

1. Open the link. It starts on a real CDC recording about opioid prescriptions, heard at 80.
2. Press Play on both sides.
3. Press Record and say an instruction you'd give a patient, or switch the age.

## What it does

- **Translates your voice into an age.** Pick 20s, 60s, 70s or 80+. The right side shows and plays what gets through.
- **Points at the words to worry about.** In the opening example they are "Three days", which is the part that matters.
- **Lets you test a fix.** Turn the same clip up 10 decibels, like a raised voice, and it says which words that fixed.
- **Prints a card.** Large type, risky words underlined, and a question to check they understood.

| A quiet voice: "Three days or less" becomes "We do a lot" | Drug names at 20, all correct |
|---|---|
| ![](docs/2-quiet-voice.png) | ![](docs/4-same-words-at-20.png) |

## How it works

```mermaid
flowchart LR
  A[Your voice] --> B[Hearing loss simulation]
  N[CDC hearing tests by age] --> B
  B --> C[Speech model]
  C --> D[Words that came through]
  A --> E[Speech model] --> F[Words you said]
  F --> C
  C --> G[Word model] --> H[Share of words caught]
```

1. **Hearing.** Sound is split into 20 bands. Anything below the listener's threshold disappears. Louder sound comes back faster than normal, which is how inner-ear hearing loss behaves. Thresholds are the survey-weighted median of the better ear for each age, from 15,883 adults tested by the CDC.
2. **Listening.** [Moonshine tiny](https://github.com/moonshine-ai/moonshine) (28 MB) writes down what is left, five times, each starting a few milliseconds later. A word is flagged when most tries lost it, or when the one shown did. It runs in the browser, so recordings never leave the device.
3. **Scoring.** The same model is then asked how likely it finds the words you actually said. A logistic regression, fitted in PyTorch, turns that into the share of words a listener would catch.

**The hard part** was that a speech model is an unsteady listener. When sound is missing it makes up words, and the same clip started 5 milliseconds later could give a different sentence.

- To estimate how much gets through, counting the right words in one transcript was a poor guide (correlation 0.31). Asking the model how likely the real sentence was raised that to 0.78.
- To pick the words to flag, the app takes a vote of five tries. Replayed through a simulated microphone, two of the three examples then flagged the same words. The third, a single word, came through clean.

## How it was tested

The [second Clarity Prediction Challenge](https://claritychallenge.org/docs/cpc2/cpc2_intro) published what people with hearing loss typed after hearing a sentence, along with their hearing tests. The model was fitted on 3,000 of those answers and tested on 897 others from 15 listeners, using the challenge's own split. No test listener was in the training data for their part of the test. The version in the app was then fitted on all 3,897 answers.

| | |
|---|---|
| Correlation between predicted and real share of words caught | 0.78 |
| Error (root mean square) | 25.5 points |
| Words the app would flag that listeners missed | 48% of 4,402 |
| Words it wouldn't flag that listeners missed | 11% of 726 |

The app flags far too much on this test, 86% of words, because the clips are noisy and the speech model struggles in noise more than people do. So a flag here says little, and a word without one is usually safe. Small words such as "the" are left out of both counts.

For scale, the [published results](https://claritychallenge.org/docs/cpc2/cpc2_results) run from 25.1 points for the best entry to 28.7 for the standard hearing model beHASPI. This isn't an official entry: the answers were already public, and the three inputs were chosen after looking at them.

![Chart of predicted against actual share of words caught](docs/5-checked-against-listeners.png)

**A mistake it made:** for "but the analysis is much the same" it predicted 92% of words caught. The listener typed nothing.

## Limits

- The transcript on the right is one possible mishearing. People use context and often do better.
- It assumes a quiet room and no hearing aid. A noise setting was built and removed, because the speech model failed in noise even with perfect hearing.
- The test sentences were British English heard through hearing aids in noise. The app's use, unaided speech in quiet, hasn't been tested on people.
- "Hears worse than most" uses the 75th percentile at each pitch, so it is a worse-than-most profile and not one measured person.
- It isn't a hearing test or medical advice.

## Run it

```bash
git clone https://github.com/AnishYarrakonda/steel-city-healthcare
cd steel-city-healthcare
npm install
npm run dev
npm test
```

`scripts/build_hearing.py` rebuilds the CDC hearing table. `scripts/listeners/` scores the Clarity answers, trains the word model and tests the flagged words.

## Data

| Source | Used for | Terms |
|---|---|---|
| [CDC NHANES](https://wwwn.cdc.gov/nchs/nhanes/) audiometry, 1999 to 2018 | Typical hearing by age. Only group figures are stored | Public domain |
| [Clarity CPC2](https://zenodo.org/records/17045970) | Fitting and testing the word model. No audio is included or played | CC BY-SA 4.0, speech under its own licence |
| [CDC podcasts](https://tools.cdc.gov/podcasts/) | Example recordings, trimmed | Public domain, free from CDC. CDC doesn't endorse this project |

Background: older patients do report this. In [a survey of 100 outpatients aged 60 and over](https://pmc.ncbi.nlm.nih.gov/articles/PMC5824266/) at one Irish hospital, 43 said they had misheard a doctor or nurse. [Fontan and colleagues (2017)](https://pubs.asha.org/doi/10.1044/2017_JSLHR-S-16-0269) showed that speech recognition run on simulated age-related hearing loss tracks how many words people understand.

## AI tools used

Claude was used in coding the app. Moonshine tiny is the speech recognition model inside it.

## Credits

[Moonshine](https://github.com/moonshine-ai/moonshine) (MIT), [ONNX Runtime Web](https://onnxruntime.ai) (MIT), [React](https://react.dev) (MIT), [Lucide](https://lucide.dev) icons (ISC), [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) by the Braille Institute (OFL).

Built by Anish Yarrakonda
