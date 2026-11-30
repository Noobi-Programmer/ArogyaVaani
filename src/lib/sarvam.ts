import {
  SARVAM_SPEAKER_MAP,
  SttResponseSchema,
  SupportedLangSchema,
  type SarvamSttMode,
  type SupportedLang,
} from '@/types/clinical';

const SARVAM_BASE_URL = 'https://api.sarvam.ai';
const REQUEST_TIMEOUT_MS = 15_000;

export const CLINICAL_STT_KEYTERMS: readonly string[] = [
  'BP',
  'acidity',
  'tablet',
  'fever',
  'dizzy',
  'swelling',
  'rash',
  'allergy',
  'Sun',
  'Leaf',
  'Moon',
] as const;

export type ClarificationReason = 'low_confidence' | 'ambiguous_marker' | 'key_missing';

export interface SttClarificationChoice {
  readonly id: 'yellow_sun' | 'blue_moon';
  readonly label: string;
}

export interface SarvamTranscribeResult {
  readonly ok: boolean;
  readonly fallbackMode?: boolean;
  readonly keyMissing?: boolean;
  readonly modeUsed: SarvamSttMode;
  readonly requestId: string;
  readonly transcript: string;
  readonly languageCode: SupportedLang;
  readonly languageProbability: number | null;
  readonly needsClarification: boolean;
  readonly clarificationReason: ClarificationReason | null;
  readonly clarificationPromptNative: string | null;
  readonly clarificationChoices: readonly SttClarificationChoice[] | null;
}

export interface SarvamSynthesizeResult {
  readonly ok: boolean;
  readonly fallbackToBrowserTts: boolean;
  readonly keyMissing?: boolean;
  readonly requestId: string | null;
  readonly audioBase64: string | null;
  readonly mimeType: 'audio/mpeg';
  readonly modelUsed: 'bulbul:v4-flash' | 'bulbul:v3' | 'browser_fallback';
}

const LOW_CONFIDENCE_PROMPTS: Record<SupportedLang, string> = {
  'ta-IN': 'சத்தம் தெளிவாக இல்லை. தயவுசெய்து போனை அருகில் பிடித்து முக்கிய அறிகுறி அல்லது மாத்திரை நிறத்தை மட்டும் மீண்டும் சொல்லுங்கள்.',
  'kn-IN': 'ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಫೋನ್ ಅನ್ನು ಹತ್ತಿರ ಹಿಡಿದು ಮುಖ್ಯ ಲಕ್ಷಣ ಅಥವಾ ಮಾತ್ರೆ ಬಣ್ಣವನ್ನು ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ.',
  'hi-IN': 'आवाज़ साफ़ नहीं आई। कृपया फोन को पास रखकर मुख्य तकलीफ़ या दवाई का रंग दोबारा बोलें।',
  'en-IN': 'Background noise made that unclear. Please hold the phone closer and repeat your main symptom or medicine marker color.',
};

const AMBIGUOUS_MARKER_PROMPTS: Record<SupportedLang, string> = {
  'ta-IN': 'காலை மஞ்சள் சூரியன் மாத்திரையா, அல்லது இரவு நீல நிலா மாத்திரையா? எதைப் பற்றி சொல்கிறீர்கள்?',
  'kn-IN': 'ಬೆಳಗಿನ ಹಳದಿ ಸೂರ್ಯ ಮಾತ್ರೆಯೇ ಅಥವಾ ರಾತ್ರಿಯ ನೀಲಿ ಚಂದ್ರ ಮಾತ್ರೆಯೇ?',
  'hi-IN': 'क्या आप सुबह की पीली सूरज वाली गोली या रात की नीली चाँद वाली गोली की बात कर रहे हैं?',
  'en-IN': 'Did you mean the Yellow Sun morning strip or the Blue Moon night strip?',
};

const MORNING_CUE_REGEX = /\b(morning|breakfast|subah|kaalai|ಬೆಳಿಗ್ಗೆ|சூரியன்|sun)\b/i;
const NIGHT_CUE_REGEX = /\b(night|dinner|raat|raathri|rathri|ராத்திரி|ರಾತ್ರಿ|நிலா|moon)\b/i;

function normalizeSupportedLang(rawLang: string | null): SupportedLang {
  const parsed = SupportedLangSchema.safeParse(rawLang);
  if (parsed.success) {
    return parsed.data;
  }
  return 'ta-IN';
}

function inspectTranscriptClarity(
  transcript: string,
  languageCode: SupportedLang,
  languageProbability: number | null
): {
  needsClarification: boolean;
  clarificationReason: ClarificationReason | null;
  clarificationPromptNative: string | null;
  clarificationChoices: readonly SttClarificationChoice[] | null;
} {
  const trimmed = transcript.trim();
  const isLowConfidence =
    trimmed.length < 3 ||
    (languageProbability !== null && languageProbability < 0.65);

  if (isLowConfidence) {
    return {
      needsClarification: true,
      clarificationReason: 'low_confidence',
      clarificationPromptNative: LOW_CONFIDENCE_PROMPTS[languageCode],
      clarificationChoices: null,
    };
  }

  const hasMorningCue = MORNING_CUE_REGEX.test(trimmed);
  const hasNightCue = NIGHT_CUE_REGEX.test(trimmed);
  if (hasMorningCue && hasNightCue) {
    return {
      needsClarification: true,
      clarificationReason: 'ambiguous_marker',
      clarificationPromptNative: AMBIGUOUS_MARKER_PROMPTS[languageCode],
      clarificationChoices: [
        { id: 'yellow_sun', label: 'Yellow Sun — Morning' },
        { id: 'blue_moon', label: 'Blue Moon — Night' },
      ],
    };
  }

  return {
    needsClarification: false,
    clarificationReason: null,
    clarificationPromptNative: null,
    clarificationChoices: null,
  };
}

export async function transcribeWithSarvam(
  audioBlob: Blob,
  filename: string,
  mode: SarvamSttMode = 'codemix'
): Promise<SarvamTranscribeResult> {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: true,
      fallbackMode: true,
      keyMissing: true,
      modeUsed: mode,
      requestId: 'demo-key-missing-stt',
      transcript: '',
      languageCode: 'ta-IN',
      languageProbability: null,
      needsClarification: true,
      clarificationReason: 'key_missing',
      clarificationPromptNative:
        'Live voice transcription requires SARVAM_API_KEY. Use Preloaded Demo Sample or ask clinic staff.',
      clarificationChoices: null,
    };
  }

  const cleanMimeType = (audioBlob.type || 'audio/wav').split(';')[0]?.trim() || 'audio/wav';
  const normalizedBlob = new Blob([await audioBlob.arrayBuffer()], {
    type: cleanMimeType,
  });

  const formData = new FormData();
  formData.append('file', normalizedBlob, filename);
  formData.append('model', 'saaras:v4');
  formData.append('mode', mode);
  formData.append('keyterms', JSON.stringify(CLINICAL_STT_KEYTERMS));
  // Omit language_code intentionally so Sarvam populates language_probability.

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: formData,
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `Sarvam STT HTTP ${response.status}: ${errorText.slice(0, 200)}`
      );
    }

    const rawJson: unknown = await response.json();
    const parsed = SttResponseSchema.parse(rawJson);
    const detectedLang = normalizeSupportedLang(parsed.language_code);
    const clarity = inspectTranscriptClarity(
      parsed.transcript,
      detectedLang,
      parsed.language_probability
    );

    return {
      ok: true,
      modeUsed: mode,
      requestId: parsed.request_id,
      transcript: parsed.transcript,
      languageCode: detectedLang,
      languageProbability: parsed.language_probability,
      ...clarity,
    };
  } catch (error) {
    clearTimeout(timer);
    throw error;
  }
}

async function callSarvamTts(
  apiKey: string,
  text: string,
  targetLanguageCode: SupportedLang,
  model: 'bulbul:v4-flash' | 'bulbul:v3',
  speaker: string
): Promise<{ requestId: string; audioBase64: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: text.slice(0, 2500),
        target_language_code: targetLanguageCode,
        model,
        speaker,
        pace: 0.92,
        output_audio_codec: 'mp3',
        speech_sample_rate: 22050,
        enable_preprocessing: true,
      }),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `Sarvam TTS (${model}) HTTP ${response.status}: ${errBody.slice(0, 200)}`
      );
    }

    const data = (await response.json()) as {
      request_id?: string;
      audios?: string[];
    };

    const audioBase64 = data.audios?.[0];
    if (!audioBase64) {
      throw new Error(`Sarvam TTS (${model}) returned empty audio array`);
    }

    return {
      requestId: data.request_id ?? `tts-${Date.now()}`,
      audioBase64,
    };
  } catch (error) {
    clearTimeout(timer);
    throw error;
  }
}

export async function synthesizeWithSarvam(
  text: string,
  targetLanguageCode: SupportedLang
): Promise<SarvamSynthesizeResult> {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: true,
      fallbackToBrowserTts: true,
      keyMissing: true,
      requestId: null,
      audioBase64: null,
      mimeType: 'audio/mpeg',
      modelUsed: 'browser_fallback',
    };
  }

  const speakerConfig = SARVAM_SPEAKER_MAP[targetLanguageCode];

  try {
    const primary = await callSarvamTts(
      apiKey,
      text,
      targetLanguageCode,
      'bulbul:v4-flash',
      speakerConfig.v4FlashPersona
    );
    return {
      ok: true,
      fallbackToBrowserTts: false,
      requestId: primary.requestId,
      audioBase64: primary.audioBase64,
      mimeType: 'audio/mpeg',
      modelUsed: 'bulbul:v4-flash',
    };
  } catch {
    try {
      const fallback = await callSarvamTts(
        apiKey,
        text,
        targetLanguageCode,
        'bulbul:v3',
        speakerConfig.v3FallbackSpeaker
      );
      return {
        ok: true,
        fallbackToBrowserTts: false,
        requestId: fallback.requestId,
        audioBase64: fallback.audioBase64,
        mimeType: 'audio/mpeg',
        modelUsed: 'bulbul:v3',
      };
    } catch {
      return {
        ok: true,
        fallbackToBrowserTts: true,
        requestId: null,
        audioBase64: null,
        mimeType: 'audio/mpeg',
        modelUsed: 'browser_fallback',
      };
    }
  }
}

export async function translateWithSarvam(
  text: string,
  targetLanguageCode: SupportedLang
): Promise<string | null> {
  if (targetLanguageCode === 'en-IN') {
    return text;
  }
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);

  try {
    const response = await fetch(`${SARVAM_BASE_URL}/translate`, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: text.slice(0, 1000),
        source_language_code: 'en-IN',
        target_language_code: targetLanguageCode,
        model: 'mayura:v1',
        mode: 'colloquial',
      }),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { translated_text?: string };
    return data.translated_text?.trim() || null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}
