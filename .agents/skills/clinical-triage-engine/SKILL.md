---
name: clinical-triage-engine
description: Builds clinical symptom summarization, doctor-to-layman dialect translation, red-flag side-effect triage, 3-key Gemini API rotation, and preloaded sample patient flows. Use when implementing AI clinical reasoning or demo fallback data.
---

# Clinical Reasoning, Triage & 3-Key Failover (`src/lib/geminiPool.ts`, `src/app/api/clinical/*`)

## 3-Account Free-Tier Key Rotation (`src/lib/geminiPool.ts`)
- Read `GEMINI_API_KEYS` (comma-separated keys from 3 separate Google AI Studio projects).
- Target model: `gemini-3.8-flash` (fallback: `gemini-3.5-flash-lite`).
- On HTTP `429` (`RESOURCE_EXHAUSTED`), immediately advance pointer `(index + 1) % keys.length` and retry up to `keys.length` times before returning a graceful fallback response.
- Always request `responseMimeType: "application/json"` validated against `ClinicalBriefSchema` or `CheckInTriageSchema`.

## Core Clinical Endpoints
1. **`POST /api/clinical/intake-summary`**
   - Input: `{ rawTranscript, languageCode, role }`
   - Output: `ClinicalBriefSchema` (10-second English summary with `Chief Complaint`, `Duration`, `Current Medications`, `Stopped Medications`, and verbatim `evidenceQuotes` mapping each bullet back to the patient's words).
2. **`POST /api/clinical/doctor-to-patient`**
   - Input: `{ doctorQuestionEnglish, targetLanguageCode }`
   - Output: `{ laymanNativeScript, laymanTransliteration }` — rewrites technical jargon (e.g., *"pedal edema"*, *"nocturnal dyspnea"*) into warm, reassuring, 1-sentence everyday speech in Tamil, Kannada, or Hindi.
3. **`POST /api/clinical/recovery-checkin`**
   - Input: `{ patientFeedbackTranscript, languageCode, activePrescriptions }`
   - Rules:
     - Detect red-flag adverse reactions (`dizziness`, `swelling`, `rash`, `shortness of breath`, `chest pain`, `severe vomiting`).
     - If any red flag matches: set `status: 'red_flag_alert'`, `shouldPauseDose: true`, generate a calm native-language warning advising the patient to pause the suspected dose and contact the clinic immediately, and emit `doctorAlertBanner` for the Doctor Dashboard.

## Mandatory Demo Fallback Dataset (`src/data/samplePatients.ts`)
- Include 2 complete preloaded patient scenarios (**"Sample 1: Tamil Elderly Hypertension + Fever"** and **"Sample 2: Hinglish Post-Op Red-Flag Dizziness"**) with pre-populated transcripts, grounded quotes, and TTS text so judges testing without a microphone can run the entire 4-screen loop in 10 seconds.
