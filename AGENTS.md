# ArogyaVaani — Project Constitution (`AGENTS.md`)

**ArogyaVaani** is a unified, voice-first clinical and medication companion for elderly/non-English-speaking outpatients, trained triage nurses (Nurse Proxy Mode), and outpatient doctors in India.

---

## 1. Core Product & Demo Philosophy ("Trust, But Verify")
- **One Tiny Core Done Exceptionally Well:** Nail the 4-screen closed-loop clinical workflow (`Waiting Room Intake -> Live Cabin Bridge -> Doctor Rx & Visual Markers -> Home Voice Companion & Recovery Loop`) with zero broken flows.
- **Grounded Evidence Everywhere:** Every extracted clinical bullet (`Chief Complaint`, `Duration`, `Current Medications`, `Stopped Medications`, and `Red-Flag Alerts`) MUST carry a verbatim `evidenceQuotes` entry showing the patient's original words + English translation.
- **Zero-Mic Demo Fallback:** Always support preloaded realistic Tamil and Hinglish sample patients (`src/data/samplePatients.ts`) alongside live microphone capture so anyone testing in a quiet room can run the full end-to-end loop in 10 seconds.

---

## 2. Engineering & TypeScript Mandates
- **Strict TypeScript:** `strict: true` in `tsconfig.json`. **Zero `any` types**, zero `@ts-ignore`, zero `@ts-expect-error`.
- **Deterministic Contracts:** All API requests, responses, clinical briefs, prescription schedules, and triage results MUST be validated with **Zod schemas** defined in `src/types/clinical.ts`.
- **Server-Side Secrets Only:** `SARVAM_API_KEY` and `GEMINI_API_KEYS` MUST NEVER be exposed to client components or `NEXT_PUBLIC_*` environment variables. All Sarvam AI and Gemini calls go through Next.js App Router Route Handlers (`src/app/api/*`).
- **Git Policy:** Keep all commits local until explicitly instructed to push to GitHub.

---

## 3. UI & Accessibility Mandates (Zero "AI Slop")
- **Ban Generic SaaS Aesthetics:** No purple/neon gradients, no tiny `12px` text, no multi-step text forms for patients.
- **High-Contrast Clinical Palette:** Warm off-white background (`#FAF9F6`), high-contrast slate ink (`#0F172A`), clinical teal primary action (`#0D9488`), urgent red alert (`#DC2626`).
- **Elderly-First Ergonomics:**
  - Minimum body font size on patient screens: `18px` (`text-lg`).
  - Minimum interactive touch target: `48px x 48px` (prefer `56px` height / `min-h-14` with `16px` spacing).
  - Mobile-first patient container (`max-w-md mx-auto`) verified at `390x844` with zero horizontal overflow.
- **Zero-Literacy Visual Strip Markers:**
  - `yellow_sun`: Morning / After Breakfast (`#FACC15`, Sun icon)
  - `green_leaf`: Afternoon / With Lunch (`#22C55E`, Leaf icon)
  - `blue_moon`: Night / After Dinner (`#3B82F6`, Moon icon)

---

## 4. Explicit Audio State Machine
Every voice interaction MUST use an explicit state machine (`idle -> recording -> transcribing -> low_confidence_confirm -> processing_clinical -> speaking -> fallback_tap_mode | error`):
- **Low-Confidence Gate:** If `language_probability < 0.65` or transcript length `< 3`, prompt the user politely in their native language to hold the mic closer and repeat.
- **Ambiguity Gate:** Never guess between conflicting dosage or marker cues (`Sun` vs. `Moon`); trigger a two-choice voice confirmation.
- **2-Strike Offline Fallback:** After 2 consecutive audio/network failures or denied mic permissions, automatically transition to `fallback_tap_mode` with large tappable symptom/marker cards and cached audio prompts so the UI never freezes.

---

## 5. Multi-Agent File Ownership Boundaries
- `architect`: `plans/*`, `src/types/clinical.ts`
- `voice-engineer`: `src/lib/sarvam.ts`, `src/app/api/stt/*`, `src/app/api/tts/*`, `src/hooks/useVoiceStateMachine.ts`
- `clinical-engine`: `src/lib/geminiPool.ts`, `src/app/api/clinical/*`, `src/data/samplePatients.ts`
- `ui-engineer`: `src/app/page.tsx`, `src/app/layout.tsx`, `src/components/*`
- `qa-adversarial`: `tests/*` (read-only on `src/*`)
