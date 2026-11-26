# ArogyaVaani — Architecture Specification (`Phase 1 Contract Lock`)

## 1. Overview & Constraints
- **Target Viewport:** `390x844` mobile-first, single-column (`max-w-md mx-auto min-h-dvh overflow-x-hidden`).
- **Languages:** `"en-IN" | "hi-IN" | "ta-IN" | "kn-IN"` (`SupportedLanguageCode`).
- **Zero-Cost Stack:** Next.js App Router, TypeScript strict mode, Tailwind CSS, Sarvam AI (`saaras:v4` STT, `bulbul:v4-flash` TTS), 3-key `geminiPool.ts`, and in-memory/JSON medication store.

## 2. API Route Map (`ApiResponse<T>` Mandatory)
| Route | Method | Request | Response (`ApiResponse<T>`) |
| --- | --- | --- | --- |
| `/api/voice/stt` | `POST` | `multipart/form-data` (`file` <= 5MB, `language_code?`, `mode`) | `ApiResponse<SttResult>` |
| `/api/voice/tts` | `POST` | `TtsRequest` (text <= 2500 chars) | `ApiResponse<TtsResult>` |
| `/api/clinical/query` | `POST` | `ClinicalQueryRequest` | `ApiResponse<ClinicalQueryResult>` |
| `/api/voice/turn` | `POST` | `multipart/form-data` (`file`, `language_code`) | `ApiResponse<VoiceTurnResult>` |
| `/api/medications` | `GET` | — | `ApiResponse<MedicationListResult>` |
| `/api/medications` | `POST` | `CreateMedicationRequest` | `ApiResponse<MedicationScheduleItem>` |
| `/api/medications` | `PATCH` | `ToggleMedicationRequest` | `ApiResponse<MedicationScheduleItem>` |

## 3. UI State Machine (`VoiceUiPhase`)
`idle` -> `recording` -> `transcribing` -> `reasoning` -> `speaking` -> `idle` (or `error` with retry CTA).
- All interactive controls `>= 48x48px` (`min-h-[52px] min-w-[52px]`), `>= 4.5:1` contrast, explicit `aria-label`.
- Red-flag symptoms render in a high-contrast `#FEF2F2` / `#991B1B` alert banner with `#DC2626` border.

## 4. Edge-Case & Resilience Matrix
- **Audio > 5 MB or > 30s / invalid MIME:** Return HTTP `400` with `INVALID_INPUT`.
- **Sarvam / Gemini `429`:** Rotate key via `geminiPool.ts` or return `RATE_LIMITED` (`retryable: true`).
- **Upstream Timeout (`> 12000ms` Sarvam, `> 15000ms` Gemini):** Abort via `AbortController` and return `UPSTREAM_TIMEOUT` (`retryable: true`).
- **Malformed JSON:** Return HTTP `400` (`INVALID_INPUT`), never `500`.

## 5. Parallel Worktree Ownership
- `backend-voice` (`feat/backend`): `src/app/api/*`, `src/lib/*`
- `frontend-ui` (`feat/frontend`): `src/app/page.tsx`, `src/app/layout.tsx`, `src/components/*`
