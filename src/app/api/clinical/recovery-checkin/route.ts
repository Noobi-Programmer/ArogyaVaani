import { NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiPool } from '@/lib/geminiPool';
import {
  detectDeterministicRedFlags,
  inferSuspectedMarkerFromTranscript,
} from '@/lib/triageRules';
import {
  CheckInTriageSchema,
  PrescriptionItemSchema,
  STRIP_MARKER_META,
  SupportedLangSchema,
  type CheckInTriageResponse,
  type SupportedLang,
} from '@/types/clinical';

const RecoveryCheckInRequestSchema = z.object({
  patientFeedbackTranscript: z.string().trim().min(1).max(1000),
  languageCode: SupportedLangSchema,
  activePrescriptions: z.array(PrescriptionItemSchema),
});

const RED_FLAG_GUIDANCE: Record<SupportedLang, string> = {
  'ta-IN': 'கவலைப்பட வேண்டாம். உடனடியாக அந்த மாத்திரையை நிறுத்திவிட்டு, மருத்துவரைத் தொடர்பு கொள்ளவும்.',
  'kn-IN': 'ಚಿಂತಿಸಬೇಡಿ. ದಯವಿಟ್ಟು ಆ ಮಾತ್ರೆಯನ್ನು ತಕ್ಷಣ ನಿಲ್ಲಿಸಿ ಮತ್ತು ನಿಮ್ಮ ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ.',
  'hi-IN': 'घबराएं नहीं। कृपया इस गोली को तुरंत रोक दें और अभी अपने डॉक्टर या क्लिनिक से संपर्क करें।',
  'en-IN': 'Please pause this medicine strip immediately and contact your clinic or doctor right away.',
};

const IMPROVING_GUIDANCE: Record<SupportedLang, string> = {
  'ta-IN': 'நல்ல முன்னேற்றம்! மருத்துவர் பரிந்துரைத்த நேரத்தில் மாத்திரைகளைத் தொடர்ந்து எடுத்துக்கொள்ளுங்கள்.',
  'kn-IN': 'ಉತ್ತಮ ಚೇತರಿಕೆ! ವೈದ್ಯರು ತಿಳಿಸಿದ ಸಮಯಕ್ಕೆ ಮಾತ್ರೆಗಳನ್ನು ಮುಂದುವರಿಸಿ.',
  'hi-IN': 'बहुत अच्छा सुधार है! डॉक्टर के बताए समय पर अपनी दवाइयाँ जारी रखें।',
  'en-IN': 'Great improvement! Please continue taking your marked strips on schedule.',
};

function buildDeterministicTriage(
  transcript: string,
  languageCode: SupportedLang,
  matchedFlags: string[]
): CheckInTriageResponse {
  const suspectedMarker = inferSuspectedMarkerFromTranscript(transcript);
  if (matchedFlags.length > 0) {
    const markerLabel = suspectedMarker
      ? STRIP_MARKER_META[suspectedMarker].label
      : 'suspected strip';
    return {
      status: 'red_flag_alert',
      suspectedMedicationMarker: suspectedMarker,
      patientSpokenGuidance: RED_FLAG_GUIDANCE[languageCode],
      doctorAlertBanner: `RED FLAG (${matchedFlags.join(', ')}) reported on ${markerLabel}. Dose paused; callback required.`,
      shouldPauseDose: true,
      matchedRedFlags: matchedFlags,
    };
  }

  return {
    status: 'improving',
    suspectedMedicationMarker: suspectedMarker,
    patientSpokenGuidance: IMPROVING_GUIDANCE[languageCode],
    doctorAlertBanner: null,
    shouldPauseDose: false,
    matchedRedFlags: [],
  };
}

export async function POST(request: Request): Promise<NextResponse> {
  let parsedInput: z.infer<typeof RecoveryCheckInRequestSchema>;

  try {
    const body: unknown = await request.json();
    const result = RecoveryCheckInRequestSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'INVALID_CHECKIN_PAYLOAD',
            message: 'patientFeedbackTranscript, languageCode, and activePrescriptions are required.',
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

  const deterministicFlags = detectDeterministicRedFlags(
    parsedInput.patientFeedbackTranscript
  );
  const suspectedMarker = inferSuspectedMarkerFromTranscript(
    parsedInput.patientFeedbackTranscript
  );

  try {
    const systemInstruction = [
      'You are a clinical safety triage engine for Indian outpatient follow-up.',
      'Evaluate patientFeedbackTranscript against activePrescriptions.',
      'If any adverse reaction (dizziness, swelling, rash, breathing trouble, chest pain, severe vomiting) is present, ALWAYS set status to "red_flag_alert" and shouldPauseDose to true.',
      'Return ONLY JSON matching CheckInTriageSchema.',
    ].join(' ');

    const prompt = JSON.stringify({
      patientFeedbackTranscript: parsedInput.patientFeedbackTranscript,
      languageCode: parsedInput.languageCode,
      deterministicFlagsDetected: deterministicFlags,
      suspectedMarkerHint: suspectedMarker,
      activePrescriptions: parsedInput.activePrescriptions,
    });

    const aiResult = await geminiPool.generateContent({
      systemInstruction,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      responseMimeType: 'application/json',
      temperature: 0.1,
    });

    const parsedJson: unknown = JSON.parse(aiResult.text);
    const validated = CheckInTriageSchema.parse(parsedJson);

    // Deterministic safety override: never allow LLM to downgrade a matched red flag.
    if (deterministicFlags.length > 0) {
      const mergedFlags = Array.from(
        new Set([...validated.matchedRedFlags, ...deterministicFlags])
      );
      const safeResponse: CheckInTriageResponse = {
        ...validated,
        status: 'red_flag_alert',
        shouldPauseDose: true,
        suspectedMedicationMarker:
          validated.suspectedMedicationMarker ?? suspectedMarker,
        matchedRedFlags: mergedFlags,
        doctorAlertBanner:
          validated.doctorAlertBanner ??
          `RED FLAG (${mergedFlags.join(', ')}) reported. Dose paused; immediate clinic callback required.`,
      };
      return NextResponse.json({ ok: true, data: safeResponse }, { status: 200 });
    }

    return NextResponse.json({ ok: true, data: validated }, { status: 200 });
  } catch {
    const fallback = buildDeterministicTriage(
      parsedInput.patientFeedbackTranscript,
      parsedInput.languageCode,
      deterministicFlags
    );
    return NextResponse.json(
      { ok: true, fallbackMode: true, data: fallback },
      { status: 200 }
    );
  }
}
