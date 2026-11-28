import { NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiPool } from '@/lib/geminiPool';
import {
  ClinicalBriefSchema,
  SupportedLangSchema,
  UserRoleSchema,
  type ClinicalBrief,
  type FollowUpQuestion,
  type SupportedLang,
} from '@/types/clinical';

const IntakeSummaryRequestSchema = z.object({
  rawTranscript: z.string().trim().min(1),
  languageCode: SupportedLangSchema.default('ta-IN'),
  role: UserRoleSchema.default('patient'),
  triageGuardrail: z.string().optional(),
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

function buildFallbackFollowUps(rawTranscript: string): FollowUpQuestion[] {
  const lower = rawTranscript.toLowerCase();
  if (lower.includes('நெஞ்சு') || lower.includes('chest') || lower.includes('மூச்சு') || lower.includes('breath')) {
    return [
      {
        en: 'Does the chest pain spread to your left arm, jaw, or back?',
        ta: 'நெஞ்சு வலி இடது கை, தாடை அல்லது முதுகுக்குப் பரவுகிறதா?',
      },
      {
        en: 'Do you have sweating, dizziness, or breathlessness at rest?',
        ta: 'வியர்வை, தலைச்சுற்றல் அல்லது ஓய்வில் இருக்கும்போது மூச்சுத் திணறல் உள்ளதா?',
      },
      {
        en: 'Any ankle swelling or trouble breathing while lying flat?',
        ta: 'காலில் வீக்கம் அல்லது படுக்கும்போது மூச்சு விடுவதில் சிரமம் உள்ளதா?',
      },
    ];
  }

  return [
    {
      en: 'Can you point to exactly where it bothers you most?',
      ta: 'சரியாக எங்கே அதிகமாக வலிக்கிறது அல்லது தொந்தரவு செய்கிறது?',
    },
    {
      en: 'When did this first start, and is it constant or coming in waves?',
      ta: 'இது எப்போது தொடங்கியது? தொடர்ந்து இருக்கிறதா அல்லது விட்டுவிட்டு வருகிறதா?',
    },
    {
      en: 'Have you stopped or changed any regular tablets recently?',
      ta: 'சமீபத்தில் வழக்கமாகச் சாப்பிடும் மாத்திரைகளை நிறுத்தினீர்களா அல்லது மாற்றினீர்களா?',
    },
  ];
}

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
    suggestedFollowUpQuestions: buildFallbackFollowUps(rawTranscript),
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
      'You are operating under the TRAINED_MD_NO_DIAGNOSIS triage guardrail for an Indian outpatient clinic.',
      'STRICT MEDICAL BOUNDARY: NEVER diagnose a condition, NEVER name a disease as a conclusion, and NEVER prescribe or suggest treatments.',
      'Your ONLY two jobs are:',
      '1) Extract factual patient-reported symptoms, duration, currentMedications, and stoppedMedications into concise English, backing every point with verbatim evidenceQuotes (originalTranscript + englishTranslation).',
      '2) Generate exactly 3 short differential-ruling history questions (suggestedFollowUpQuestions: [{ en, ta }]) tailored to what the patient actually said so the human doctor can ask them (e.g., radiation/exertion for chest pain, swelling/acidity for stopped BP meds, fever pattern for fever). Provide warm everyday Tamil in "ta" (or target language script if not Tamil).',
      'Also return patientConfirmationNative: a warm, 1-sentence confirmation in the patient languageCode summarizing what was heard.',
      'Return ONLY valid JSON matching the exact schema.',
    ].join(' ');

    const prompt = JSON.stringify({
      rawTranscript: parsedInput.rawTranscript,
      languageCode: parsedInput.languageCode,
      role: parsedInput.role,
      triageGuardrail: parsedInput.triageGuardrail ?? 'TRAINED_MD_NO_DIAGNOSIS',
      requiredJsonShape: {
        chiefComplaint: 'string (factual English summary, no diagnosis)',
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
        suggestedFollowUpQuestions: [
          {
            en: 'string (concise doctor question in English)',
            ta: 'string (warm everyday patient translation in native script)',
          },
        ],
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
