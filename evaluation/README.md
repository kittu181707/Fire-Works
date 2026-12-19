# How we evaluated Overhear

## The question

If two calls are close together, does checking the unit and the direction of the reply prevent an incorrect link? How often does that rule miss a real reply when speech recognition gets a name wrong?

We tested the local pipeline without a cloud model or reviewer corrections. These are development exercises. There are no human participants or field recordings in these results.

## Six new scripts

[Inputs and labels](exercises.json) · [Runner](run.mjs) · [Raw transcripts, decisions and timings](results.json)

Each exercise has a different script and three transmissions on two 19-second tracks. Windows SAPI rendered English speech using David and Zira at varying rates. We used a fixed pseudorandom seed of 2217 for uniform noise. Each row in the input gives the start time in seconds, channel, text, and for scored calls, expected type and sender. The final field of an exercise is the zero-based row of the uniquely answered call or null. The scoring labels stay outside the recognizer and matcher.

| Exercise | Difficult condition | Expected reply target | Nearest completed call | Overhear suggestion | Unresolved calls |
| --- | --- | --- | --- | --- | ---: |
| Depot | Overlap, wrong-unit reply | Engine 5 | Wrong clip, unknown speaker | Engine 5 | 1 |
| Harbor | Noise ±0.002 | Truck 7 | Truck 7 | Withheld | 2 |
| School | Overlap and bare “Copy” | Ambiguous | Rescue 3 | Withheld | 2 |
| Quarry | Repeated requests, noise ±0.004 | Ambiguous | Second Engine 6 request | Withheld | 2 |
| Station | No acknowledgment | None | Withheld | Withheld | 1 |
| Market | Late reply, noise ±0.003 | Truck 8 | Right clip, unknown speaker | Withheld | 1 |

**The important tradeoff.** Both methods use the same detected transmissions. The baseline pairs each detected acknowledgment with the most recently finished call, regardless of addressee. Overhear requires directional evidence and a unique compatible call. Under the strict score requiring correct sender identity, the baseline proposed five links, one correct and four failing the score. One of those four, Market, picked the right clip but lacked the sender. Under clip-only scoring the baseline has two correct and three wrong. Overhear proposed one correct link, zero incorrect links and withheld two valid links under either score. Nine calls remained without a proposed reply. No automated decision counts as a human confirmation.

**Detection.** We found all ten requests and Maydays by channel, event type and onset within one second. Seven had the correct speaker. Three failed the strict score because the recognized sender was unknown. In the JSON those three count as both a missed labeled event and an unmatched prediction. The four Mayday clips were detected, three with the correct unit. We separately ran the extractor and matcher on the scripts with the same timestamps. With the reference words, all three explicit replies linked correctly and all three ambiguous or missing cases stayed unresolved.

**Failure analysis.** “Rescue two” became “rescue to,” “Ladder six” became “latter six,” and “Truck eight” became “truck aid.” We did not substitute the intended unit. These runs exposed another issue where “medical support” was interpreted as a second identifier beginning with “medic.” We corrected the parser and added a [regression test](../tests/extract.test.mjs) before the reported run. These scripts are not a held-out test set.

**Timing.** Each elapsed field measures two sequential channel decodes including extraction and matching. Model initialization is included in the first run. Processing time does not measure how long an instructor takes. On this Windows ARM64 machine with Node 24, the median was 2.067 seconds and the maximum was 9.064 seconds. Different voices, hardware and load will change the results.

## Reproduce

After following the [local setup](../README.md#run-the-full-workspace), run `node evaluation/run.mjs` on Windows with SAPI installed. It regenerates results.json. Run `npm run benchmark` for the separate [four original variations](../benchmark.json), which reuse one Mayday. Keep the two sets separate.

## Human review study · protocol only

We have **no measured human speedup**. Use the following procedure with consenting volunteers and store their data outside this repository.

1. Ask speakers to record fictional exercises on synchronized channels. Vary speakers, accents, overlap, repetition and background noise. Obtain separate permission before publishing any recording. Use new wording and reserve the unseen test set before tuning.
2. Have two reviewers agree on the start times, call types, sender identities and admissible reply IDs before timing. Mark genuinely ambiguous cases. Freeze the labels and anonymize participant IDs.
3. Give each participant a short practice task. Randomly assign half to manual review first, half to Overhear first. Swap exercise sets across participants. Each person hears a given exercise only once.
4. Manual review uses synchronized audio controls and a blank worksheet. Assisted review uses the same audio plus Overhear. Start timing when the files open, include processing and corrections, and stop when the participant submits their call list, timestamps and matches. Keep missing and uncertain responses.
5. Use the [blank worksheet](review-template.csv). Report participant count, per-participant paired median times, processing separately, wrong links, missed calls, unresolved calls and exact denominators. Include every completed trial and explain exclusions. Never infer operational effectiveness from a training exercise.
