import type { StripMarker } from '@/types/clinical';

interface RedFlagPattern {
  readonly label: string;
  readonly regex: RegExp;
}

const RED_FLAG_PATTERNS: readonly RedFlagPattern[] = [
  {
    label: 'dizziness',
    regex: /\b(dizzy|dizziness|vertigo|lightheaded|chakkar|ghabrahat)\b|தலைச்சுற்றல்|ತಲೆಸುತ್ತು|चक्कर/i,
  },
  {
    label: 'swelling',
    regex: /\b(swelling|swollen|edema|soojan|sujan|veekam)\b|வீக்கம்|ಊತ|सूजन/i,
  },
  {
    label: 'rash',
    regex: /\b(rash|rashes|hives|allergy|allergic|khujli|laal|itch|itching)\b|அரிப்பு|தடிப்பு|ತುರಿಕೆ|खुजली|चकत्ते/i,
  },
  {
    label: 'breathing_difficulty',
    regex: /\b(breath|breathing|breathless|shortness of breath|dyspnea|saans|dum)\b|மூச்சு|உசிர்|ಉಸಿರು|सांस/i,
  },
  {
    label: 'chest_pain',
    regex: /\b(chest pain|chest tightness|seene mein dard|nenju vali)\b|நெஞ்சு வலி|ಎದೆ ನೋವು|सीने में दर्द/i,
  },
  {
    label: 'severe_vomiting',
    regex: /\b(vomiting|vomit|ulti|waanti|vaanthi)\b|வாந்தி|ವಾಂತಿ|उल्टी/i,
  },
] as const;

export function detectDeterministicRedFlags(transcript: string): string[] {
  const normalized = transcript.trim();
  if (!normalized) {
    return [];
  }

  const matched: string[] = [];
  for (const pattern of RED_FLAG_PATTERNS) {
    if (pattern.regex.test(normalized)) {
      matched.push(pattern.label);
    }
  }
  return matched;
}

export function inferSuspectedMarkerFromTranscript(
  transcript: string
): StripMarker | null {
  const lower = transcript.toLowerCase();
  if (
    lower.includes('blue moon') ||
    lower.includes('night') ||
    lower.includes('raat') ||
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
