---
name: sarvam-voice-pipeline
description: Implements server-side Sarvam AI speech-to-text (Saaras v4) and text-to-speech (Bulbul) API routes, mobile MediaRecorder capture, confidence gating, and offline audio fallback. Use when building or debugging voice input/output.
---

# Sarvam AI Voice Pipeline (`src/lib/sarvam.ts`, `src/app/api/stt/*`, `src/app/api/tts/*`)

## Verified API Contracts
1. **Speech-to-Text (`POST https://api.sarvam.ai/speech-to-text`)**
   - Auth Header: `api-subscription-key: process.env.SARVAM_API_KEY`
   - Content-Type: `multipart/form-data`
   - Form fields:
     - `file`: Audio blob (`wav`, `webm`, `mp3`, `m4a`, `ogg` — max 30 seconds per REST call)
     - `model`: `"saaras:v4"` (never use deprecated `/speech-to-text-translate`)
     - `mode`: `"codemix"` for patient intake (preserves Tanglish/Kanglish/Hinglish medical nouns) or `"translate"` when direct English output is needed
     - `keyterms`: JSON array of clinical terms (`["BP", "acidity", "tablet", "fever", "dizzy", "allergy", "Sun", "Leaf", "Moon"]`)
   - Response fields: `{ request_id, transcript, language_code, language_probability }`

2. **Text-to-Speech (`POST https://api.sarvam.ai/text-to-speech`)**
   - Auth Header: `api-subscription-key: process.env.SARVAM_API_KEY`
   - Content-Type: `application/json`
   - Body fields:
     - `text`: String (1-2,500 chars; pass Indic words in native script for natural prosody)
     - `language_code`: `'ta-IN' | 'kn-IN' | 'hi-IN' | 'en-IN'`
     - `model`: `"bulbul:v3"`
     - `speaker`: `"priya"` (warm female voice; valid `bulbul:v3` female speakers: `"priya"`, `"kavya"`, `"kavitha"`, `"shruti"`, `"ritu"` — never mix `bulbul:v4-flash` persona IDs with `bulbul:v3` or API returns HTTP 400)
     - `pace`: `0.92` (slightly slower for elderly comprehension)
     - `output_audio_codec`: `"mp3"`
     - `speech_sample_rate`: `22050`
   - Response fields: `{ request_id, audios: [base64EncodedString] }`

## Indian Clinic Edge-Case & Error Rules
1. **Low-Confidence / Background Noise Gate:**
   - If `language_probability < 0.65` or `transcript.trim().length < 3`, transition state to `'low_confidence_confirm'` and play a polite native-language prompt asking the user to hold the mic closer and repeat just the key symptom or marker color.
2. **Dosage / Marker Ambiguity Gate:**
   - If transcript mentions conflicting or unclear timing (e.g., mixed morning/night cues), never guess—return a two-choice confirmation prompt (`"Did you mean the Yellow Sun morning strip or the Blue Moon night strip?"`).
3. **2-Strike Offline Fallback:**
   - Track consecutive audio/network failures in `useVoiceStateMachine`. On the 2nd consecutive failure (or missing mic permission), automatically switch UI to `'fallback_tap_mode'` with large tappable symptom/marker cards and pre-cached HTML5 `<audio>` / Web Speech fallback clips.
4. **Security:** Never expose `SARVAM_API_KEY` to `NEXT_PUBLIC_*` variables.
