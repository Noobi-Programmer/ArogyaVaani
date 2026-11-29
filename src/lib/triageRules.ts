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
  /\b(no|not|without|never|don't have|dont have|do not have|neither|nor|nahi|nahin|na|mat)\b/i;

const CLAUSE_BREAK_REGEX = /[,.;!?]|\b(?:but|however|though|except|still|yet)\b/i;

const POST_NEGATION_REGEX =
  /^\s*(?:\w+\s+){0,2}?(?:nahi|nahin|illa|illai|ila|இல்லை|இல்ல|ಇಲ್ಲ|नहीं|मत|absent|none|resolved|gone)\b/i;

function isMatchNegated(text: string, matchIndex: number, matchLength: number): boolean {
  const before = text.slice(Math.max(0, matchIndex - 60), matchIndex);
  const lastClauseParts = before.split(CLAUSE_BREAK_REGEX);
  const localBefore = lastClauseParts[lastClauseParts.length - 1] ?? before;
  const after = text.slice(matchIndex + matchLength, matchIndex + matchLength + 40);
  return NEGATION_CUE_REGEX.test(localBefore) || POST_NEGATION_REGEX.test(after);
}

export interface TriageEvaluation {
  readonly isEmergency: boolean;
  readonly requiresClinicianReview: boolean;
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
    const match = pattern.regex.exec(normalized);
    if (!match || match.index === undefined) {
      continue;
    }
    if (isMatchNegated(normalized, match.index, match[0].length)) {
      negatedFlags.push(pattern.label);
      continue;
    }
    if (pattern.severity === 'emergency') {
      matchedEmergencyFlags.push(pattern.label);
    } else {
      matchedReviewFlags.push(pattern.label);
    }
  }

  const matchedAllFlags = [...matchedEmergencyFlags, ...matchedReviewFlags];
  const isEmergency = matchedEmergencyFlags.length > 0;
  const requiresClinicianReview = matchedAllFlags.length > 0;

  return {
    isEmergency,
    requiresClinicianReview,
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
    lower.includes('ராத்திரி') ||
    lower.includes('ರಾತ್ರಿ') ||
    lower.includes('नीली')
  ) {
    return 'blue_moon';
  }
  if (
    lower.includes('green leaf') ||
    lower.includes('afternoon') ||
    lower.includes('lunch') ||
    lower.includes('dopahar') ||
    lower.includes('மதியம்') ||
    lower.includes('ಮಧ್ಯಾಹ್ನ')
  ) {
    return 'green_leaf';
  }
  if (
    lower.includes('yellow sun') ||
    lower.includes('morning') ||
    lower.includes('breakfast') ||
    lower.includes('subah') ||
    lower.includes('காலை') ||
    lower.includes('ಬೆಳಿಗ್ಗೆ')
  ) {
    return 'yellow_sun';
  }
  return null;
}
