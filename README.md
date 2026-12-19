# Overhear

**Every call deserves an answer.**

[Try the interactive drill](https://overhear-radio.vercel.app/) · [Watch the 39-second walkthrough](https://overhear-radio.vercel.app/walkthrough.mp4) · [Explore the Nexus debrief](https://overhear-radio.vercel.app/debrief.html) · [View the benchmark](evaluation/README.md)

[![Overhear listening challenge showing two synchronized radio channels](docs/challenge.png)](https://overhear-radio.vercel.app/)

**Can you tell who got the reply?** Play the 25-second drill with headphones, or read the transcript. Pick an answer, then replay the two clips side by side. Try another reply to see how one word changes the review.

The public demo uses a fictional, annotated exercise with synthetic voices. No installation or microphone access is needed. The walkthrough uses the drill audio without narration. The [full local workspace](#run-the-full-workspace) adds speech recognition, microphone input and optional Nexus Auto review. **Training use only.**

## The problem

After a drill, an instructor may have to align two recordings, locate a Mayday, search the other channel for a reply and explain to the crew why a nearby “Copy” did or did not belong to that call. A transcript search finds the word. The instructor still needs the exchange.

## How Overhear helps

- **Listen across channels.** Both tracks share a clock. Isolate a channel, replay a clip or hear the traffic around it.
- **Check each proposed match.** Compare sender, recipient, subject and timing. An ambiguous acknowledgment stays unresolved. The instructor confirms or rejects a link.
- **Reconstruct the exercise.** Rewind the unit board, correct misheard words and export a report with playable evidence.

<details>
<summary>Reveal the answer to the first drill</summary>

At 00:05, Engine 3 requests a line. At 00:11, Truck 4 calls a Mayday. At 00:16, Command names Engine 3 and promises the line. Pairing the reply with the most recent call would assign it to Truck 4. Overhear proposes the earlier request and leaves the Mayday open.

[Listen to all nine clips in the exported report](https://overhear-radio.vercel.app/debrief.html). This example came from local speech recognition and one real Nexus Auto review. The model's draft is unverified. A silence warning cannot establish that audio was lost or that a call went unheard.

</details>

## What the tests showed

We rendered six more fictional exercises with two synthetic voices. They include overlapping channels, noise, repeated requests, a late reply and an absent reply. Three replies have a unique correct target.

| Method using the same recognized speech | Correct links | Incorrect links | Valid links missed |
| --- | ---: | ---: | ---: |
| Nearest preceding call | 1 | 4 | 2 |
| Overhear | 1 | 0 | 2 |

This strict score requires the correct caller as well as the correct clip. One baseline error picked the right clip but lacked the unit name. Overhear detected all ten calls by time, type and channel, identified seven senders correctly and left nine calls without a proposed reply. With the reference words it linked all three explicit replies correctly. Misheard identifiers remain the main limitation in this small sample.

[Read the scoring method and human study protocol](evaluation/README.md) · [Inspect the transcripts](evaluation/results.json) · [Original four variations](benchmark.json)

There are no human timing results or field accuracy estimates yet.

## How I used Fireworks Nexus

**During development**, I used Codex CLI through Nexus Auto to help refine [reply matching](src/review.ts). An early suggestion could incorrectly remove a call from consideration. If the same unit called again, a repeated acknowledgment could then appear to belong uniquely to the newer request. The [regression test](tests/review.test.mjs) checks that the newer call stays uncertain until someone reviews the evidence.

Nexus Auto also helped draft the priority summary, time-aware unit board and changing-report checks. I adapted the rules for spoken identifiers and tested replay cutoffs. Other implementation, documentation and tests were assisted by Codex.

**During review**, a local instructor can opt into one Nexus Auto CLI turn. The app supplies transcript events and allowed reply candidates, checks the returned clip IDs and displays the draft alongside playback buttons. Editing a decision clears stale suggestions. The local rules and recordings remain available if the model fails.

## Architecture

```mermaid
flowchart LR
  A[Annotated drill] --> C[Timed transmissions]
  B[Files or microphone] --> Z[Local Zipformer]
  Z --> C
  C --> D[Candidate matching]
  D --> E[Instructor review]
  D -. Optional transcript .-> N[Nexus Auto via Codex CLI]
  N --> V[Validate evidence IDs]
  V --> E
  E --> F[Playable report and local snapshots]
```

## Run the full workspace

Use Node.js 24 and npm. Local drill voices use Windows SAPI, macOS say or Linux espeak-ng. Windows ARM64 is the tested platform. Speech output varies by machine.

```sh
npm ci
npm run model
npm run dev -- --host 127.0.0.1 --open
```

The first two steps need internet access. The model script downloads pinned English [Zipformer files](https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26) and verifies their checksums. The app sends audio to its own loopback server for local processing with sherpa-onnx. Keep the server local. No Fireworks or OpenAI keys are needed to run Overhear.

On a prepared Windows checkout, double-click **Start Overhear.cmd**. Keep its terminal open while reviewing. Press Ctrl+C to stop.

For a portable drill, run `npm run offline` and open dist/Overhear.html directly in a browser. This file includes the synthetic audio, annotations and review tools. File analysis and recording require the local workspace.

## Walk through the drill

1. Press **Jump to Mayday**. Truck 4 calls on B. Command replies to Engine 3 on A. Listen to the clips and see why Truck 4 stays open.
2. Choose **Truck 4**. Verify the proposed reply, confirm it, then undo the decision. **Unclear** plays a bare “Copy” that leaves both calls unresolved.
3. Turn on **Follow playhead** and rewind. Findings and the unit board use completed transmissions through that instant. The transmission list follows the same cutoff.
4. Expand **Unit board** and enter a comma-separated exercise roster such as Truck 4, Engine 3, Medic 6. Replay each last transmission. Only a short set of explicit phrases such as “Truck four has PAR” is flagged for review. Missing audio or a reported PAR cannot establish crew status.
5. Select **Export review** to download Markdown with channel and time links, transcript changes, calls, possible PAR clips and coverage warnings. Confirmed reply gaps run from call end to reply start. Export before sharing with the crew. Use Sessions → Save snapshot to keep the current review locally.

## Review new audio

Use **Analyze audio** to transcribe the drill from scratch, choose files, or record a short exercise with permission. Leave about a second between transmissions. Each file becomes one mono channel, 0.3 to 90 seconds and up to 24 MiB. If B started five seconds after A, enter 5 for its offset. A negative offset starts B earlier. Missing intervals are padded for playback and flagged.

Use the pencil to correct recognized text. Corrections rerun extraction and clear decisions linked to the changed clip. If several calls could share a reply, compare compatible clips before linking one. The optional default recipient applies to Maydays and is marked as an assumption.

## Scope and limitations

Training and recorded exercise review only. This prototype cannot determine who heard a call, what actions followed or whether anyone is safe. The built-in exercise is fictional and uses synthetic voices. Local inference uses energy-based segmentation and English speech recognition. Noise, clipped identifiers, overlapping speakers and merged transmissions can change results. Unit labels come from wording rather than voice identification. Explicit matching uses direction and timing. Review the audio and correct errors before relying on a report. Reports may include sensitive transcript text.

## Development and checks

- `npm test` covers matching, extraction, summary timing and roster evidence.
- `npm run test:audio` exercises silence and all three replies through the native recognizer after model setup.
- `npm run build` type-checks and builds the app. `npm run voices` refreshes the synthetic clips.

The interface uses React, TypeScript, Vite, Lucide, Inter and IBM Plex Mono. The standalone file includes dependency notices. Local model weights, generated voices and private account evidence are excluded from the source archive.

## Debrief and saved work

Choose **Debrief** below the timeline. Select an instructor review interval of 5–60 seconds. This setting highlights calls still unconfirmed past that interval. It has no operational significance. The timeline links to each original clip. The flags compare a limited set of English reports about PAR, water supply and floor changes. A change can be legitimate. Inspect both clips. The board quotes selected location or assignment wording where available.

**Follow playhead** hides later transmissions and restricts findings to the recording clock. It does not recreate prior versions of edited words. The reviewer history records corrections and decisions. **Context** plays both channels around the evidence. **Download playable report** produces an HTML file containing clips and channel audio up to the cutoff. Keep it private. The header export produces a text-only Markdown file.

**Sessions** stores explicit snapshots in IndexedDB, including imported audio, branch, changes, instructor notes, review interval, decisions and any draft. Reopen them with the same browser profile, URL and port. Storage is local, accessible to anyone using that profile, and can be cleared by the browser. Snapshots can be deleted individually. Save before switching recordings. Use the local server for consistent storage across visits.

## Live exercise and coverage

In Analyze audio → Microphone, start a recording only with permission. The app captures mono PCM in half-second chunks for a local streaming decoder. Partial labels may change. Stop and choose Transcribe and review for a separate pass on the recording. Capture stops at about 88 seconds. Decoder failure leaves recording available for retry. An interrupted track, a failed channel, empty transcription and four or more seconds of exact digital silence generate coverage warnings. Silence alone cannot distinguish a quiet channel from lost audio. If both decoders fail, the app reports the error instead of producing a summary.

## Nexus Auto review on Windows

Run **Start Overhear AI.cmd** or **npm run ai**. Open Debrief with Follow playhead off, consent to sharing the transcript, then choose Generate draft. Keep this server on loopback. The normal launcher and portable HTML stay local. Never publish the CLI server or share your account.

This connector targets Windows ARM64 or x64 with Node 24, Python 3.11+, npm-installed Codex CLI and the existing separate .codex-nexus profile signed in with ChatGPT. It checks the Fireworks credential fingerprint against the Nexus-issued key, expiry, profile and account provider bindings before each request. If checks fail, review stays local. No .env file or platform API keys are required. The launcher does not change the native desktop profile.

Each click starts one ephemeral read-only Codex CLI invocation using Nexus Auto, with shell tools, web search, hooks and subagents disabled. An environment allowlist excludes direct billing credentials. The app sends transcript events, warnings and match states through the CLI. Raw audio and instructor notes stay local. Subscription allowances apply. The UI reports the route and elapsed CLI time. It does not identify a particular underlying model. Generated interpretations can be wrong even when clip IDs exist. Review every citation. Changes to the transcript or decisions clear the draft.

The optional **node tests/live-nexus.cjs --one-synthetic-review** browser check uses Edge, Playwright and a real subscription turn with only the annotated fictional drill. It checks a wrong-unit reply, audio playback, export and draft invalidation. The regular browser suite uses simulated review responses. The native speech tests are separate.

## Reproducible evaluation

Run `npm run benchmark` after model setup. The script synthesizes four variations from the same drill clips, decodes both channels, and writes benchmark.json. On Windows ARM64, the two addressed replies went to their intended callers. The bare reply and dropout produced no suggestions. The nearest-call baseline chose Truck 4 incorrectly for Engine 3 and the bare reply. The same Mayday was detected in all four runs. Median batch duration was 5.606 seconds and the slowest was 12.738 seconds for 25 seconds of two-channel audio, with channels decoded sequentially. These are synthetic regression checks, not field accuracy or streaming latency.

For the optional end-to-end check, install Playwright locally without changing the lockfile (`npm install --no-save --package-lock=false playwright`), ensure Edge is installed, run `npm run offline`, then `node tests/browser.cjs`. It uses an isolated browser, simulated microphone audio, and simulated CLI responses. It checks the portable file, playback cutoff, import, editing, persistence, alignment and simulated draft review. The microphone figure measures time since clicking record, including startup.

## Distribution

Open the local Listening challenge button or add #challenge to the URL. The published Vercel build starts with the challenge. The offline HTML can be served as index.html on a static host. Only the synthetic drill is included there. Run the full workspace locally for transcription and recording. Do not expose the development server or private evidence publicly. For the buildathon, use your own human narration and keep account screenshots separate from the public repository.
