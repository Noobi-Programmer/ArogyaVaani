import { NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiPool } from '@/lib/geminiPool';
import { enforceRateLimit } from '@/lib/rateLimit';
import { evaluateCheckInTriage } from '@/lib/triageRules';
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
  activePrescriptions: z.array(PrescriptionItemSchema).max(20),
});

const EMERGENCY_GUIDANCE: Record<SupportedLang, string> = {
  'ta-IN':
    'நீங்கள் கூறிய அறிகுறிகளுக்கு உடனடி மருத்துவ உதவி தேவைப்படலாம். தயவுசெய்து தாமதிக்காமல் அருகிலுள்ள மருத்துவமனைக்குச் செல்லவும் அல்லது இந்திய அவசர உதவி எண் 112-ஐ அழைக்கவும்.',
  'kn-IN':
    'ನೀವು ತಿಳಿಸಿದ ಲಕ್ಷಣಗಳಿಗೆ ತಕ್ಷಣದ ವೈದ್ಯಕೀಯ ಸಹಾಯ ಬೇಕಾಗಬಹುದು. ದಯವಿಟ್ಟು ತಕ್ಷಣ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ ಅಥವಾ ತುರ್ತು ಸಂಖ್ಯೆ 112 ಗೆ ಕರೆ ಮಾಡಿ.',
  'hi-IN':
    'आपके बताए लक्षणों के लिए तुरंत चिकित्सकीय जांच जरूरी हो सकती है। कृपया नजदीकी अस्पताल जाएं या आपातकालीन नंबर 112 पर कॉल करें।',
  'en-IN':
    'These symptoms may require urgent emergency care. Please seek immediate medical attention or call India emergency services at 112.',
};

const CLINICIAN_REVIEW_GUIDANCE: Record<SupportedLang, string> = {
  'ta-IN':
    'உங்கள் உடல்நிலை மாற்றத்தைப் பதிவு செய்துள்ளோம். அடுத்த வேளை மருந்தைப் பற்றி மருத்துவர் அல்லது மருத்துவமனை ஊழியரிடம் உடனே உறுதிப்படுத்திக்கொள்ளுங்கள்.',
  'kn-IN':
    'ನಿಮ್ಮ ಲಕ್ಷಣಗಳನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ. ಮುಂದಿನ ಡೋಸ್ ಬಗ್ಗೆ ವೈದ್ಯರು ಅಥವಾ ಕ್ಲಿನಿಕ್ ಸಿಬ್ಬಂದಿಯೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ.',
  'hi-IN':
    'आपकी तकलीफ़ दर्ज कर ली गई है। कृपया अगली खुराक से पहले अपने डॉक्टर या क्लिनिक से इसकी जांच कराएं।',
  'en-IN':
    'Your symptoms have been logged for clinician review. Please check with your doctor or clinic before changing any medicine.',
};

const IMPROVING_GUIDANCE: Record<SupportedLang, string> = {
  'ta-IN':
    'நல்ல முன்னேற்றம் பதிவு செய்யப்பட்டுள்ளது. மருத்துவர் பரிந்துரைத்தபடியே உங்கள் மருந்துகளைத் தொடரவும்; சந்தேகம் இருந்தால் மருத்துவரைக் கேட்கவும்.',
  'kn-IN':
    'ಉತ್ತಮ ಚೇತರಿಕೆ ದಾಖಲಾಗಿದೆ. ವೈದ್ಯರು ಸೂಚಿಸಿದಂತೆ ಮುಂದುವರಿಸಿ; ಯಾವುದೇ ಸಂದೇಹವಿದ್ದರೆ ಕ್ಲಿನಿಕ್ ಅನ್ನು ಸಂಪರ್ಕಿಸಿ.',
  'hi-IN':
    'अच्छा सुधार दर्ज हुआ है। डॉक्टर के बताए अनुसार अपनी दवाइयाँ जारी रखें; कोई सवाल हो तो क्लिनिक से पूछें।',
  'en-IN':
    'Improvement logged. Continue as prescribed by your doctor and contact the clinic if you have any questions.',
};

const NEUTRAL_GUIDANCE: Record<SupportedLang, string> = {
  'ta-IN':
    'உங்கள் பதிவு சேமிக்கப்பட்டுள்ளது. மருத்துவர் கூறியபடி மருந்துகளைத் தொடருங்கள்; புதிய அறிகுறிகள் அல்லது தெளிவின்மை இருந்தால் மருத்துவமனை ஊழியரிடம் சரிபார்க்கவும்.',
  'kn-IN':
    'ನಿಮ್ಮ ಮಾಹಿತಿಯನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ. ವೈದ್ಯರು ಸೂಚಿಸಿದಂತೆ ಔಷಧಿ ಮುಂದುವರಿಸಿ; ಹೊಸ ಲಕ್ಷಣಗಳು ಕಾಣಿಸಿದರೆ ಕ್ಲಿನಿಕ್ ಸಿಬ್ಬಂದಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.',
  'hi-IN':
    'आपकी जानकारी दर्ज कर ली गई है। डॉक्टर के निर्देशानुसार दवाइयाँ जारी रखें; कोई नया लक्षण या उलझन हो तो क्लिनिक स्टाफ से संपर्क करें।',
  'en-IN':
    'Check-in logged without explicit improvement confirmation. Continue your medicines as prescribed and contact your clinic staff if you feel unwell or unsure.',
};

function buildDeterministicTriage(
  languageCode: SupportedLang,
  evaluation: ReturnType<typeof evaluateCheckInTriage>
): CheckInTriageResponse {
  const markerLabel = evaluation.suspectedMarker
    ? STRIP_MARKER_META[evaluation.suspectedMarker].label
    : 'unspecified marker';

  if (evaluation.isEmergency) {
    return {
      status: 'emergency',
      suspectedMedicationMarker: evaluation.suspectedMarker,
      patientSpokenGuidance: EMERGENCY_GUIDANCE[languageCode],
      doctorAlertBanner: `EMERGENCY SYMPTOM (${evaluation.matchedEmergencyFlags.join(', ')}) reported. Immediate emergency assessment advised (112).`,
      shouldPauseDose: false,
      requiresClinicianReview: true,
      isEmergency: true,
      matchedRedFlags: evaluation.matchedAllFlags,
      negatedFlags: evaluation.negatedFlags,
      uncertaintyClarificationNeeded: false,
    };
  }

  if (evaluation.requiresClinicianReview) {
    return {
      status: 'clinician_review',
      suspectedMedicationMarker: evaluation.suspectedMarker,
      patientSpokenGuidance: CLINICIAN_REVIEW_GUIDANCE[languageCode],
      doctorAlertBanner: `CLINICIAN REVIEW NEEDED (${evaluation.matchedReviewFlags.join(', ')}) mentioned alongside ${markerLabel}.`,
      shouldPauseDose: false,
      requiresClinicianReview: true,
      isEmergency: false,
      matchedRedFlags: evaluation.matchedAllFlags,
      negatedFlags: evaluation.negatedFlags,
      uncertaintyClarificationNeeded: false,
    };
  }

  if (evaluation.hasImprovementCue) {
    return {
      status: 'improving',
      suspectedMedicationMarker: evaluation.suspectedMarker,
      patientSpokenGuidance: IMPROVING_GUIDANCE[languageCode],
      doctorAlertBanner: null,
      shouldPauseDose: false,
      requiresClinicianReview: false,
      isEmergency: false,
      matchedRedFlags: [],
      negatedFlags: evaluation.negatedFlags,
      uncertaintyClarificationNeeded: false,
    };
  }

  return {
    status: 'neutral',
    suspectedMedicationMarker: evaluation.suspectedMarker,
    patientSpokenGuidance: NEUTRAL_GUIDANCE[languageCode],
    doctorAlertBanner:
      'Unclassified check-in (fallback): review patient message if symptoms persist or worsen.',
    shouldPauseDose: false,
    requiresClinicianReview: false,
    isEmergency: false,
    matchedRedFlags: [],
    negatedFlags: evaluation.negatedFlags,
    uncertaintyClarificationNeeded: true,
  };
}

export async function POST(request: Request): Promise<NextResponse> {
  const limited = enforceRateLimit(request, 'clinical-recovery-checkin', 60, 60_000);
  if (limited) return limited;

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
            message:
              'patientFeedbackTranscript, languageCode, and activePrescriptions are required.',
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

  const evaluation = evaluateCheckInTriage(parsedInput.patientFeedbackTranscript);

  try {
    const systemInstruction = [
      'You are a clinical safety documentation and triage assistant for Indian outpatient follow-up.',
      'CRITICAL SAFETY RULES:',
      '1) NEVER instruct the patient to stop, pause, skip, double, or alter any prescribed medication. Always set shouldPauseDose to false.',
      '2) Respect negated symptoms (e.g. "no chest pain" or "not dizzy" is NOT positive).',
      '3) If severe emergency symptoms are present (chest pain, severe breathing difficulty, fainting, face/throat swelling), set status="emergency", isEmergency=true, requiresClinicianReview=true.',
      '4) If non-emergency adverse effects are present (dizziness, rash, swelling, vomiting), set status="clinician_review", isEmergency=false, requiresClinicianReview=true, and recommend clinician review before altering anything.',
      '5) Only set status="improving" when the patient explicitly states feeling better or symptom relief. For neutral, routine, or unclear check-ins without explicit improvement, set status="neutral".',
      '6) Write patientSpokenGuidance strictly in the native script of languageCode.',
      'Return ONLY JSON matching CheckInTriageSchema.',
    ].join(' ');

    const prompt = JSON.stringify({
      patientFeedbackTranscript: parsedInput.patientFeedbackTranscript,
      languageCode: parsedInput.languageCode,
      deterministicEvaluation: evaluation,
      activePrescriptions: parsedInput.activePrescriptions,
    });

    const aiResult = await geminiPool.generateContent({
      systemInstruction,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      responseMimeType: 'application/json',
      temperature: 0.1,
      timeoutMs: 10_000,
    });

    const cleanedJson = aiResult.text
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
    const parsedJson: unknown = JSON.parse(cleanedJson);
    const validated = CheckInTriageSchema.parse(parsedJson);

    // Deterministic safety overrides:
    // 1. Never permit autonomous medication stopping (`shouldPauseDose` is always false).
    // 2. Never allow LLM to downgrade deterministic emergency or review flags.
    const isEmergency = evaluation.isEmergency || validated.isEmergency;
    const requiresClinicianReview =
      isEmergency ||
      evaluation.requiresClinicianReview ||
      validated.requiresClinicianReview;

    const finalStatus: CheckInTriageResponse['status'] = isEmergency
      ? 'emergency'
      : requiresClinicianReview
        ? 'clinician_review'
        : validated.status === 'improving' && evaluation.hasImprovementCue
          ? 'improving'
          : validated.status === 'improving'
            ? 'improving'
            : 'neutral';

    const mergedFlags = Array.from(
      new Set([...validated.matchedRedFlags, ...evaluation.matchedAllFlags])
    );

    const safeResponse: CheckInTriageResponse = {
      ...validated,
      status: finalStatus,
      shouldPauseDose: false,
      isEmergency,
      requiresClinicianReview,
      suspectedMedicationMarker:
        validated.suspectedMedicationMarker ?? evaluation.suspectedMarker,
      matchedRedFlags: mergedFlags,
      negatedFlags: evaluation.negatedFlags,
      patientSpokenGuidance: isEmergency
        ? EMERGENCY_GUIDANCE[parsedInput.languageCode]
        : validated.patientSpokenGuidance,
      doctorAlertBanner: isEmergency
        ? validated.doctorAlertBanner ??
          `EMERGENCY SYMPTOM (${mergedFlags.join(', ')}) reported. Immediate emergency care advised (112).`
        : requiresClinicianReview
          ? validated.doctorAlertBanner ??
            `CLINICIAN REVIEW NEEDED (${mergedFlags.join(', ')}) reported.`
          : null,
    };

    return NextResponse.json({ ok: true, data: safeResponse }, { status: 200 });
  } catch {
    const fallback = buildDeterministicTriage(
      parsedInput.languageCode,
      evaluation
    );
    return NextResponse.json(
      { ok: true, fallbackMode: true, data: fallback },
      { status: 200 }
    );
  }
}
