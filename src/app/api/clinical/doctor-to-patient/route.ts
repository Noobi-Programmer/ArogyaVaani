import { NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiPool } from '@/lib/geminiPool';
import { enforceRateLimit } from '@/lib/rateLimit';
import { translateWithSarvam } from '@/lib/sarvam';
import {
  DoctorToPatientSchema,
  SupportedLangSchema,
  type DoctorToPatientResponse,
  type SupportedLang,
} from '@/types/clinical';

export const maxDuration = 30;

const DoctorToPatientRequestSchema = z.object({
  doctorQuestionEnglish: z.string().trim().min(1).max(600),
  targetLanguageCode: SupportedLangSchema,
});

const TRANSLATION_UNAVAILABLE_MAP: Record<SupportedLang, DoctorToPatientResponse> = {
  'ta-IN': {
    laymanNativeScript: 'மொழிபெயர்ப்பு கிடைக்கவில்லை — தயவுசெய்து மருத்துவமனை ஊழியரிடம் கேளுங்கள்.',
    laymanTransliteration:
      'Mozhipeyarppu kidaikkavillai — thayavuseidhu maruthuvamanai oozhiyaridam kelungal.',
    reassuranceNote: 'Translation unavailable — please ask clinic staff.',
    translationUnavailable: true,
  },
  'kn-IN': {
    laymanNativeScript: 'ಅನುವಾದ ಲಭ್ಯವಿಲ್ಲ — ದಯವಿಟ್ಟು ಆಸ್ಪತ್ರೆ ಸಿಬ್ಬಂದಿಯನ್ನು ಕೇಳಿ.',
    laymanTransliteration:
      'Anuvaada labhyavilla — dayavittu aaspatre sibbandiyannu keli.',
    reassuranceNote: 'Translation unavailable — please ask clinic staff.',
    translationUnavailable: true,
  },
  'hi-IN': {
    laymanNativeScript: 'अनुवाद उपलब्ध नहीं है — कृपया क्लिनिक स्टाफ से पूछें।',
    laymanTransliteration:
      'Anuvaad uplabdh nahi hai — kripya clinic staff se poochein.',
    reassuranceNote: 'Translation unavailable — please ask clinic staff.',
    translationUnavailable: true,
  },
  'en-IN': {
    laymanNativeScript: 'Translation unavailable — please ask clinic staff.',
    laymanTransliteration: 'Translation unavailable — please ask clinic staff.',
    reassuranceNote: 'Translation unavailable — please ask clinic staff.',
    translationUnavailable: true,
  },
};

function buildFallbackTranslation(
  question: string,
  lang: SupportedLang
): DoctorToPatientResponse {
  if (lang === 'en-IN') {
    return {
      laymanNativeScript: question,
      laymanTransliteration: question,
      reassuranceNote: 'Direct English question.',
      translationUnavailable: false,
    };
  }

  const lower = question.toLowerCase();
  if (lower.includes('swelling') || lower.includes('edema')) {
    const map: Record<Exclude<SupportedLang, 'en-IN'>, DoctorToPatientResponse> = {
      'ta-IN': {
        laymanNativeScript: 'உங்கள் கணுக்கால் அல்லது காலில் வீக்கம் ஏதேனும் இருக்கிறதா?',
        laymanTransliteration:
          'Ungal kanukkaal allathu kaalil veekkam yedhenum irukkiradhaa?',
        reassuranceNote: 'Simple check for ankle swelling.',
        translationUnavailable: false,
      },
      'kn-IN': {
        laymanNativeScript: 'ನಿಮ್ಮ ಪಾದ ಅಥವಾ ಕಣಕಾಲಿನಲ್ಲಿ ಊತ ಇದೆಯೇ?',
        laymanTransliteration: 'Nimma paada athava kanakaalinalli oota ideye?',
        reassuranceNote: 'Simple check for ankle swelling.',
        translationUnavailable: false,
      },
      'hi-IN': {
        laymanNativeScript: 'क्या आपके पैरों या टखनों में कोई सूजन महसूस हो रही है?',
        laymanTransliteration:
          'Kya aapke pairon ya takhnon mein koi soojan mehsoos ho rahi hai?',
        reassuranceNote: 'Simple check for ankle swelling.',
        translationUnavailable: false,
      },
    };
    return map[lang];
  }

  return TRANSLATION_UNAVAILABLE_MAP[lang];
}

export async function POST(request: Request): Promise<NextResponse> {
  const limited = enforceRateLimit(request, 'clinical-doctor-to-patient', 60, 60_000);
  if (limited) return limited;

  let parsedInput: z.infer<typeof DoctorToPatientRequestSchema>;

  try {
    const body: unknown = await request.json();
    const result = DoctorToPatientRequestSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'INVALID_DOCTOR_QUESTION',
            message: 'doctorQuestionEnglish and targetLanguageCode are required.',
          },
        },
        { status: 400 }
      );
    }
    parsedInput = result.data;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      },
      { status: 400 }
    );
  }

  if (parsedInput.targetLanguageCode === 'en-IN') {
    return NextResponse.json(
      {
        ok: true,
        data: {
          laymanNativeScript: parsedInput.doctorQuestionEnglish,
          laymanTransliteration: parsedInput.doctorQuestionEnglish,
          reassuranceNote: 'Direct English question.',
          translationUnavailable: false,
        },
      },
      { status: 200 }
    );
  }

  try {
    const systemInstruction = [
      'You are a warm, empathetic Indian outpatient nurse translating a doctor medical question into everyday speech for an elderly patient.',
      'Avoid all clinical jargon (e.g., convert "pedal edema" to asking about ankle/foot swelling, "nocturnal dyspnea" to trouble breathing while lying down).',
      'Return ONLY JSON with laymanNativeScript (in native script of targetLanguageCode), laymanTransliteration (Latin script), and reassuranceNote (English).',
    ].join(' ');

    const prompt = JSON.stringify({
      doctorQuestionEnglish: parsedInput.doctorQuestionEnglish,
      targetLanguageCode: parsedInput.targetLanguageCode,
    });

    const aiResult = await geminiPool.generateContent({
      systemInstruction,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      responseMimeType: 'application/json',
      temperature: 0.2,
      timeoutMs: 6_000,
    });

    const cleanedJson = aiResult.text
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
    const parsedJson: unknown = JSON.parse(cleanedJson);
    const validated = DoctorToPatientSchema.parse(parsedJson);
    return NextResponse.json(
      { ok: true, data: { ...validated, translationUnavailable: false } },
      { status: 200 }
    );
  } catch {
    // Fast colloquial translation via Sarvam Mayura if Gemini is unavailable or slow
    const sarvamTranslated = await translateWithSarvam(
      parsedInput.doctorQuestionEnglish,
      parsedInput.targetLanguageCode
    );
    if (sarvamTranslated) {
      return NextResponse.json(
        {
          ok: true,
          fallbackMode: true,
          data: {
            laymanNativeScript: sarvamTranslated,
            laymanTransliteration: parsedInput.doctorQuestionEnglish,
            reassuranceNote: 'Translated via Sarvam Mayura.',
            translationUnavailable: false,
          },
        },
        { status: 200 }
      );
    }

    const fallback = buildFallbackTranslation(
      parsedInput.doctorQuestionEnglish,
      parsedInput.targetLanguageCode
    );
    return NextResponse.json(
      { ok: true, fallbackMode: true, data: fallback },
      { status: 200 }
    );
  }
}
