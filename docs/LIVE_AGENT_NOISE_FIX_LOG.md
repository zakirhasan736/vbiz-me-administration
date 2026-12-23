# Live voice agent: background noise and cut-off speech (fix log)

**Date:** 2026-12-22
**Repo changed:** `vbiz-me-main-websites` (the vbizme.com marketing site)
**Branch:** `fix/live-agent-background-noise`
**Status:** pull request open, not merged. Tested with simulated rooms only, not yet with the real AI or on real phones.

## What the client reported

The talking assistant picks up background noise, and its voice flickers.

## Which AI it uses

The website agent runs on **Google Gemini Live** (`@google/genai`, with a token from `vbiz-me-backend`), not on OpenAI
Realtime.

## What was wrong

| #   | Problem                                                                                                                | Effect                                                                                          |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1   | Every ~20 ms slice of mic audio was boosted to almost full volume (up to 160x), after a 5x gain and a heavy compressor | A quiet room reached the AI as loud as speech                                                   |
| 2   | "Is the visitor speaking?" was measured after that boost                                                               | Room noise counted as the visitor talking                                                       |
| 3   | The end of a reply was estimated from the last audio chunk only, ignoring what was still queued                        | The app thought the agent had finished while it was still talking, so it reopened the mic early |
| 4   | "Answer now" prompts fired 1.8 to 2 s after the last speech, but Gemini waits 1.8 s before it even ends the turn       | Prompts could land on top of the normal reply and restart it                                    |
| 5   | A "respond immediately" prompt was sent as soon as the visitor spoke after an 8 s pause                                | The agent could start answering mid-sentence                                                    |
| 6   | Only the first audio part of each server message was played                                                            | Parts of a reply could be lost. Google's docs say to process every part                         |
| 7   | The "Speaking" status could stay on after the agent finished                                                           | Quiet-visitor prompts were blocked                                                              |

## What changed

- New voice gate. It learns the room's noise level and sends silence until someone speaks clearly above it. It keeps the
  350 ms before speech starts, so first words are not cut.
- While the agent talks, it takes louder and longer speech (200 ms) to interrupt it.
- Boost and compressor removed. A 110 Hz high-pass filter removes rumble. Speech gets a smooth gain of at most 8x.
- Reply timing counts all queued audio, every audio part is played, and each reply starts with an 80 ms cushion.
- Recovery prompts wait 5 to 6 s and need at least 250 ms of real speech.
- Quiet-visitor prompts stop after 3 in a row, so the agent does not keep talking to an empty room.

## Files edited

- `src/lib/live-agent-noise-gate.ts` (new; all gate settings are at the top)
- `src/lib/live-agent-audio.ts`
- `src/lib/live-agent-conversation.ts`
- `src/components/LiveAgent.tsx`

## Test results

Chromium, with a recorded fan/traffic-style noise and a computer voice as the microphone, and a stand-in for the Gemini
server.

| Room          | Noise-only frames sent as sound: before | After    |
| ------------- | --------------------------------------- | -------- |
| Normal room   | 473 of 473                              | 0 of 473 |
| Loud room     | 472 of 472                              | 0 of 473 |
| Quiet speaker | 472 of 472                              | 0 of 473 |

Speech was still sent in all three, including while the agent was talking. Type check passes. The production build could
not be completed in the test environment because Google Fonts was blocked there.

## Update 2026-12-23: distance and reply speed

- The agent hears quieter, more distant voices (`minSpeechRms` 0.01 to 0.004, `openRatio` 3 to 2.5). The first version of
  this fix missed some of them when the browser did not boost the mic.
- `bargeInMinRms` (0.01) is a separate minimum while the agent talks, so its own voice from the speaker is less likely to
  interrupt it.
- The agent waits 1 s of silence before taking its turn, down from 1.8 s (`silenceDurationMs`). Raise it if it cuts in on
  people who pause mid-sentence.

Simulated voice in a room with echo. "Boost" is the browser's automatic mic volume, which Chrome applied; how strongly
iPhones do this was not tested.

| Distance        | With boost           | Without boost           |
| --------------- | -------------------- | ----------------------- |
| 0.5 m, 1 m, 2 m | Heard, can interrupt | Heard, can interrupt    |
| 3 m, quiet room | Heard, can interrupt | Heard, cannot interrupt |
| 3 m, noisy room | Heard, can interrupt | Not heard               |

## Known limits

- The gate works on loudness. Someone else talking nearby as loudly as the visitor, or a loud TV voice, still gets through.
- A loud steady noise that starts suddenly (a vacuum cleaner) gets through for about 5 s until the gate adapts.
- Beyond about 2 m, results depend on the phone and the room.

## Follow-ups

- The vCard agent in this repo (`src/profile-app/components/live-agent/useLiveAgent.ts`) is a separate copy and was **not**
  changed. It uses high speech-start sensitivity and a 2.4x mic boost, and also plays only the first audio part.
- Google now lists `gemini-3.1-flash-live-preview` as a legacy preview model and recommends Gemini 3.8 Live. The model for
  the website is chosen by `vbiz-me-backend`.
