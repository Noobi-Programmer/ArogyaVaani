import type { StripMarker } from '@/types/clinical';

interface SymptomPattern {
  readonly label: string;
  readonly severity: 'emergency' | 'clinician_review';
  readonly regex: RegExp;
}

const SYMPTOM_PATTERNS: readonly SymptomPattern[] = [
  {
    label: 'chest_pain',
    severity: 'emergency',
    regex:
      /\b(chest pain|chest tightness|crushing chest|seene mein dard|nenju vali)\b|நெஞ்சு வலி|மார்பு வலி|ಎದೆ ನೋವು|सीने में दर्द/i,
  },
  {
    label: 'severe_breathing_difficulty',
    severity: 'emergency',
    regex:
      /\b(cannot breathe|can't breathe|severe breath|shortness of breath|breathless|dyspnea|saans phool|dum ghut)\b|மூச்சு திணறல்|மூச்சு விட முடிய|ಉಸಿರಾಡಲು ಕಷ್ಟ|सांस लेने में तकलीफ/i,
  },
  {
    label: 'fainting_unresponsive',
    severity: 'emergency',
    regex:
      /\b(fainting|fainted|unconscious|passed out|behosh|mayakkam)\b|மயக்கம்|நினைவிழ|ಮೂರ್ಛೆ|बेहोश/i,
  },
  {
    label: 'face_throat_swelling',
    severity: 'emergency',
    regex:
      /\b(throat swelling|face swelling|lip swelling|tongue swelling|swollen throat|gala sooj)\b|தொண்டை வீக்கம்|முகம் வீக்கம்|ಮುಖ ಊತ|गले में सूजन/i,
  },
  {
    label: 'dizziness',
    severity: 'clinician_review',
    regex:
      /\b(dizzy|dizziness|vertigo|lightheaded|chakkar|ghabrahat)\b|தலைச்சுற்றல்|ತಲೆಸುತ್ತು|चक्कर/i,
  },
  {
    label: 'swelling',
    severity: 'clinician_review',
    regex: /\b(swelling|swollen|edema|soojan|sujan|veekam)\b|வீக்கம்|ಊತ|सूजन/i,
  },
  {
    label: 'rash',
    severity: 'clinician_review',
    regex:
      /\b(rash|rashes|hives|allergy|allergic|khujli|laal|itch|itching)\b|அரிப்பு|தடிப்பு|ತುರಿಕೆ|खुजली|चकत्ते/i,
  },
  {
    label: 'severe_vomiting',
    severity: 'clinician_review',
    regex: /\b(vomiting|vomit|ulti|waanti|vaanthi)\b|வாந்தி|ವಾಂತಿ|उल्टी/i,
  },
] as const;

const NEGATION_CUE_REGEX =
  /\b(no|not|without|never|don't have|dont have|do not have|neither|nor|nahi|nahin|na|mat|illai|illa)\b|இல்லை|இல்ல|ಇಲ್ಲ|नहीं|मत/i;

const CLAUSE_BREAK_REGEX =
  /[,.;!?:\n]|\b(?:and|but|however|though|except|still|yet|now|after|later|before|earlier|previously|lekin|par|magar|aanaal|aur)\b|ஆனால்|மற்றும்|लेकिन|पर|और|ಆದರೆ|ಮತ್ತು/i;

const POST_NEGATION_REGEX =
  /^\s*(?:\w+\s+){0,2}?(?:nahi|nahin|illa|illai|ila|இல்லை|இல்ல|ಇಲ್ಲ|नहीं|मत|absent|none|resolved|gone)\b/i;

const IMPROVEMENT_CUE_REGEX =
  /\b(better|improving|improved|good|fine|well|recovered|reduced|comfortable|okay|ok|normal|relief|relieved|theek|behtar|achha|accha)\b|நல்லா|நல்ல|குறைஞ்சிருக்கு|குறைந்துள்ளது|பரவாஇல்ல|ಚೆನ್ನಾಗಿ|ಕಡಿಮೆ|सुधार|बेहतर|ठीक/i;

function isMatchNegated(text: string, matchIndex: number, matchLength: number): boolean {
  const before = text.slice(Math.max(0, matchIndex - 50), matchIndex);
  const lastClauseParts = before.split(CLAUSE_BREAK_REGEX);
  const localBefore = lastClauseParts[lastClauseParts.length - 1] ?? before;

  const rawAfter = text.slice(
    matchIndex + matchLength,
    matchIndex + matchLength + 40
  );
  const localAfter = rawAfter.split(CLAUSE_BREAK_REGEX)[0] ?? rawAfter;

  return (
    NEGATION_CUE_REGEX.test(localBefore) || POST_NEGATION_REGEX.test(localAfter)
  );
}

export interface TriageEvaluation {
  readonly isEmergency: boolean;
  readonly requiresClinicianReview: boolean;
  readonly hasImprovementCue: boolean;
  readonly matchedEmergencyFlags: string[];
  readonly matchedReviewFlags: string[];
  readonly matchedAllFlags: string[];
  readonly negatedFlags: string[];
  readonly suspectedMarker: StripMarker | null;
}

export function evaluateCheckInTriage(transcript: string): TriageEvaluation {
  const normalized = transcript.trim();
  const suspectedMarker = inferSuspectedMarkerFromTranscript(normalized);

  if (!normalized) {
    return {
      isEmergency: false,
      requiresClinicianReview: false,
      hasImprovementCue: false,
      matchedEmergencyFlags: [],
      matchedReviewFlags: [],
      matchedAllFlags: [],
      negatedFlags: [],
      suspectedMarker,
    };
  }

  const matchedEmergencyFlags: string[] = [];
  const matchedReviewFlags: string[] = [];
  const negatedFlags: string[] = [];

  for (const pattern of SYMPTOM_PATTERNS) {
    const flags = pattern.regex.flags.includes('g')
      ? pattern.regex.flags
      : `${pattern.regex.flags}g`;
    const globalRegex = new RegExp(pattern.regex.source, flags);

    let sawAnyMatch = false;
    let sawPositiveMatch = false;
    let sawNegatedMatch = false;
    let match: RegExpExecArray | null;

    while ((match = globalRegex.exec(normalized)) !== null) {
      if (match[0].length === 0) {
        globalRegex.lastIndex += 1;
        continue;
      }
      sawAnyMatch = true;
      if (isMatchNegated(normalized, match.index, match[0].length)) {
        sawNegatedMatch = true;
      } else {
        sawPositiveMatch = true;
      }
    }

    if (!sawAnyMatch) {
      continue;
    }

    if (sawPositiveMatch) {
      if (pattern.severity === 'emergency') {
        matchedEmergencyFlags.push(pattern.label);
      } else {
        matchedReviewFlags.push(pattern.label);
      }
    } else if (sawNegatedMatch) {
      negatedFlags.push(pattern.label);
    }
  }

  const matchedAllFlags = [...matchedEmergencyFlags, ...matchedReviewFlags];
  const isEmergency = matchedEmergencyFlags.length > 0;
  const requiresClinicianReview = matchedAllFlags.length > 0;

  let hasImprovementCue = false;
  const impFlags = IMPROVEMENT_CUE_REGEX.flags.includes('g')
    ? IMPROVEMENT_CUE_REGEX.flags
    : `${IMPROVEMENT_CUE_REGEX.flags}g`;
  const impRegex = new RegExp(IMPROVEMENT_CUE_REGEX.source, impFlags);
  let impMatch: RegExpExecArray | null;
  while ((impMatch = impRegex.exec(normalized)) !== null) {
    if (impMatch[0].length === 0) {
      impRegex.lastIndex += 1;
      continue;
    }
    if (!isMatchNegated(normalized, impMatch.index, impMatch[0].length)) {
      hasImprovementCue = true;
      break;
    }
  }

  return {
    isEmergency,
    requiresClinicianReview,
    hasImprovementCue,
    matchedEmergencyFlags,
    matchedReviewFlags,
    matchedAllFlags,
    negatedFlags,
    suspectedMarker,
  };
}

export function detectDeterministicRedFlags(transcript: string): string[] {
  return evaluateCheckInTriage(transcript).matchedAllFlags;
}

export function inferSuspectedMarkerFromTranscript(
  transcript: string
): StripMarker | null {
  const lower = transcript.toLowerCase();
  if (
    lower.includes('blue moon') ||
    lower.includes('night') ||
    lower.includes('raat') ||
    lower.includes('raathri') ||
    lower.includes('rathri') ||
    lower.includes('neela') ||
    lower.includes('neeli') ||
    lower.includes('chand') ||
    lower.includes('ராத்திரி') ||
    lower.includes('ರಾತ್ರಿ') ||
    lower.includes('नीली') ||
    lower.includes('नीला') ||
    lower.includes('चाँद') ||
    lower.includes('चांद')
  ) {
    return 'blue_moon';
  }
  if (
    lower.includes('green leaf') ||
    lower.includes('afternoon') ||
    lower.includes('lunch') ||
    lower.includes('dopahar') ||
    lower.includes('hara') ||
    lower.includes('hari') ||
    lower.includes('patta') ||
    lower.includes('மதியம்') ||
    lower.includes('ಮಧ್ಯಾಹ್ನ') ||
    lower.includes('हरा') ||
    lower.includes('हरी') ||
    lower.includes('पत्ता')
  ) {
    return 'green_leaf';
  }
  if (
    lower.includes('yellow sun') ||
    lower.includes('morning') ||
    lower.includes('breakfast') ||
    lower.includes('subah') ||
    lower.includes('peela') ||
    lower.includes('peeli') ||
    lower.includes('suraj') ||
    lower.includes('காலை') ||
    lower.includes('ಬೆಳಿಗ್ಗೆ') ||
    lower.includes('पीला') ||
    lower.includes('पीली') ||
    lower.includes('सूरज')
  ) {
    return 'yellow_sun';
  }
  return null;
}
