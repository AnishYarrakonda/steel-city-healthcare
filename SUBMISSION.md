# Devpost submission

One block per box. The video link is blank until it's recorded.

## 1. Project name
```
Heard at 80
```

## 2. Elevator pitch
```
Say a medical instruction and find out which words an 80-year-old is likely to miss.
```

## 3. Thumbnail
`docs/thumbnail.png`

## 4. Project story
```markdown
Heard at 80 works like a translator, except the language you translate into is an age. You say a medical instruction. It shows, and plays, what reaches an 80-year-old.

Its first example is a real CDC recording that says "Three days or less is often enough." At 80, in a normal voice, a speech model hears "Greetings or less is often enough." The part that got lost is the number of days.

## Inspiration
In a survey of 100 outpatients aged 60 and over at a hospital in Cork, Ireland, 43 said they had misheard a doctor or nurse. People rarely know which word they missed, and the person talking has no way to tell either.

## What it does
- Records you, or plays CDC health recordings.
- Removes the sound that a typical person in their 20s, 60s, 70s or 80s can't hear.
- Lists the words to double-check and estimates the share a listener would catch.
- Turns the same clip up 10 decibels, like a raised voice, and says which words that fixed.
- Prints a large-type card with the risky words underlined and a question to check understanding.

Recordings never leave the browser.

## How it was built
The hearing levels come from CDC tests of 15,883 adults. The app splits sound into 20 bands and removes what falls below the listener's threshold. Moonshine, a small open speech model, runs in the browser and writes down what is left, five times. Words that most tries lost get flagged. A logistic regression, fitted in PyTorch, turns its certainty into the share of words caught.

## How it was tested
The Clarity Prediction Challenge published what people with hearing loss typed after hearing sentences. The model was fitted on 3,000 answers and tested on 897 others, from 15 listeners. Each was scored by a version that had never seen that person. Predicted and real scores had a correlation of 0.78. The error was about 26 points (root mean square).

The flagged words were tested on the same answers. That test was noisy, and the app flagged 86% of the words, which is too many. Listeners missed 48% of those and 11% of the rest.

## Challenges
A speech model is an unsteady listener. When sound is missing it makes up words, and starting the same clip 5 milliseconds later could give a different sentence. Counting the right words in one transcript said little about what people catch (correlation 0.31). Asking how likely the real words were worked much better. For picking the words to flag, a vote of five tries made the result steadier.

A background noise setting was built and then removed. The speech model failed in noise even with perfect hearing, so its answers would have been wrong.

## Limits
It assumes a quiet room and no hearing aid. The words on the right are one possible mishearing, and people often use context to do better. The test listeners wore hearing aids and heard British English in noise, so the exact use in the app hasn't been tested on people. It isn't a hearing test.

## What's next
Test it with older adults listening to real discharge instructions.
```

## 5. Built with
```
typescript, react, vite, onnx-runtime-web, moonshine, pytorch, python, web-audio-api, cdc-nhanes, vercel
```

## 6. Try it out
```
https://heard-at-80.vercel.app
https://github.com/AnishYarrakonda/steel-city-healthcare
```

## 7. Image gallery, in order
1. `docs/1-three-days-or-less.png`: "Three days or less" comes through as "Greetings or less" at 80.
2. `docs/2-quiet-voice.png`: The same sentence in a quiet voice.
3. `docs/3-harder-of-hearing.png`: Drug names, heard by someone whose hearing is worse than most at 80.
4. `docs/4-same-words-at-20.png`: The same drug names at 20.
5. `docs/5-checked-against-listeners.png`: CDC hearing data, and predictions against real listeners.

## 8. Video
Link:

Title
```
Heard at 80: what older patients may miss when you talk
```
Description
```
Say a medical instruction and find out which words an 80-year-old is likely to miss. Built for the Steel City Codes Healthcare Hackathon.
Try it: https://heard-at-80.vercel.app
Code: https://github.com/AnishYarrakonda/steel-city-healthcare
```
Visibility: Unlisted, unless the form asks for public.

## 9. Additional info
AI tools used
```
Claude was used in coding the app. Inside the app, Moonshine tiny (MIT) does the speech recognition, and a small logistic regression fitted for this project in PyTorch estimates the share of words caught.
```
Healthcare or accessibility barrier
```
Age-related hearing loss. Older patients mishear medical instructions, and the person speaking can't tell which words were lost.
```
Patient data
```
No patient data. Hearing levels are group figures from public CDC survey files. The listening test results are a public research dataset.
```
