import { NextResponse } from 'next/server';
import { z } from 'zod';
import { geminiPool } from '@/lib/geminiPool';
import { enforceRateLimit } from '@/lib/rateLimit';
import {
  PrescriptionItemSchema,
  STRIP_MARKER_META,
  StripMarkerSchema,
  SupportedLangSchema,
  type PrescriptionItem,
  type StripMarker,
  type SupportedLang,
} from '@/types/clinical';

const MedicineQaRequestSchema = z.object({
  patientQuestionTranscript: z.string().trim().min(1).max(600),
  languageCode: SupportedLangSchema,
  activePrescriptions: z.array(PrescriptionItemSchema).max(20),
});

const MedicineQaResponseSchema = z.object({
  answerNativeScript: z.string().min(1),
  answerEnglishSummary: z.string().min(1),
  referencedMarker: StripMarkerSchema.nullable(),
});

const DOSE_CHANGE_REGEX =
  /\b(stop|pause|skip|double|increase|decrease|reduce|half|twice|change dose|miss)\b/i;

const NO_RX_MESSAGES: Record<SupportedLang, string> = {
  'ta-IN': 'இந்த அமர்வில் பரிந்துரைக்கப்பட்ட மருந்துப் பட்டியல் இல்லை. தயவுசெய்து மருத்துவமனை ஊழியரிடம் சரிபார்க்கவும்.',
  'kn-IN': 'ಈ ಸೆಷನ್‌ನಲ್ಲಿ ಯಾವುದೇ ಔಷಧಿ ಚೀಟಿ ದಾಖಲಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಆಸ್ಪತ್ರೆ ಸಿಬ್ಬಂದಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.',
  'hi-IN': 'इस सत्र में कोई सक्रिय दवाई पर्ची दर्ज नहीं है। कृपया क्लिनिक स्टाफ से जांच कराएं।',
  'en-IN': 'No prescription is recorded in this demo session. Please check with clinic staff.',
};

const DOSE_CHANGE_REFUSAL: Record<SupportedLang, string> = {
  'ta-IN': 'மருந்தின் அளவை மாற்றவோ நிறுத்தவோ என்னால் ஆலோசனை வழங்க முடியாது. தயவுசெய்து உங்கள் மருத்துவரிடம் கேளுங்கள்.',
  'kn-IN': 'ಔಷಧಿಯ ಪ್ರಮಾಣವನ್ನು ಬದಲಾಯಿಸಲು ಅಥವಾ ನಿಲ್ಲಿಸಲು ನಾನು ಸಲಹೆ ನೀಡಲಾರೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ.',
  'hi-IN': 'दवाई की मात्रा बदलने या रोकने की सलाह मैं नहीं दे सकता। कृपया अपने डॉक्टर से पूछें।',
  'en-IN': 'I cannot advise stopping, skipping, or changing a dose. Please contact your prescribing clinician.',
};

const CLARIFY_MEDICINE_MESSAGES: Record<SupportedLang, string> = {
  'ta-IN': 'உங்களிடம் ஒன்றுக்கு மேற்பட்ட மருந்துகள் உள்ளன. எந்த மருந்து பெயர் அல்லது மஞ்சள் சூரியன் / பச்சை இலை / நீல நிலா குறியீட்டைப் பற்றி கேட்கிறீர்கள் என்று சொல்லுங்கள்.',
  'kn-IN': 'ನಿಮ್ಮಲ್ಲಿ ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ಔಷಧಿಗಳಿವೆ. ದಯವಿಟ್ಟು ಔಷಧಿಯ ಹೆಸರು ಅಥವಾ ಹಳದಿ ಸೂರ್ಯ / ಹಸಿರು ಎಲೆ / ನೀಲಿ ಚಂದ್ರ ಗುರುತನ್ನು ಹೇಳಿ.',
  'hi-IN': 'आपके पास एक से अधिक दवाइयाँ हैं। कृपया दवाई का नाम या पीला सूरज / हरा पत्ता / नीला चाँद मार्कर बताएं।',
  'en-IN': 'You have multiple medicines. Please say the medicine name or its visual marker (Yellow Sun, Green Leaf, or Blue Moon).',
};

function getItemMarkers(rx: PrescriptionItem): readonly StripMarker[] {
  return rx.markers && rx.markers.length > 0 ? rx.markers : [rx.marker];
}

function detectExplicitMarkerInQuestion(questionLower: string): StripMarker | null {
  if (
    questionLower.includes('yellow sun') ||
    questionLower.includes('sun') ||
    questionLower.includes('yellow') ||
    questionLower.includes('morning') ||
    questionLower.includes('சூரியன்') ||
    questionLower.includes('सूरज') ||
    questionLower.includes('ಸೂರ್ಯ')
  ) {
    return 'yellow_sun';
  }
  if (
    questionLower.includes('green leaf') ||
    questionLower.includes('leaf') ||
    questionLower.includes('green') ||
    questionLower.includes('afternoon') ||
    questionLower.includes('இலை') ||
    questionLower.includes('पत्ता') ||
    questionLower.includes('ಎಲೆ')
  ) {
    return 'green_leaf';
  }
  if (
    questionLower.includes('blue moon') ||
    questionLower.includes('moon') ||
    questionLower.includes('blue') ||
    questionLower.includes('night') ||
    questionLower.includes('நிலா') ||
    questionLower.includes('चाँद') ||
    questionLower.includes('ಚಂದ್ರ')
  ) {
    return 'blue_moon';
  }
  return null;
}

function findExplicitlyReferencedPrescription(
  question: string,
  prescriptions: readonly PrescriptionItem[]
): { item: PrescriptionItem; matchedMarker: StripMarker | null } | null {
  const lower = question.toLowerCase();
  const explicitMarker = detectExplicitMarkerInQuestion(lower);

  for (const rx of prescriptions) {
    const drugBase = rx.drugName.toLowerCase().split(' ')[0] ?? '';
    const rxMarkers = getItemMarkers(rx);
    if (drugBase.length >= 3 && lower.includes(drugBase)) {
      const markerForRef =
        explicitMarker && rxMarkers.includes(explicitMarker)
          ? explicitMarker
          : rxMarkers[0] ?? rx.marker;
      return { item: rx, matchedMarker: markerForRef };
    }
    for (const m of rxMarkers) {
      if (lower.includes(STRIP_MARKER_META[m].label.toLowerCase())) {
        return { item: rx, matchedMarker: m };
      }
    }
  }

  if (explicitMarker) {
    const byMarker = prescriptions.filter((rx) =>
      getItemMarkers(rx).includes(explicitMarker)
    );
    if (byMarker.length === 1 && byMarker[0]) {
      return { item: byMarker[0], matchedMarker: explicitMarker };
    }
  }

  return null;
}

function buildSafeFallbackMedicineAnswer(
  question: string,
  prescriptions: readonly PrescriptionItem[],
  languageCode: SupportedLang
): z.infer<typeof MedicineQaResponseSchema> {
  if (prescriptions.length === 0) {
    return {
      answerNativeScript: NO_RX_MESSAGES[languageCode],
      answerEnglishSummary:
        'No prescription is available in this session. Please check with clinic staff.',
      referencedMarker: null,
    };
  }

  if (DOSE_CHANGE_REGEX.test(question)) {
    return {
      answerNativeScript: DOSE_CHANGE_REFUSAL[languageCode],
      answerEnglishSummary:
        'Cannot advise stopping, skipping, or changing a dose. Please contact your prescribing clinician.',
      referencedMarker: null,
    };
  }

  const matched =
    prescriptions.length === 1 && prescriptions[0]
      ? {
          item: prescriptions[0],
          matchedMarker:
            detectExplicitMarkerInQuestion(question.toLowerCase()) ??
            getItemMarkers(prescriptions[0])[0] ??
            prescriptions[0].marker,
        }
      : findExplicitlyReferencedPrescription(question, prescriptions);

  if (!matched) {
    return {
      answerNativeScript: CLARIFY_MEDICINE_MESSAGES[languageCode],
      answerEnglishSummary:
        'Multiple prescriptions are active. Please name the medicine or visual marker (Yellow Sun, Green Leaf, or Blue Moon).',
      referencedMarker: null,
    };
  }

  const target = matched.item;
  const targetMarkers = getItemMarkers(target);
  const markerLabelJoined = targetMarkers
    .map((m) => STRIP_MARKER_META[m].label)
    .join(' + ');
  const primaryRefMarker =
    matched.matchedMarker ?? targetMarkers[0] ?? target.marker;
  const timingText =
    target.foodTiming === 'after_food' ? 'after food' : 'before food';
  const summary = `${markerLabelJoined} — ${target.drugName} (${target.dosagePattern}, ${timingText}): ${target.purposeSimple}. Notes: ${target.sideEffectsSimple}.`;

  const nativeTemplates: Record<SupportedLang, string> = {
    'ta-IN': `${markerLabelJoined} குறியீடு உள்ள ${target.drugName}: ${target.purposeSimple}. (${target.dosagePattern}, உணவுக்கு ${target.foodTiming === 'after_food' ? 'பிறகு' : 'முன்பு'}).`,
    'kn-IN': `${markerLabelJoined} ಗುರುತು ಇರುವ ${target.drugName}: ${target.purposeSimple}. (${target.dosagePattern}, ಊಟದ ${target.foodTiming === 'after_food' ? 'ನಂತರ' : 'ಮೊದಲು'}).`,
    'hi-IN': `${markerLabelJoined} मार्कर वाली ${target.drugName}: ${target.purposeSimple} (${target.dosagePattern}, खाने के ${target.foodTiming === 'after_food' ? 'बाद' : 'पहले'})।`,
    'en-IN': summary,
  };

  return {
    answerNativeScript: nativeTemplates[languageCode],
    answerEnglishSummary: summary,
    referencedMarker: primaryRefMarker,
  };
}

export async function POST(request: Request): Promise<NextResponse> {
  const limited = enforceRateLimit(request, 'clinical-medicine-qa', 60, 60_000);
  if (limited) return limited;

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
            message:
              'Provide patientQuestionTranscript, languageCode, and activePrescriptions.',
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

  // Deterministic safety gates BEFORE LLM:
  if (parsedInput.activePrescriptions.length === 0) {
    return NextResponse.json(
      {
        ok: true,
        data: {
          answerNativeScript: NO_RX_MESSAGES[parsedInput.languageCode],
          answerEnglishSummary:
            'No prescription is available in this session. Please check with clinic staff.',
          referencedMarker: null,
        },
      },
      { status: 200 }
    );
  }

  if (DOSE_CHANGE_REGEX.test(parsedInput.patientQuestionTranscript)) {
    return NextResponse.json(
      {
        ok: true,
        data: {
          answerNativeScript: DOSE_CHANGE_REFUSAL[parsedInput.languageCode],
          answerEnglishSummary:
            'Cannot advise stopping, skipping, or changing a prescribed dose. Please contact your prescribing clinician.',
          referencedMarker: null,
        },
      },
      { status: 200 }
    );
  }

  const explicitMatch =
    parsedInput.activePrescriptions.length === 1 && parsedInput.activePrescriptions[0]
      ? {
          item: parsedInput.activePrescriptions[0],
          matchedMarker:
            detectExplicitMarkerInQuestion(
              parsedInput.patientQuestionTranscript.toLowerCase()
            ) ??
            getItemMarkers(parsedInput.activePrescriptions[0])[0] ??
            parsedInput.activePrescriptions[0].marker,
        }
      : findExplicitlyReferencedPrescription(
          parsedInput.patientQuestionTranscript,
          parsedInput.activePrescriptions
        );

  if (parsedInput.activePrescriptions.length > 1 && !explicitMatch) {
    return NextResponse.json(
      {
        ok: true,
        data: {
          answerNativeScript: CLARIFY_MEDICINE_MESSAGES[parsedInput.languageCode],
          answerEnglishSummary:
            'Multiple prescriptions are active. Please say the medicine name or visual marker (Yellow Sun, Green Leaf, or Blue Moon).',
          referencedMarker: null,
        },
      },
      { status: 200 }
    );
  }

  try {
    const systemInstruction = [
      'You are a careful medication communication assistant for an Indian outpatient.',
      'Answer STRICTLY using ONLY the fields inside activePrescriptions (including matchedPrescription when provided).',
      'Marker mapping: yellow_sun = Yellow Sun (Morning), green_leaf = Green Leaf (Afternoon), blue_moon = Blue Moon (Night). Check both the markers array and marker field on each prescription.',
      'Explain drugName, dosagePattern, foodTiming, purposeSimple, and sideEffectsSimple warmly in languageCode native script (answerNativeScript) and concise English (answerEnglishSummary).',
      'NEVER recommend stopping, pausing, skipping, doubling, or changing a dose, and NEVER diagnose or invent clinical details not present in activePrescriptions.',
      'If the supplied prescription fields genuinely do not contain the requested fact (for example, unrelated diet/lab questions), state clearly that it is not in the prescription record and advise checking with clinic staff.',
      'Return ONLY JSON matching { answerNativeScript, answerEnglishSummary, referencedMarker }.',
    ].join(' ');

    const prompt = JSON.stringify({
      patientQuestionTranscript: parsedInput.patientQuestionTranscript,
      languageCode: parsedInput.languageCode,
      matchedPrescription: explicitMatch
        ? {
            drugName: explicitMatch.item.drugName,
            dosagePattern: explicitMatch.item.dosagePattern,
            foodTiming: explicitMatch.item.foodTiming,
            assignedMarkers: getItemMarkers(explicitMatch.item).map(
              (m) => `${m} (${STRIP_MARKER_META[m].label})`
            ),
            referencedMarker: explicitMatch.matchedMarker,
            purposeSimple: explicitMatch.item.purposeSimple,
            sideEffectsSimple: explicitMatch.item.sideEffectsSimple,
          }
        : null,
      activePrescriptions: parsedInput.activePrescriptions.map((rx) => ({
        ...rx,
        assignedMarkers: getItemMarkers(rx).map(
          (m) => `${m} (${STRIP_MARKER_META[m].label})`
        ),
      })),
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
    const validated = MedicineQaResponseSchema.parse(parsedJson);
    return NextResponse.json(
      {
        ok: true,
        data: {
          ...validated,
          referencedMarker:
            validated.referencedMarker ?? explicitMatch?.matchedMarker ?? null,
        },
      },
      { status: 200 }
    );
  } catch {
    const fallback = buildSafeFallbackMedicineAnswer(
      parsedInput.patientQuestionTranscript,
      parsedInput.activePrescriptions,
      parsedInput.languageCode
    );
    return NextResponse.json(
      { ok: true, fallbackMode: true, data: fallback },
      { status: 200 }
    );
  }
}
