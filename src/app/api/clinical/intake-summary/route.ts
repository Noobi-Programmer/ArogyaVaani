import { NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiPool } from '@/lib/geminiPool';
import {
  ClinicalBriefSchema,
  SupportedLangSchema,
  UserRoleSchema,
  type ClinicalBrief,
  type SupportedLang,
} from '@/types/clinical';

const IntakeSummaryRequestSchema = z.object({
  rawTranscript: z.string().trim().min(1),
  languageCode: SupportedLangSchema.default('ta-IN'),
  role: UserRoleSchema.default('patient'),
});

const IntakeSummaryResponseSchema = ClinicalBriefSchema.extend({
  patientConfirmationNative: z.string().min(1),
});

const FALLBACK_CONFIRMATIONS: Record<SupportedLang, string> = {
  'ta-IN': 'உங்கள் அறிகுறிகளை மருத்துவர் பார்ப்பதற்காக சுருக்கமாகப் பதிவு செய்துள்ளோம்.',
  'kn-IN': 'ನಿಮ್ಮ ಲಕ್ಷಣಗಳನ್ನು ವೈದ್ಯರಿಗಾಗಿ ಸಂಕ್ಷಿಪ್ತವಾಗಿ ದಾಖಲಿಸಲಾಗಿದೆ.',
  'hi-IN': 'आपके लक्षण डॉक्टर के देखने के लिए संक्षेप में दर्ज कर लिए गए हैं।',
  'en-IN': 'Your symptoms have been summarized for the doctor to review.',
};

function buildFallbackIntakeSummary(
  rawTranscript: string,
  languageCode: SupportedLang
): z.infer<typeof IntakeSummaryResponseSchema> {
  const brief: ClinicalBrief = {
    chiefComplaint: rawTranscript.slice(0, 140),
    duration: 'Not explicitly specified (review quote)',
    currentMedications: [],
    stoppedMedications: [],
    evidenceQuotes: [
      {
        clinicalPoint: 'Patient intake statement',
        originalTranscript: rawTranscript,
        englishTranslation: rawTranscript,
      },
    ],
    confidenceScore: 0.72,
  };

  return {
    ...brief,
    patientConfirmationNative: FALLBACK_CONFIRMATIONS[languageCode],
  };
}

export async function POST(request: Request): Promise<NextResponse> {
  let parsedInput: z.infer<typeof IntakeSummaryRequestSchema>;

  try {
    const body: unknown = await request.json();
    const result = IntakeSummaryRequestSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'INVALID_INTAKE_PAYLOAD',
            message: 'rawTranscript, languageCode, and role are required.',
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
      'You are a clinical OPD intake assistant in India.',
      'Convert the patient or nurse-proxy transcript into a concise 10-second English clinical brief.',
      'Every clinical bullet MUST be backed by an entry in evidenceQuotes with the exact originalTranscript snippet and englishTranslation.',
      'Also return patientConfirmationNative: a warm, 1-sentence confirmation in the patient languageCode summarizing what was heard.',
      'Return ONLY valid JSON matching the exact schema.',
    ].join(' ');

    const prompt = JSON.stringify({
      rawTranscript: parsedInput.rawTranscript,
      languageCode: parsedInput.languageCode,
      role: parsedInput.role,
      requiredJsonShape: {
        chiefComplaint: 'string',
        duration: 'string',
        currentMedications: ['string'],
        stoppedMedications: [{ name: 'string', reason: 'string' }],
        evidenceQuotes: [
          {
            clinicalPoint: 'string',
            originalTranscript: 'string',
            englishTranslation: 'string',
          },
        ],
        confidenceScore: 'number between 0 and 1',
        patientConfirmationNative: 'string in target languageCode native script',
      },
    });

    const aiResult = await geminiPool.generateContent({
      systemInstruction,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      responseMimeType: 'application/json',
      temperature: 0.1,
    });

    const parsedJson: unknown = JSON.parse(aiResult.text);
    const validated = IntakeSummaryResponseSchema.parse(parsedJson);
    return NextResponse.json({ ok: true, data: validated }, { status: 200 });
  } catch {
    const fallback = buildFallbackIntakeSummary(
      parsedInput.rawTranscript,
      parsedInput.languageCode
    );
    return NextResponse.json(
      { ok: true, fallbackMode: true, data: fallback },
      { status: 200 }
    );
  }
}
