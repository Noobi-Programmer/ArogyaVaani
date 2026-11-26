import { NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiPool } from '@/lib/geminiPool';
import {
  DoctorToPatientSchema,
  SupportedLangSchema,
  type DoctorToPatientResponse,
  type SupportedLang,
} from '@/types/clinical';

const DoctorToPatientRequestSchema = z.object({
  doctorQuestionEnglish: z.string().trim().min(1).max(600),
  targetLanguageCode: SupportedLangSchema,
});

function buildFallbackTranslation(
  question: string,
  lang: SupportedLang
): DoctorToPatientResponse {
  const lower = question.toLowerCase();
  if (lower.includes('swelling') || lower.includes('edema')) {
    const map: Record<SupportedLang, DoctorToPatientResponse> = {
      'ta-IN': {
        laymanNativeScript: 'உங்கள் கணுக்கால் அல்லது காலில் வீக்கம் ஏதேனும் இருக்கிறதா?',
        laymanTransliteration: 'Ungal kanukkaal allathu kaalil veekkam yedhenum irukkiradhaa?',
        reassuranceNote: 'Simple check for fluid retention.',
      },
      'kn-IN': {
        laymanNativeScript: 'ನಿಮ್ಮ ಪಾದ ಅಥವಾ ಕಣಕಾಲಿನಲ್ಲಿ ಊತ ಇದೆಯೇ?',
        laymanTransliteration: 'Nimma paada athava kanakaalinalli oota ideye?',
        reassuranceNote: 'Simple check for ankle swelling.',
      },
      'hi-IN': {
        laymanNativeScript: 'क्या आपके पैरों या टखनों में कोई सूजन महसूस हो रही है?',
        laymanTransliteration: 'Kya aapke pairon ya takhnon mein koi soojan mehsoos ho rahi hai?',
        reassuranceNote: 'Simple check for ankle swelling.',
      },
      'en-IN': {
        laymanNativeScript: 'Do you notice any swelling around your ankles or feet?',
        laymanTransliteration: 'Do you notice any swelling around your ankles or feet?',
        reassuranceNote: 'Simple check for ankle swelling.',
      },
    };
    return map[lang];
  }

  return {
    laymanNativeScript: question,
    laymanTransliteration: question,
    reassuranceNote: 'Calm, everyday phrasing for the patient.',
  };
}

export async function POST(request: Request): Promise<NextResponse> {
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
    });

    const parsedJson: unknown = JSON.parse(aiResult.text);
    const validated = DoctorToPatientSchema.parse(parsedJson);
    return NextResponse.json({ ok: true, data: validated }, { status: 200 });
  } catch {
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
