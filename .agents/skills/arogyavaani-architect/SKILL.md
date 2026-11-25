---
name: arogyavaani-architect
description: Designs strict TypeScript contracts, Zod validation schemas, state machines, and file boundaries for ArogyaVaani. Use before any feature implementation begins or when modifying shared data structures.
---

# ArogyaVaani Contract-First Architecture

## Goal
Define deterministic, compile-safe interfaces in `src/types/clinical.ts` and `plans/architecture-spec.md` so parallel subagents never invent conflicting shapes or use `any`.

## Mandatory Schemas (`src/types/clinical.ts`)
1. **Supported Languages (`SupportedLang`):** `'ta-IN' | 'kn-IN' | 'hi-IN' | 'en-IN'`
2. **User Roles (`UserRole`):** `'patient' | 'nurse_proxy' | 'doctor'`
3. **Audio State Machine (`VoiceMachineState`):**
   `'idle' | 'recording' | 'transcribing' | 'low_confidence_confirm' | 'processing_clinical' | 'speaking' | 'fallback_tap_mode' | 'error'`
4. **Visual Strip Markers (`StripMarker`):**
   - `yellow_sun`: Morning / After Breakfast (`#FACC15`, Sun icon)
   - `green_leaf`: Afternoon / With Lunch (`#22C55E`, Leaf icon)
   - `blue_moon`: Night / After Dinner (`#3B82F6`, Moon icon)
5. **Grounded Clinical Brief (`ClinicalBriefSchema`):**
   - `chiefComplaint`: string
   - `duration`: string
   - `currentMedications`: string[]
   - `stoppedMedications`: Array<{ name: string; reason: string }>
   - `evidenceQuotes`: Array<{ clinicalPoint: string; originalTranscript: string; englishTranslation: string }>
   - `confidenceScore`: number (0 to 1)
6. **Red-Flag Triage Result (`CheckInTriageSchema`):**
   - `status`: `'improving' | 'neutral' | 'red_flag_alert'`
   - `suspectedMedicationMarker`: `StripMarker | null`
   - `patientSpokenGuidance`: string (native script for TTS)
   - `doctorAlertBanner`: string | null
   - `shouldPauseDose`: boolean

## Hard Constraints
- Never write UI components or API route handlers inside this skill.
- Enforce `strict: true` in `tsconfig.json`. Zero `any` or `@ts-ignore` allowed.
- Every clinical extraction field must carry a traceable `evidenceQuotes` entry ("trust but verify").
