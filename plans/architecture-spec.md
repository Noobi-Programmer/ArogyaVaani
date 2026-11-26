# ArogyaVaani — Phase 1 Architecture Specification

## 1. 4-Screen Shared-Session State Architecture

ArogyaVaani operates as a single unified session across four connected mobile-first screens (`max-w-md mx-auto` for patient/nurse views; responsive split view for Doctor Cabin):

1. **Waiting Room Intake (`WaitingRoomScreen`)**
   - **Roles:** `patient` | `nurse_proxy` (adds quick vitals/mobility tags & patient-consent check).
   - **Voice Flow:** 25-second capped `MediaRecorder` -> `POST /api/stt` (`saaras:v4`, `codemix`) -> `POST /api/clinical/intake-summary` -> spoken confirmation via `POST /api/tts`.
   - **Fallback:** Preloaded Tamil & Hinglish sample patient pills + 2-strike `fallback_tap_mode`.
2. **Live Cabin Bridge (`CabinBridgeScreen`)**
   - **Doctor Panel:** 10-second structured `ClinicalBrief` with expandable `evidenceQuotes` under every bullet + quick-tap or free-text clinical questions.
   - **Patient Panel:** `POST /api/clinical/doctor-to-patient` -> `POST /api/tts` (warm female Indic voice at `0.92` pace) -> patient replies via voice back to English clinical bullets.
3. **Doctor Prescription & Visual Markers (`PrescriptionMarkerScreen`)**
   - **Action:** One-tap presets for `PrescriptionItem` (`1-0-1`, `1-0-0`, `0-0-1`, `before_food` / `after_food`).
   - **Visual Strip Stickers:** Maps each dose slot to **Yellow Sun** (Morning), **Green Leaf** (Afternoon), or **Blue Moon** (Night).
4. **Home Voice Companion & Recovery Loop (`HomeCompanionScreen`)**
   - **Patient Actions:** "Hear Instructions" (reads marker card in native script), "Ask About My Medicine", and "Daily Health Check-In".
   - **Triage & Escalation:** `POST /api/clinical/recovery-checkin` evaluates adverse symptoms (`dizziness`, `swelling`, `rash`, `shortness of breath`, `chest pain`, `severe vomiting`), sets `shouldPauseDose: true` on red flags, and raises `doctorAlertBanner`.

### Explicit Audio State Machine
`idle -> recording -> transcribing -> low_confidence_confirm -> processing_clinical -> speaking -> fallback_tap_mode | error`
- `language_probability < 0.65` or `transcript.trim().length < 3` -> `low_confidence_confirm`.
- 2 consecutive audio/network failures or denied mic permission -> `fallback_tap_mode`.

---

## 2. API Route Table

| Route | Method | Request Contract | Response Contract | External Provider |
| --- | --- | --- | --- | --- |
| `/api/stt` | `POST` | `multipart/form-data` (`file`, optional `mode`, `language_code`) | `SttResponse` (`request_id`, `transcript`, `language_code`, `language_probability`) | Sarvam `saaras:v4` |
| `/api/tts` | `POST` | `{ text, target_language_code, model?, pace? }` | `{ request_id, audios: string[] }` | Sarvam `bulbul:v4-flash` / `bulbul:v3` |
| `/api/clinical/intake-summary` | `POST` | `{ rawTranscript, languageCode, role }` | `ClinicalBrief` | Gemini Pool (`gemini-3.8-flash`) |
| `/api/clinical/doctor-to-patient` | `POST` | `{ doctorQuestionEnglish, targetLanguageCode }` | `DoctorToPatientResponse` | Gemini Pool (`gemini-3.8-flash`) |
| `/api/clinical/recovery-checkin` | `POST` | `{ patientFeedbackTranscript, languageCode, activePrescriptions }` | `CheckInTriageResponse` | Gemini Pool + deterministic red-flag rules |

---

## 3. Directory Ownership Map

| Agent | Exclusive Globs | Responsibility |
| --- | --- | --- |
| `architect` | `plans/*`, `src/types/clinical.ts` | Zod schemas, TypeScript contracts, architecture spec |
| `voice-engineer` | `src/lib/sarvam.ts`, `src/app/api/stt/*`, `src/app/api/tts/*`, `src/hooks/useVoiceStateMachine.ts` | Sarvam STT/TTS handlers, 25s cap, 2-strike fallback |
| `clinical-engine` | `src/lib/geminiPool.ts`, `src/app/api/clinical/*`, `src/data/samplePatients.ts` | 3-key Gemini rotation, grounded briefs, triage, samples |
| `ui-engineer` | `src/app/page.tsx`, `src/app/layout.tsx`, `src/components/*` | 4 accessible WCAG mobile-first screens |
| `qa-adversarial` | `tests/*` *(read-only on `src/*`)* | `tsc --noEmit`, API edge-case tests, `390x844` Playwright audit |
