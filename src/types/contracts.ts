/**
 * Locked API & Domain Contracts for ArogyaVaani.
 * Owned exclusively by `architect` on `main`.
 */

export type SupportedLanguageCode = "en-IN" | "hi-IN" | "ta-IN" | "kn-IN";

export type SarvamSttMode =
  | "transcribe"
  | "translate"
  | "verbatim"
  | "translit"
  | "codemix";

export type ApiErrorCode =
  | "INVALID_INPUT"
  | "RATE_LIMITED"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_ERROR"
  | "INTERNAL_ERROR";

export interface ApiMeta {
  latencyMs: number;
  keyIndex?: number;
}

export interface ApiErrorBody {
  code: ApiErrorCode;
  message: string;
  retryable: boolean;
}

export type ApiResponse<T> =
  | { ok: true; data: T; meta?: ApiMeta }
  | { ok: false; error: ApiErrorBody };

export type VoiceUiPhase =
  | "idle"
  | "recording"
  | "transcribing"
  | "reasoning"
  | "speaking"
  | "error";

export type MedicationTiming =
  | "morning"
  | "afternoon"
  | "evening"
  | "night";

export interface MedicationScheduleItem {
  id: string;
  name: string;
  dosage: string;
  timing: MedicationTiming;
  instructions: string;
  takenToday: boolean;
  updatedAt: string;
}

export interface ClinicalCitation {
  title: string;
  source: string;
}

export interface ClinicalGuidance {
  summary: string;
  redFlags: string[];
  nextSteps: string[];
  citations: ClinicalCitation[];
  disclaimer: string;
}

export interface SttResult {
  requestId: string;
  transcript: string;
  detectedLanguageCode: SupportedLanguageCode | null;
  languageProbability: number | null;
}

export interface TtsRequest {
  text: string;
  languageCode: SupportedLanguageCode;
  speaker?: string;
  pace?: number;
}

export interface TtsResult {
  requestId: string;
  audioBase64Wav: string;
  sampleRateHz: number;
  model: "bulbul:v4-flash";
}

export interface ClinicalQueryRequest {
  query: string;
  languageCode: SupportedLanguageCode;
  medications?: MedicationScheduleItem[];
}

export interface ClinicalQueryResult {
  guidance: ClinicalGuidance;
  spokenReplyText: string;
  languageCode: SupportedLanguageCode;
  createdAt: string;
}

export interface VoiceTurnResult {
  stt: SttResult;
  clinical: ClinicalQueryResult;
  tts: TtsResult;
}

export interface MedicationListResult {
  items: MedicationScheduleItem[];
  serverTime: string;
}

export interface CreateMedicationRequest {
  name: string;
  dosage: string;
  timing: MedicationTiming;
  instructions: string;
}

export interface ToggleMedicationRequest {
  id: string;
  takenToday: boolean;
}
