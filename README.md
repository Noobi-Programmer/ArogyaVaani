# ArogyaVaani (ஆரோக்யவாணி)

**Voice-first clinical communication and medication companion for Indian outpatient clinics.**

ArogyaVaani helps bridge the language gap between vernacular-speaking patients and English-speaking clinicians across four connected screens sharing one in-memory `PatientSession` state.

---

## Supported Voice Flows & Languages

- **Languages:** Tamil (`ta-IN`), Hindi (`hi-IN`), Kannada (`kn-IN`), and Indian English (`en-IN`).
- **Screen 1 — Waiting Room Intake (`Patient` / `Nurse Proxy`):**
  - Records up to 25 seconds via browser `MediaRecorder`, transcodes audio to 16-bit PCM WAV, and calls `POST /api/stt` (`saaras:v4`, `mode=codemix`) + `POST /api/clinical/intake-summary`.
  - Displays the original-language transcript, English rendering, confidence score, and editable clinician summary bullets before confirming.
  - Includes clearly labelled **Preloaded Demo Samples** (`ta-IN`, `hi-IN`) for mic-free testing.
- **Screen 2 — Doctor's Cabin Bridge (Bidirectional Loop):**
  - Renders the confirmed bullet brief, timeline context, verbatim quotes, and 3 differential-ruling follow-up questions.
  - Doctor taps a question or types English → `POST /api/clinical/doctor-to-patient` → native-script flashcard + `POST /api/tts` (`bulbul:v4-flash` with `bulbul:v3` fallback, browser `speechSynthesis` fallback).
  - **Patient Reply Mic** records patient speech → `POST /api/stt` (`mode=translate`) → appends the English reply to the chronological Doctor ↔ Patient conversation log.
- **Screen 3 — Rx Visual Markers (Clinician-Confirmed):**
  - Clinician selects a display name aid, explicitly sets schedule (`1-0-0`, `0-0-1`, `1-0-1`, `1-1-1`), food timing (`Before Food` / `After Food`), visual blister marker (**Yellow Sun**, **Green Leaf**, **Blue Moon**), and patient-specific indication.
  - Generates a local **Sticker Sheet Preview** (no external pharmacy API integration).
- **Screen 4 — Home Recovery Companion:**
  - Displays the patient's active prescriptions from the shared session with **Hear Instructions** audio playback.
  - **Ask about my medicine:** Records voice → `/api/stt` (`mode=translate`) → `POST /api/clinical/medicine-qa` grounded strictly in the patient's active prescriptions (refuses dose-change requests and asks for clarification if multiple medicines exist).
  - **Daily Health Check-in:** Records voice → `/api/stt` (`mode=translate`) → `POST /api/clinical/recovery-checkin` with negation-aware triage: routes non-emergency side effects to **Clinician Review**, and exposes India ERSS **112** **only** for emergency symptoms. Never instructs patients to stop or alter prescribed doses automatically.

---

## API Keys & Missing-Key Behaviour

| Feature | Requires `SARVAM_API_KEY` | Requires `GEMINI_API_KEYS` | Behaviour When Missing |
| --- | --- | --- | --- |
| Live Mic Voice Flows (Waiting Room Mic, Patient Reply Mic, Home Q&A Mic, Check-in Mic via `/api/stt`) | Yes | No (downstream clinical routes have deterministic fallbacks) | Mic flows require `SARVAM_API_KEY`; when absent `/api/stt` returns explicit `keyMissing` prompt and never fabricates transcripts |
| Indic TTS (`/api/tts`) | Yes | No | Falls back gracefully to browser `window.speechSynthesis` |
| Clinical JSON Endpoints (`/api/clinical/*`) | No (`doctor-to-patient` uses `mayura:v1` if present) | Yes | Falls back to deterministic safety rules (`neutral` safe check-in fallback unless explicit improvement or symptom rule matches) + visible `FALLBACK` badge (`Translation unavailable — ask staff` for unverified translations) |
| Preloaded Demo Samples | No | No | Marked visibly as `DEMO` (never labelled as live mic output) |

- **Check-in Emergency Screening Scope:** Automated screening checks specific high-risk flags (chest pain, severe breathing trouble, fainting, face/throat swelling). Unlisted severe symptoms require calling India ERSS **112** or seeking urgent hospital care immediately.

---

## Quick Start (Docker — No `.env` Required)

```bash
docker compose up --build
```

Open `http://localhost:3000`. The container builds and starts cleanly with no `.env` file and no secret keys. To enable live Sarvam + Gemini APIs, pass `SARVAM_API_KEY` and `GEMINI_API_KEYS` in `.env` or shell environment.

---

## Local Development & Verification Commands

```bash
bun install --frozen-lockfile
bun run typecheck
bun run build
bun dev
```

Run automated safety/contract tests and mobile (`390×844`) Playwright QA against a running server:

```bash
node scripts/verify-hardening.mjs
node scripts/qa-mobile.mjs
```

---

## Known Limitations & Privacy Note

- **Clinician-Supervised Prototype Only:** Not a medical device, not an autonomous prescriber, and not a substitute for clinical judgment.
- **In-Memory Session:** Patient session state resets on browser refresh; there is no database persistence, authentication, or external clinic notification dispatch.
- **Privacy / PHI:** Do not enter real patient Protected Health Information (PHI) into public deployments without completing an independent security review, encryption, access control, and compliance audit.
