import { z } from 'zod';

export const SupportedLangSchema = z.enum(['ta-IN', 'kn-IN', 'hi-IN', 'en-IN']);
export type SupportedLang = z.infer<typeof SupportedLangSchema>;

export const SarvamSttModeSchema = z.enum([
  'transcribe',
  'translate',
  'verbatim',
  'translit',
  'codemix',
]);
export type SarvamSttMode = z.infer<typeof SarvamSttModeSchema>;

export const UserRoleSchema = z.enum(['patient', 'nurse_proxy', 'doctor']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const DataSourceSchema = z.enum(['live', 'demo', 'fallback']);
export type DataSource = z.infer<typeof DataSourceSchema>;

export const VoiceMachineStateSchema = z.enum([
  'idle',
  'recording',
  'transcribing',
  'low_confidence_confirm',
  'processing_clinical',
  'speaking',
  'fallback_tap_mode',
  'error',
]);
export type VoiceMachineState = z.infer<typeof VoiceMachineStateSchema>;

export const StripMarkerSchema = z.enum(['yellow_sun', 'green_leaf', 'blue_moon']);
export type StripMarker = z.infer<typeof StripMarkerSchema>;

export interface StripMarkerMeta {
  readonly id: StripMarker;
  readonly label: string;
  readonly mealTiming: string;
  readonly hexColor: string;
  readonly badgeClasses: string;
  readonly iconName: 'Sun' | 'Leaf' | 'Moon';
}

export const STRIP_MARKER_META: Record<StripMarker, StripMarkerMeta> = {
  yellow_sun: {
    id: 'yellow_sun',
    label: 'Yellow Sun',
    mealTiming: 'Morning / After Breakfast',
    hexColor: '#FACC15',
    badgeClasses: 'bg-yellow-300 text-slate-950 border-2 border-slate-900',
    iconName: 'Sun',
  },
  green_leaf: {
    id: 'green_leaf',
    label: 'Green Leaf',
    mealTiming: 'Afternoon / With Lunch',
    hexColor: '#22C55E',
    badgeClasses: 'bg-green-500 text-slate-950 border-2 border-slate-900',
    iconName: 'Leaf',
  },
  blue_moon: {
    id: 'blue_moon',
    label: 'Blue Moon',
    mealTiming: 'Night / After Dinner',
    hexColor: '#3B82F6',
    badgeClasses: 'bg-blue-600 text-white border-2 border-slate-900',
    iconName: 'Moon',
  },
} as const;

export const StoppedMedicationSchema = z.object({
  name: z.string().min(1),
  reason: z.string().min(1),
});
export type StoppedMedication = z.infer<typeof StoppedMedicationSchema>;

export const EvidenceQuoteSchema = z.object({
  clinicalPoint: z.string().min(1),
  originalTranscript: z.string().min(1),
  englishTranslation: z.string().min(1),
});
export type EvidenceQuote = z.infer<typeof EvidenceQuoteSchema>;

export const FollowUpQuestionSchema = z.object({
  en: z.string().min(1),
  ta: z.string().min(1),
});
export type FollowUpQuestion = z.infer<typeof FollowUpQuestionSchema>;

export const ClinicalBriefSchema = z.object({
  chiefComplaint: z.array(z.string().min(1)).min(1),
  historyOfPresentIllness: z.array(z.string().min(1)),
  duration: z.string().min(1),
  currentMedications: z.array(z.string().min(1)),
  stoppedMedications: z.array(StoppedMedicationSchema),
  evidenceQuotes: z.array(EvidenceQuoteSchema).min(1),
  confidenceScore: z.number().min(0).max(1),
  suggestedFollowUpQuestions: z.array(FollowUpQuestionSchema).optional(),
});
export type ClinicalBrief = z.infer<typeof ClinicalBriefSchema>;

export const DoctorToPatientSchema = z.object({
  laymanNativeScript: z.string().min(1),
  laymanTransliteration: z.string().min(1),
  reassuranceNote: z.string().min(1),
  translationUnavailable: z.boolean().optional(),
});
export type DoctorToPatientResponse = z.infer<typeof DoctorToPatientSchema>;

export const FoodTimingSchema = z.enum(['before_food', 'after_food']);
export type FoodTiming = z.infer<typeof FoodTimingSchema>;

export const PrescriptionItemSchema = z.object({
  id: z.string().min(1),
  drugName: z.string().min(1),
  dosagePattern: z.string().min(1),
  foodTiming: FoodTimingSchema,
  marker: StripMarkerSchema,
  markers: z.array(StripMarkerSchema).min(1).optional(),
  purposeSimple: z.string().min(1),
  sideEffectsSimple: z.string().min(1),
  clinicianConfirmed: z.boolean().optional(),
});
export type PrescriptionItem = z.infer<typeof PrescriptionItemSchema>;

export interface PatientSession {
  readonly id: string;
  readonly name: string;
  readonly age?: number;
  readonly languageCode: SupportedLang;
  readonly source: DataSource;
  readonly activePrescriptions: readonly PrescriptionItem[];
}

export const TriageStatusSchema = z.enum([
  'improving',
  'neutral',
  'clinician_review',
  'emergency',
]);
export type TriageStatus = z.infer<typeof TriageStatusSchema>;

export const CheckInTriageSchema = z.object({
  status: TriageStatusSchema,
  suspectedMedicationMarker: StripMarkerSchema.nullable(),
  patientSpokenGuidance: z.string().min(1),
  doctorAlertBanner: z.string().nullable(),
  shouldPauseDose: z.boolean(),
  requiresClinicianReview: z.boolean(),
  isEmergency: z.boolean(),
  matchedRedFlags: z.array(z.string()),
  negatedFlags: z.array(z.string()).optional(),
  uncertaintyClarificationNeeded: z.boolean().optional(),
});
export type CheckInTriageResponse = z.infer<typeof CheckInTriageSchema>;

export const SttResponseSchema = z.object({
  request_id: z.string().default(''),
  transcript: z.string().default(''),
  language_code: z
    .string()
    .nullish()
    .transform((v) => v ?? null),
  language_probability: z
    .number()
    .min(0)
    .max(1)
    .nullish()
    .transform((v) => v ?? null),
});
export type SttResponse = z.infer<typeof SttResponseSchema>;

export interface SarvamSpeakerConfig {
  readonly v4FlashPersona: string;
  readonly v3FallbackSpeaker: 'priya' | 'kavya' | 'kavitha' | 'shruti' | 'ritu';
}

export const SARVAM_SPEAKER_MAP: Record<SupportedLang, SarvamSpeakerConfig> = {
  'ta-IN': {
    v4FlashPersona: 'ishita_ta_customer',
    v3FallbackSpeaker: 'priya',
  },
  'kn-IN': {
    v4FlashPersona: 'simran_en_customer',
    v3FallbackSpeaker: 'kavya',
  },
  'hi-IN': {
    v4FlashPersona: 'kavya_hi_conversational',
    v3FallbackSpeaker: 'priya',
  },
  'en-IN': {
    v4FlashPersona: 'simran_en_customer',
    v3FallbackSpeaker: 'shruti',
  },
} as const;
