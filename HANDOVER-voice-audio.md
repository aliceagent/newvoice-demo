# HANDOVER — NewVoice Demo: Voice Audio Generation (xAI) + Playback

**For: Claude Cowork**
**From: Claude Code (deploy/extraction pass)**
**Goal: turn every spoken line in the demo into an audio file (generated with xAI TTS), with consistent, believable per-character voices, then wire play buttons into the app so a viewer can *listen* to each conversation — not just read it.**

---

## TL;DR — what you're doing

1. Read `voice-manifest.json` (in the repo root). It is the **single source of truth**: 36 spoken lines across 6 scenarios, each with the exact text to synthesize, the language, and the locked voice identity.
2. Pick one xAI voice per **voice key** (8 of them) and **pin it** — same voice + same settings for every line that character speaks. This is the whole ballgame: consistency.
3. Generate 36 MP3s into `public/audio/<scenario>/<NN>_<voice>.mp3` (paths are pre-computed in the manifest — just write to them).
4. Wire playback into `src/App.jsx`: a small play button on each spoken bubble + a "▶ Play conversation" button per scenario that plays the lines in order.
5. Commit + push. The repo is already connected to Vercel, so the push auto-deploys to **https://newvoice-demo.vercel.app**.

> Repo: `https://github.com/aliceagent/newvoice-demo` · Live: `https://newvoice-demo.vercel.app`

---

## What this app is (context)

"NewVoice by Stagwell" — a demo of an AI phone-secretary. The user picks a scenario and watches a transcript of a phone call play out between the **AI assistant** ("Stagwell"), the **caller**, and occasionally the **phone owner** (Jonathan). The dialogue lives as structured data in `SCENARIOS` at the top of `src/App.jsx`. Each transcript row has a `who` field:

| `who` | Meaning | Voiced? |
|-------|---------|---------|
| `ai` | The AI assistant, "Stagwell" | ✅ yes |
| `caller` | The other party (different person per scenario) | ✅ yes |
| `user` | Jonathan, the phone owner (only appears in the `wife` scenario) | ✅ yes |
| `sys` | On-screen system event ("🚨 Scam detected…", "Call ended · 0:36…") | ❌ **NO — never voice these.** They are UI status text, not speech. |

The manifest already excludes every `sys` line. Don't generate audio for them.

---

## The core principle: VOICE CONSISTENCY

There are **8 distinct voice identities**, listed below as **voice keys**. The rules:

1. **One xAI voice per key, locked for the whole project.** The AI assistant (`AI`) speaks **18 of the 36 lines** across all 6 scenarios — if her voice drifts between scenarios, the illusion breaks. Choose her voice first and never change it.
2. **Pin the exact voice ID + generation settings** (model, voice id, stability/speed/style, sample rate) in a small `voices.config` you keep next to your generation script, so re-runs are reproducible. Record the chosen xAI voice id back into `voice-manifest.json` under `voices.<KEY>.xaiVoiceId` when you lock it.
3. **Generate all of one character's lines in one batch / one session** with identical settings — don't regenerate a single line later with different params (it will sound different).
4. **Distinctness within a scenario matters more than realism.** A listener must always be able to tell who's talking. The risky cases are the three scenarios with **two female voices** (AI + a female caller): `doctor` (AI + Rivka), `insurance` (AI + Dana), `wife` (AI + Sarah). For those, deliberately separate the voices on **pace, energy, age, and warmth** (see roster). Where the caller's gender was unspecified in the script (`school`), I assigned **male** specifically to keep it clearly distinct from the AI.

### Voice roster

| Key | Character | Scenarios | Gender | Language(s) | Voice profile & how to differentiate |
|-----|-----------|-----------|--------|-------------|--------------------------------------|
| **AI** | **Stagwell** (the assistant) | **all 6** | Female | **English + Spanish** | The anchor. Polished, warm, calm-confident, ~30s, measured pace, neutral American. **Must be multilingual** — she speaks English in 5 scenarios and switches to fluent Spanish mid-call in `wrongnumber`. Use the *same* voice for her Spanish lines (a multilingual xAI voice), so it sounds like one assistant switching languages. Identical settings everywhere. |
| **DANIELS** | "Officer Daniels" (scammer) | scam | Male | English | Pushy, fake-authoritative, mild menace, American. Speeds up when challenged. |
| **RIVKA** | Rivka, Dr. Shapiro's front desk | doctor | Female | English | Friendly, brisk, professional, slightly older/maternal. **vs AI:** chattier, a touch higher and quicker. |
| **SCHOOL** | School office | school | Male | English | Calm, reassuring, professional administrator. (Male on purpose → clean contrast with the AI in this scenario.) |
| **DANA** | Dana, ClearCover sales rep | insurance | Female | English | Upbeat, bright, smiley sales cadence, faster pace. **vs AI:** higher energy and tempo. |
| **ERNESTO** | "Tío Ernesto" (wrong number) | wrongnumber | Male | **Spanish** (Latin-American) | Older man, warm, a little flustered/apologetic, calling from an airport. Native LatAm Spanish accent. |
| **SARAH** | Sarah (wife) | wife | Female | English | Warm, casual, intimate, familiar. **vs AI:** relaxed and personal, not professional. |
| **JONATHAN** | Jonathan (the phone owner) | wife | Male | English | Warm, relaxed, affectionate husband tone. |

---

## xAI generation guidance

- Use xAI's text-to-speech API for all 36 lines. Pick a **multilingual** voice/model for `AI` and `ERNESTO` (Spanish is required for both — `AI` does EN+ES, `ERNESTO` does ES only).
- **Synthesize the `ttsText` field**, not `text`. `ttsText` is the spoken/normalized form:
  - Spanish lines (`lang: "es"`) — `ttsText` is the **Spanish original**; the English `text` is only the on-screen auto-translation and must **not** be voiced.
  - Abbreviations/numbers/codes/URLs are spelled out for natural delivery (e.g. `SSA → "S-S-A"`, `$186 → "one hundred eighty-six dollars"`, `CC-4471 → "C-C four-four-seven-one"`, `clearcover.com/quote → "clearcover dot com slash quote"`).
- **Delivery direction:** where a line has a `delivery` note in the manifest, prompt the TTS accordingly (xAI supports style/emotion prompting). The notable one: `scam:4` ends mid-word — *"…payment via gift ca—"* — deliver it as an abrupt interruption (clip the tail; don't let TTS "finish" the word). If xAI won't clip cleanly, trim the audio tail in post.
- **Output format:** MP3, mono, 44.1 kHz is fine for web; keep files small (these are short lines). Normalize loudness across all files (~-16 LUFS) so playback volume is even between speakers.
- **Pacing:** trim long leading/trailing silence so the per-line and play-all sequencing feels tight.
- After locking each character's xAI voice, **write the chosen voice id into `voice-manifest.json`** (`voices.<KEY>.xaiVoiceId`) and commit it — that's the consistency contract for any future re-gen.

### Suggested generation flow

```
1. node scripts/gen-voice-manifest.mjs        # (re)build the manifest from source if needed
2. Choose + lock an xAI voice per key (8 total). Record ids in voice-manifest.json.
3. For each line in manifest.lines:
     synth(ttsText, voiceFor(line.voice), settingsFor(line.voice), lang=line.lang)
       -> write to public/<line.file>
4. Loudness-normalize all 36 files together.
5. Spot-check the 3 two-female scenarios for distinctness.
```

`scripts/gen-voice-manifest.mjs` already exists and regenerates the manifest from `src/App.jsx` — run it if the dialogue ever changes so the line list/paths stay in sync.

---

## The script (per-scenario, in play order)

Full machine-readable detail is in `voice-manifest.json`. Human-readable summary below — **`sys` lines shown in grey are NOT voiced**, included only so you understand the flow. `idx` = the row's index in the transcript array (drives the filename + app mapping).

### 1. `scam` — SSA impersonation scam
| idx | Voice | Lang | Line |
|----|-------|------|------|
| 0 | AI | en | "Hello, you've reached Jonathan's assistant. Who's calling?" |
| 1 | DANIELS | en | "This is Officer Daniels with the Social Security Administration. Jonathan's Social Security number has been suspended… verify his details immediately or face arrest." |
| 2 | *(sys)* | — | *🚨 Scam detected — not voiced* |
| 3 | AI | en | "The SSA doesn't suspend Social Security numbers… This is a documented scam." |
| 4 | DANIELS | en | "Ma'am, this is a federal matter. He can resolve it today with payment via gift ca—" *(cut off)* |
| 5 | AI | en | "This call has been recorded and will be reported to the FTC. Do not call this number again." |
| 6 | *(sys)* | — | *Call ended — not voiced* |

### 2. `doctor` — appointment reschedule (AI + Rivka — two female voices, keep distinct)
| idx | Voice | Lang | Line |
|----|-------|------|------|
| 0 | AI | en | "Hi, this is Stagwell, Jonathan's assistant. He's unavailable right now — how can I help?" |
| 1 | RIVKA | en | "Hi, this is Rivka from Dr. Shapiro's office. We need to move Jonathan's Thursday 9 AM appointment…" |
| 3 | AI | en | "Thanks for the heads-up. Thursday afternoon is fully booked… Could you do Tuesday morning instead?" |
| 4 | RIVKA | en | "Let me see… yes, we have Tuesday at 10:30." |
| 5 | AI | en | "Tuesday 10:30 works — his calendar is clear until noon. I'll pencil it in, pending his confirmation." |
| 6 | RIVKA | en | "Perfect, we'll mark it as tentative. Thank you!" |

### 3. `school` — early pickup (AI + male school office)
| idx | Voice | Lang | Line |
|----|-------|------|------|
| 0 | AI | en | "Hello, you've reached Jonathan's assistant. How can I help?" |
| 1 | SCHOOL | en | "Hi, this is the school office. Jonathan's daughter Maayan isn't feeling well… picked up early today, by 2 PM." |
| 3 | AI | en | "I'm flagging this to Jonathan right now as urgent. To confirm: pickup by 2:00 PM today from the main office?" |
| 4 | SCHOOL | en | "Yes, the main office. She's resting in the nurse's room until then." |
| 5 | AI | en | "Got it. Jonathan has been notified, and he or his wife Sarah will be there by 2:00. Please call back immediately if anything changes." |
| 6 | SCHOOL | en | "Will do, thank you so much." |

### 4. `insurance` — vetted sales call (AI + Dana — two female voices, keep distinct)
| idx | Voice | Lang | Line |
|----|-------|------|------|
| 0 | AI | en | "Hi, this is Stagwell, Jonathan's assistant. What's this regarding?" |
| 1 | DANA | en | "Good afternoon! This is Dana from ClearCover Insurance…" |
| 3 | AI | en | "He doesn't take sales calls, but his policy is up for renewal soon… What exactly are you offering?" |
| 4 | DANA | en | "Full coverage on both vehicles for $186 a month — most families… paying $400 or more." *(see ttsText for spoken numbers)* |
| 6 | AI | en | "That's a genuinely competitive rate. Is ClearCover licensed in his state, and is that locked in or a teaser rate?" |
| 7 | DANA | en | "Fully licensed… rate is locked for 12 months… quote reference is CC-4471, valid 30 days, details at clearcover.com/quote." *(see ttsText)* |
| 8 | AI | en | "Wonderful. Thank you for your time, Dana… I'll recommend Jonathan review it before his renewal… Have a great day." |
| 9 | DANA | en | "Thank you! We hope to hear from him." |

### 5. `wrongnumber` — handled in Spanish (AI switches to Spanish)
| idx | Voice | Lang | Line (voice the **Spanish**) |
|----|-------|------|------|
| 0 | AI | **en** | "Hi, you've reached Jonathan's assistant. Who's calling?" |
| 1 | ERNESTO | **es** | "¿Aló? ¿Está Marisol? Soy su tío Ernesto — la estoy llamando desde el aeropuerto." |
| 3 | AI | **es** | "Hola, creo que hubo una equivocación. Aquí no hay ninguna Marisol — este es el número de Jonathan…" |
| 4 | ERNESTO | **es** | "Ay, perdón, disculpe la molestia. Voy a revisar el número. ¡Que tenga buen día!" |
| 5 | AI | **es** | "No hay problema, no se preocupe. ¡Suerte encontrando a Marisol, y buen viaje!" |

> The AI's first line here is English, then she switches to Spanish for the rest. Same `AI` voice throughout — this is the "switched languages instantly" moment the demo is selling, so it must clearly be the *same* assistant.

### 6. `wife` — VIP live-connect (AI + Sarah + Jonathan)
| idx | Voice | Lang | Line |
|----|-------|------|------|
| 0 | AI | en | "Hi Sarah! Jonathan's heads-down right now — can I take a message, or is it urgent?" |
| 1 | SARAH | en | "Hi! No, I need to talk to him right now — it's about dinner and it can't wait." |
| 3 | AI | en | "Of course — I'm alerting him right now. Stay on the line with me, this will just take a moment." |
| 6 | JONATHAN | en | "Hey love, I'm here — what's going on with dinner?" |
| 7 | SARAH | en | "The Goldbergs can do tonight instead of Thursday. Should I tell them yes?" |
| 8 | JONATHAN | en | "Yes, definitely — tell them 7:00. I'll pick up wine on the way home." |

---

## File layout

Generate into the app's `public/` folder so Vite/Vercel serve them as static assets at `/audio/...`:

```
public/
└── audio/
    ├── scam/        00_ai.mp3 01_daniels.mp3 03_ai.mp3 04_daniels.mp3 05_ai.mp3
    ├── doctor/      00_ai.mp3 01_rivka.mp3 03_ai.mp3 04_rivka.mp3 05_ai.mp3 06_rivka.mp3
    ├── school/      00_ai.mp3 01_school.mp3 03_ai.mp3 04_school.mp3 05_ai.mp3 06_school.mp3
    ├── insurance/   00_ai.mp3 01_dana.mp3 03_ai.mp3 04_dana.mp3 06_ai.mp3 07_dana.mp3 08_ai.mp3 09_dana.mp3
    ├── wrongnumber/ 00_ai.mp3 01_ernesto.mp3 03_ai.mp3 04_ernesto.mp3 05_ai.mp3
    └── wife/        00_ai.mp3 01_sarah.mp3 03_ai.mp3 06_jonathan.mp3 07_sarah.mp3 08_sarah.mp3
```

Each path is the `file` field of the matching manifest line. `NN` = transcript index, so the app maps a line to its audio with zero guesswork.

---

## App integration spec (src/App.jsx)

Two playback affordances, both driven off the manifest's index → file mapping:

1. **Per-line play button.** On each spoken transcript bubble (`who !== "sys"`), render a small ▶ / speaker icon. Clicking plays that one line's MP3. Use a single shared `<audio>` element (or one `Audio()` instance) so a new play interrupts the previous — never overlap two lines.

2. **"▶ Play conversation" button** (per scenario, near the scenario header). Plays the spoken lines **in transcript order**, advancing on each clip's `ended` event, with a ~400–600 ms gap between lines. While a line plays, **highlight its bubble** (e.g. a left accent bar or subtle background) so the viewer follows along. **Skip `sys` rows**, but keep them visible — optionally hold a short silent beat on a `sys` row so the on-screen "Scam detected"/"Call ended" event still lands visually. Provide a Stop/Pause and reset state on scenario change.

Implementation notes:
- Resolve the audio URL per line. Simplest: import `voice-manifest.json` and build a lookup `audioByScenarioIndex[scenario][index] = "/" + file`. Or just compute the path from `(scenario, index, voice)` — but importing the manifest keeps it authoritative.
- Mark lines that have audio (some `sys` rows won't); guard the play button so it only shows when a file exists.
- Mobile autoplay: the first sound must come from a user gesture (the play button click) — fine here since both entry points are explicit clicks. Don't attempt to autoplay on scenario load.
- Keep it dependency-free (the app uses inline styles, no libraries) — the HTML5 Audio API is enough.
- Accessibility: `aria-label` the buttons ("Play this line", "Play conversation"); reflect playing state on the icon.

Don't change `vite.config.js`, `vercel.json`, or the build setup — the current build is known-good and Vercel auto-detects it.

---

## Ship it

```bash
git add public/audio voice-manifest.json src/App.jsx
git commit -m "Add xAI-generated voice audio + per-line and full-conversation playback"
git push            # auto-deploys to https://newvoice-demo.vercel.app
```

Verify after deploy: open the live URL, pick the `wrongnumber` scenario, hit "Play conversation" — you should hear the **same** assistant voice speak English then Spanish, with a clearly different (older, male) Spanish caller. Then check `wife` and `doctor` to confirm the AI is distinguishable from the female callers.

---

## Definition of done

- [ ] xAI voice locked per key (8); ids recorded in `voice-manifest.json`.
- [ ] 36 MP3s generated into `public/audio/...` (paths match the manifest).
- [ ] Spanish lines voiced in Spanish; AI is the same voice in EN and ES.
- [ ] Loudness normalized; `scam:4` cut-off handled.
- [ ] Per-line play + "Play conversation" (with bubble highlight, sys skipped) working.
- [ ] AI clearly distinct from Rivka / Dana / Sarah in their shared scenarios.
- [ ] Pushed; live URL plays audio end-to-end.
