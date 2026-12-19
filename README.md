# Overhear

**Every call deserves an answer.**

A crew reviewing a radio exercise can hear a reply and still miss who it was for. Overhear lines up two recordings, finds requests and Maydays, and lets an instructor listen before confirming a response.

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
3. Turn on **Follow playhead** and rewind. Findings and the unit board use completed transmissions through that instant. The full transmission list remains available for navigation.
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

Codex CLI through Fireworks Nexus Auto helped draft the matcher, refine repeated-reply handling, calculate debrief priorities and confirmed reply gaps, and build the time-aware unit board. We adapted the unit board to match spoken numbers with numeric unit labels. Other implementation and tests were also AI-assisted through Codex. Model routing was used during development. Nexus Auto also drafted the conflict and review-interval rules. We adapted them for unit prefixes and added evidence, cutoff and topic tests. Runtime review starts with local speech recognition and deterministic TypeScript rules. Optional third-party review is separately controlled.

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

For the optional end-to-end check, install Playwright locally without changing the lockfile (`npm install --no-save --package-lock=false playwright`), ensure Edge is installed, run `npm run offline`, then `node tests/browser.cjs`. It uses an isolated browser, simulated microphone audio, and simulated CLI responses. It checks the portable file, playback cutoff, import, editing, persistence, alignment and two-stage review. The microphone figure measures time since clicking record, including startup.

## Distribution

The offline HTML can be served as index.html on a static host. Only the synthetic drill is included there. Run the full workspace locally for transcription and recording. Do not expose the development server or private evidence publicly. For the buildathon, use your own human narration and keep account screenshots separate from the public repository.
