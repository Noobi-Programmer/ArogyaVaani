# Sarvam AI REST API Verified Specifications (2026)

Verified against `docs.sarvam.ai` for **ArogyaVaani** (`sarvam-voice-pipeline`).

---

## 1. Speech-to-Text (`POST https://api.sarvam.ai/speech-to-text`)

### Headers
- `api-subscription-key`: `process.env.SARVAM_API_KEY` (server-side only)
- `Content-Type`: `multipart/form-data` (do not manually set boundary when using `FormData` in `fetch`)

### Multipart Form Fields
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `file` | `Blob` / `File` | Yes | Supported: `wav`, `mp3`, `aac`, `flac`, `ogg`, `m4a`, `webm`. **Hard 30-second max** per synchronous REST call (cap mobile `MediaRecorder` at **25s**). |
| `model` | `string` | Yes | `"saaras:v4"` |
| `mode` | `string` | No | `"codemix"` for Tanglish/Kanglish/Hinglish patient speech (preserves English medical nouns + Indic script); `"translate"` for direct English. |
| `language_code` | `string` | No | BCP-47 (`ta-IN`, `kn-IN`, `hi-IN`, `en-IN`, or `"unknown"`). **Important:** Omit or pass `"unknown"` if you need `language_probability` populated; passing an explicit `language_code` causes `language_probability` to return `null`. |
| `keyterms` | `string` (JSON array) | No | Supported on `saaras:v4` only. Max **50** items, max **64** chars per item. Example: `'["BP","acidity","tablet","fever","dizzy","allergy","Sun","Leaf","Moon"]'` |
| `with_timestamps` | `boolean` | No | Default `false`. |

### JSON Response
```json
{
  "request_id": "20260728_de2321d1-9ddf-4a99-9ed4-49a19bda3136",
  "transcript": "namaste, main aapki kaise madad kar sakta hoon",
  "language_code": "hi-IN",
  "language_probability": 0.98
}
```

---

## 2. Text-to-Speech (`POST https://api.sarvam.ai/text-to-speech`)

### Headers
- `api-subscription-key`: `process.env.SARVAM_API_KEY` (server-side only)
- `Content-Type`: `application/json`

### JSON Request Body
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `text` | `string` | Yes | 1–2,500 chars. Pass Indic words in native script for natural prosody. |
| `target_language_code` | `string` | Yes | BCP-47 (`ta-IN`, `kn-IN`, `hi-IN`, `en-IN`). Note: REST API uses `target_language_code`. |
| `model` | `string` | Yes | `"bulbul:v4-flash"` (recommended low-latency) or `"bulbul:v3"` (fallback). |
| `speaker` | `string` | No | **Must match `model` tier.** Mixing `v3` short names with `bulbul:v4-flash` (or vice versa) returns **HTTP 400**. |
| `pace` | `number` | No | `0.92` recommended for elderly comprehension (`1.0` default). |
| `output_audio_codec` | `string` | No | `"mp3"` or `"wav"` (default `"wav"`). |
| `speech_sample_rate` | `number` | No | `22050` |
| `enable_preprocessing` | `boolean` | No | `true` recommended for numbers/dosages. |

### JSON Response
```json
{
  "request_id": "req_9f8e7d6c5b4a3w2q1",
  "audios": ["<base64-encoded-audio>"]
}
```

---

## 3. Verified Female Speaker Mapping Table

> **Rule:** Any `bulbul:v4-flash` persona (`<name>_<lang>_<style>`) can be paired with any supported `target_language_code`, and any `bulbul:v3` short name is universal across all 11 supported Indian languages.

| Language | `target_language_code` | `bulbul:v4-flash` Persona ID (Primary) | `bulbul:v3` Short Name (Fallback) |
| --- | --- | --- | --- |
| **Tamil** | `ta-IN` | `ishita_ta_customer` | `priya` |
| **Kannada** | `kn-IN` | `simran_en_customer` *(or `ishita_ta_customer`)* | `kavya` |
| **Hindi / Hinglish** | `hi-IN` | `kavya_hi_conversational` *(or `ishita_hi_devotional`)* | `priya` |
| **Indian English** | `en-IN` | `simran_en_customer` | `shruti` |

*(Valid `bulbul:v3` female fallback names: `"priya"`, `"kavya"`, `"kavitha"`, `"shruti"`, `"ritu"`.)*

---

## 4. TypeScript Contracts (`src/lib/sarvam.ts`)

```ts
export type SarvamLangCode = 'ta-IN' | 'kn-IN' | 'hi-IN' | 'en-IN';
export type SarvamSttMode = 'codemix' | 'transcribe' | 'translate' | 'verbatim' | 'translit';
export type SarvamTtsModel = 'bulbul:v4-flash' | 'bulbul:v3';

export interface SarvamSttResponse {
  request_id: string;
  transcript: string;
  language_code: string | null;
  language_probability: number | null;
}

export interface SarvamTtsRequest {
  text: string;
  target_language_code: SarvamLangCode;
  model: SarvamTtsModel;
  speaker: string;
  pace?: number;
  speech_sample_rate?: number;
  enable_preprocessing?: boolean;
  output_audio_codec?: 'mp3' | 'wav';
}

export interface SarvamTtsResponse {
  request_id: string;
  audios: string[];
}

export const CLINICAL_KEYTERMS: readonly string[] = [
  'BP',
  'acidity',
  'tablet',
  'fever',
  'dizzy',
  'allergy',
  'Sun',
  'Leaf',
  'Moon',
] as const;

export const TTS_SPEAKER_BY_LANG: Record<
  SarvamLangCode,
  { v4Flash: string; v3Fallback: string }
> = {
  'ta-IN': { v4Flash: 'ishita_ta_customer', v3Fallback: 'priya' },
  'kn-IN': { v4Flash: 'simran_en_customer', v3Fallback: 'kavya' },
  'hi-IN': { v4Flash: 'kavya_hi_conversational', v3Fallback: 'priya' },
  'en-IN': { v4Flash: 'simran_en_customer', v3Fallback: 'shruti' },
};
```
