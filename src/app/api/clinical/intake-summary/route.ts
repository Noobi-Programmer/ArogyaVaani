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

export const maxDuration = 30;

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
  'ta-IN':
    'உங்கள் பேச்சுப் பதிவு செய்யப்பட்டுள்ளது. மருத்துவர் மற்றும் செவிலியர் இதைப் பார்வையிடுவார்கள்.',
  'kn-IN':
    'ನಿಮ್ಮ ಧ್ವನಿ ದಾಖಲಿಸಲಾಗಿದೆ. ವೈದ್ಯರು ಮತ್ತು ಸಿಬ್ಬಂದಿ ಇದನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ.',
  'hi-IN':
    'आपकी बात दर्ज कर ली गई है। डॉक्टर और क्लिनिक स्टाफ इसे देखेंगे।',
  'en-IN':
    'Your speech has been recorded. Clinic staff and the doctor will review it.',
};

function buildFallbackFollowUps(rawTranscript: string): FollowUpQuestion[] {
  const lower = rawTranscript.toLowerCase();
  if (
    lower.includes('நெஞ்சு') ||
    lower.includes('chest') ||
    lower.includes('மூச்சு') ||
    lower.includes('breath')
  ) {
    return [
      {
        en: 'Does the chest discomfort spread to your arm, jaw, or back?',
        ta: 'நெஞ்சு அசௌகரியம் கை, தாடை அல்லது முதுகுக்குப் பரவுகிறதா?',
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
      en: 'Have there been any recent changes to your regular medicines?',
      ta: 'சமீபத்தில் வழக்கமாகச் சாப்பிடும் மாத்திரைகளில் ஏதேனும் மாற்றம் உள்ளதா?',
    },
  ];
}

function buildFallbackIntakeSummary(
  rawTranscript: string,
  languageCode: SupportedLang
): z.infer<typeof IntakeSummaryResponseSchema> {
  const isEnglish = languageCode === 'en-IN';
  const brief: ClinicalBrief = {
    chiefComplaint: [
      isEnglish
        ? rawTranscript.slice(0, 120)
        : 'Raw patient transcript captured — translation unavailable; clinician review required.',
    ],
    historyOfPresentIllness: [
      'Automated summarization unavailable; review original transcript before acting.',
    ],
    duration: 'Not extracted — review raw transcript',
    currentMedications: [],
    stoppedMedications: [],
    evidenceQuotes: [
      {
        clinicalPoint: 'Unprocessed patient intake transcript',
        originalTranscript: rawTranscript,
        englishTranslation: isEnglish
          ? rawTranscript
          : 'Not translated — clinician review required',
      },
    ],
    confidenceScore: isEnglish ? 0.6 : 0.4,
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
      'Your ONLY jobs are:',
      '1) Extract 1-4 concise factual bullet strings into chiefComplaint (string[]) and 1-3 short timeline/context bullets into historyOfPresentIllness (string[]), plus duration, currentMedications, and stoppedMedications. Back every point with verbatim evidenceQuotes (originalTranscript + englishTranslation).',
      '2) Generate exactly 3 short differential-ruling history questions (suggestedFollowUpQuestions: [{ en, ta }]) tailored to what the patient actually said so the human doctor can ask them. Put the patient-language translation in "ta" matching languageCode.',
      '3) Return patientConfirmationNative: a warm, 1-sentence confirmation in languageCode summarizing what was heard.',
      'Return ONLY valid JSON matching the exact schema.',
    ].join(' ');

    const prompt = JSON.stringify({
      rawTranscript: parsedInput.rawTranscript,
      languageCode: parsedInput.languageCode,
      role: parsedInput.role,
      triageGuardrail: parsedInput.triageGuardrail ?? 'TRAINED_MD_NO_DIAGNOSIS',
      requiredJsonShape: {
        chiefComplaint: ['short factual English bullet (no diagnosis)'],
        historyOfPresentIllness: ['short factual timeline/context bullet'],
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
            ta: 'string (warm everyday patient translation in target languageCode script)',
          },
        ],
      },
    });

    const aiResult = await geminiPool.generateContent({
      systemInstruction,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      responseMimeType: 'application/json',
      temperature: 0.1,
      timeoutMs: 25_000,
    });

    const cleanedJson = aiResult.text
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
    const parsedJson: unknown = JSON.parse(cleanedJson);
    const validated = IntakeSummaryResponseSchema.parse(parsedJson);
    return NextResponse.json({ ok: true, data: validated }, { status: 200 });
  } catch (err) {
    console.error(
      '[intake-summary] falling back:',
      err instanceof Error ? err.message : String(err)
    );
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
