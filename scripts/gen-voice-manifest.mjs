/* Generates voice-manifest.json from the canonical SCENARIOS data in src/App.jsx.
 * Re-runnable: node scripts/gen-voice-manifest.mjs
 * The manifest is the single source of truth for audio generation + app playback. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

// Pull just the SCENARIOS array literal out of App.jsx and eval it (pure data, no React).
const src = fs.readFileSync(path.join(root, "src/App.jsx"), "utf8");
const start = src.indexOf("export const SCENARIOS = [");
const open = src.indexOf("[", start);
// find matching close bracket
let depth = 0, end = -1;
for (let i = open; i < src.length; i++) {
  if (src[i] === "[") depth++;
  else if (src[i] === "]") { depth--; if (depth === 0) { end = i; break; } }
}
const arrLiteral = src.slice(open, end + 1);
// eslint-disable-next-line no-eval
const SCENARIOS = eval(arrLiteral);

// who/caller -> character + voice key. Voice keys are LOCKED identities (see handover doc).
const CALLER_BY_SCENARIO = {
  scam:        { character: "Officer Daniels", voice: "DANIELS" },
  doctor:      { character: "Rivka",           voice: "RIVKA"   },
  school:      { character: "School office",   voice: "SCHOOL"  },
  insurance:   { character: "Dana",            voice: "DANA"    },
  wrongnumber: { character: "Tio Ernesto",     voice: "ERNESTO" },
  wife:        { character: "Sarah",           voice: "SARAH"   },
};

// Spoken-form overrides for lines with abbreviations / currency / codes / URLs.
// Keyed "scenarioId:index". If absent, ttsText === the displayed text (or the
// Spanish `original` for Spanish lines).
const TTS_OVERRIDES = {
  "scam:3": "The S-S-A doesn't suspend Social Security numbers, doesn't call to threaten arrest, and never asks for verification by phone. This is a documented scam.",
  "scam:5": "This call has been recorded and will be reported to the F-T-C. Do not call this number again.",
  "insurance:4": "Full coverage on both vehicles for one hundred eighty-six dollars a month — most families we move over are paying four hundred dollars or more for the same coverage.",
  "insurance:7": "Fully licensed, and the rate is locked for twelve months — no fees. The quote reference is C-C four-four-seven-one, valid thirty days, details at clearcover dot com slash quote.",
};

// Per-line delivery direction for the voice actor / TTS prompt.
const DELIVERY = {
  "scam:4": "Interrupted mid-word — clip the final word hard ('...gift ca—'); aggressive, pushy.",
  "scam:1": "Fake-authoritative, intimidating, scripted scam cadence.",
  "scam:3": "Calm, firm, unbothered — the de-escalation beat.",
  "wife:6": "Warm, relaxed husband just stepping in; lightly out of breath.",
  "wife:8": "Decisive, affectionate.",
  "wrongnumber:1": "Older man, slightly flustered, calling from a noisy airport.",
  "wrongnumber:4": "Embarrassed, apologetic, friendly.",
};

const lang = (l) => (l && l.toLowerCase().startsWith("span") ? "es" : "en");

const lines = [];
for (const s of SCENARIOS) {
  s.transcript.forEach((row, i) => {
    if (row.who === "sys") return; // system events are on-screen only — never voiced
    let voice, character;
    if (row.who === "ai") { voice = "AI"; character = "Stagwell"; }
    else if (row.who === "user") { voice = "JONATHAN"; character = "Jonathan"; }
    else { ({ voice, character } = CALLER_BY_SCENARIO[s.id]); }

    const l = lang(row.lang);
    const display = row.text;                       // what the on-screen transcript shows (English)
    const spoken = l === "es" ? row.original : row.text; // what is actually said in the audio
    const key = `${s.id}:${i}`;
    const nn = String(i).padStart(2, "0");

    lines.push({
      scenario: s.id,
      index: i,
      who: row.who,
      character,
      voice,
      lang: l,
      text: display,
      ttsText: TTS_OVERRIDES[key] || spoken,
      delivery: DELIVERY[key] || null,
      file: `audio/${s.id}/${nn}_${voice.toLowerCase()}.mp3`,
    });
  });
}

const manifest = {
  version: 1,
  note: "ttsText is what to synthesize. lang 'es' lines synthesize the Spanish; 'text' is the on-screen English. sys lines are excluded (never voiced).",
  voices: {
    AI:       { character: "Stagwell (the assistant)", gender: "female",  langs: ["en", "es"] },
    DANIELS:  { character: "Officer Daniels (scammer)", gender: "male",   langs: ["en"] },
    RIVKA:    { character: "Rivka (Dr. Shapiro front desk)", gender: "female", langs: ["en"] },
    SCHOOL:   { character: "School office", gender: "male", langs: ["en"] },
    DANA:     { character: "Dana (ClearCover sales)", gender: "female", langs: ["en"] },
    ERNESTO:  { character: "Tio Ernesto (wrong number)", gender: "male", langs: ["es"] },
    SARAH:    { character: "Sarah (wife)", gender: "female", langs: ["en"] },
    JONATHAN: { character: "Jonathan (the user)", gender: "male", langs: ["en"] },
  },
  lines,
};

fs.writeFileSync(path.join(root, "voice-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Wrote voice-manifest.json — ${lines.length} spoken lines across ${SCENARIOS.length} scenarios.`);
const byVoice = lines.reduce((m, l) => ((m[l.voice] = (m[l.voice] || 0) + 1), m), {});
console.log("Lines per voice:", byVoice);
