import { NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiPool } from '@/lib/geminiPool';
import {
  PrescriptionItemSchema,
  STRIP_MARKER_META,
  SupportedLangSchema,
  type PrescriptionItem,
  type SupportedLang,
} from '@/types/clinical';

const MedicineQaRequestSchema = z.object({
  patientQuestionTranscript: z.string().trim().min(1).max(600),
  languageCode: SupportedLangSchema,
  activePrescriptions: z.array(PrescriptionItemSchema).min(1),
});

const MedicineQaResponseSchema = z.object({
  answerNativeScript: z.string().min(1),
  answerEnglishSummary: z.string().min(1),
  referencedMarker: z.enum(['yellow_sun', 'green_leaf', 'blue_moon']).nullable(),
});

function buildFallbackMedicineAnswer(
  prescriptions: readonly PrescriptionItem[],
  languageCode: SupportedLang
): z.infer<typeof MedicineQaResponseSchema> {
  const first = prescriptions[0];
  if (!first) {
    return {
      answerNativeScript: 'Please ask your doctor before taking any new tablet.',
      answerEnglishSummary: 'No active prescription found.',
      referencedMarker: null,
    };
  }

  const markerMeta = STRIP_MARKER_META[first.marker];
  const timingText =
    first.foodTiming === 'after_food' ? 'after food' : 'before food';

  const summary = `${markerMeta.label} (${first.drugName}): ${first.purposeSimple}. Take ${timingText} (${markerMeta.mealTiming}). Watch for: ${first.sideEffectsSimple}.`;

  const nativeTemplates: Record<SupportedLang, string> = {
    'ta-IN': `${markerMeta.label} ஸ்டிக்கர் உள்ள ${first.drugName} மாத்திரை: ${first.purposeSimple}. சாப்பாட்டிற்கு ${first.foodTiming === 'after_food' ? 'பிறகு' : 'முன்பு'} எடுத்துக்கொள்ளவும்.`,
    'kn-IN': `${markerMeta.label} ಸ್ಟಿಕ್ಕರ್ ಇರುವ ${first.drugName} ಮಾತ್ರೆ: ${first.purposeSimple}. ಊಟದ ${first.foodTiming === 'after_food' ? 'ನಂತರ' : 'ಮೊದಲು'} ತೆಗೆದುಕೊಳ್ಳಿ.`,
    'hi-IN': `${markerMeta.label} स्टिकर वाली ${first.drugName} गोली: ${first.purposeSimple}। इसे खाना खाने के ${first.foodTiming === 'after_food' ? 'बाद' : 'पहले'} लें।`,
    'en-IN': summary,
  };

  return {
    answerNativeScript: nativeTemplates[languageCode],
    answerEnglishSummary: summary,
    referencedMarker: first.marker,
  };
}

export async function POST(request: Request): Promise<NextResponse> {
  let parsedInput: z.infer<typeof MedicineQaRequestSchema>;

  try {
    const body: unknown = await request.json();
    const result = MedicineQaRequestSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'INVALID_MEDICINE_QA_PAYLOAD',
            message: 'Provide patientQuestionTranscript, languageCode, and activePrescriptions.',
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
      'You are an empathetic medication voice companion for an elderly outpatient in India.',
      'Answer the patient question strictly using ONLY the provided activePrescriptions list.',
      'Refer to medicines by their visual marker (Yellow Sun, Green Leaf, Blue Moon) and food timing.',
      'Return ONLY JSON with answerNativeScript (in languageCode native script), answerEnglishSummary, and referencedMarker.',
    ].join(' ');

    const prompt = JSON.stringify({
      patientQuestionTranscript: parsedInput.patientQuestionTranscript,
      languageCode: parsedInput.languageCode,
      activePrescriptions: parsedInput.activePrescriptions,
    });

    const aiResult = await geminiPool.generateContent({
      systemInstruction,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      responseMimeType: 'application/json',
      temperature: 0.15,
    });

    const parsedJson: unknown = JSON.parse(aiResult.text);
    const validated = MedicineQaResponseSchema.parse(parsedJson);
    return NextResponse.json({ ok: true, data: validated }, { status: 200 });
  } catch {
    const fallback = buildFallbackMedicineAnswer(
      parsedInput.activePrescriptions,
      parsedInput.languageCode
    );
    return NextResponse.json(
      { ok: true, fallbackMode: true, data: fallback },
      { status: 200 }
    );
  }
}
