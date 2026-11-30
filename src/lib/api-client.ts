import { SAMPLE_PATIENT_SCENARIOS } from "@/data/samplePatients";
import type {
  CheckInTriageResponse,
  ClinicalBrief,
  DataSource,
  DoctorToPatientResponse,
  EvidenceQuote,
  FollowUpQuestion,
  PrescriptionItem,
  SarvamSttMode,
  StoppedMedication,
  StripMarker,
  SupportedLang,
} from "@/types/clinical";

export interface IntakeTranscript {
  transcriptNative: string;
  transcriptEn: string;
  symptoms: string[];
  viaProxy: boolean;
}

export interface BridgeBrief {
  patient: {
    id: string;
    name: string;
    age?: number;
    languageCode: SupportedLang;
    languageLabel: string;
    viaProxy: boolean;
  };
  source: DataSource;
  confidenceScore: number;
  chiefComplaint: string[];
  historyOfPresentIllness: string[];
  duration: string;
  currentMeds: string[];
  stoppedMeds: StoppedMedication[];
  evidenceQuotes: EvidenceQuote[];
}

export type BridgeQuestion = FollowUpQuestion;

export interface IntakeSessionPayload {
  intake: IntakeTranscript;
  bridgeBrief: BridgeBrief;
  bridgeQuestions: BridgeQuestion[];
  suggestedPrescriptions?: readonly PrescriptionItem[];
  source: DataSource;
  languageCode: SupportedLang;
  patientName: string;
  patientAge?: number;
}

export interface DoctorTranslationResult {
  laymanNativeScript: string;
  translationUnavailable: boolean;
  source: DataSource;
}

export interface PatientReplyResult {
  en: string;
  source: DataSource;
}

export interface MedicineQaClientResult {
  questionEn: string;
  answerNativeScript: string;
  answerEnglishSummary: string;
  referencedMarker: StripMarker | null;
  source: DataSource;
}

export interface CheckInClientResult extends CheckInTriageResponse {
  transcriptEn: string;
  source: DataSource;
}

interface SttApiPayload {
  ok?: boolean;
  fallbackMode?: boolean;
  keyMissing?: boolean;
  transcript?: string;
  languageCode?: SupportedLang;
  needsClarification?: boolean;
  clarificationPromptNative?: string | null;
  error?: { code?: string; message?: string };
}

interface IntakeSummaryApiPayload {
  ok?: boolean;
  fallbackMode?: boolean;
  data?: ClinicalBrief & { patientConfirmationNative?: string };
  error?: { code?: string; message?: string };
}

interface DoctorToPatientApiPayload {
  ok?: boolean;
  fallbackMode?: boolean;
  data?: DoctorToPatientResponse;
  error?: { code?: string; message?: string };
}

interface MedicineQaApiPayload {
  ok?: boolean;
  fallbackMode?: boolean;
  data?: {
    answerNativeScript: string;
    answerEnglishSummary: string;
    referencedMarker: StripMarker | null;
  };
  error?: { code?: string; message?: string };
}

interface RecoveryCheckInApiPayload {
  ok?: boolean;
  fallbackMode?: boolean;
  data?: CheckInTriageResponse;
  error?: { code?: string; message?: string };
}

export const LANG_DISPLAY_MAP: Record<SupportedLang, string> = {
  "ta-IN": "Tamil",
  "kn-IN": "Kannada",
  "hi-IN": "Hindi",
  "en-IN": "English",
};

const DEFAULT_BRIDGE_QUESTIONS: BridgeQuestion[] = [
  {
    en: "Can you point to exactly where it hurts?",
    ta: "சரியாக எங்கே வலிக்கிறது என்று காட்ட முடியுமா?",
  },
  {
    en: "When did you first notice this happening?",
    ta: "இது எப்போது முதன்முதலில் தொடங்கியது?",
  },
  {
    en: "Have there been any changes in your regular medicines?",
    ta: "வழக்கமாகச் சாப்பிடும் மாத்திரைகளில் ஏதேனும் மாற்றம் உள்ளதா?",
  },
];

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor {
  const win = window as Window & {
    webkitAudioContext?: AudioContextConstructor;
  };
  const Ctor = window.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) {
    throw new Error("AudioContext is unavailable in this browser.");
  }
  return Ctor;
}

/**
 * Transcodes browser MediaRecorder audio (audio/webm;codecs=opus or audio/mp4)
 * into uncompressed 16 kHz mono 16-bit PCM WAV required by Sarvam STT REST endpoint
 * (keeps 25s recordings ~800 KB, safely under serverless payload caps).
 */
export async function convertToWav(blob: Blob): Promise<Blob> {
  const AudioCtx = getAudioContextConstructor();
  const audioContext = new AudioCtx();

  try {
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await audioContext.decodeAudioData(arrayBuffer);

    let audioBuffer = decoded;
    const targetSampleRate = 16_000;
    if (
      typeof OfflineAudioContext !== "undefined" &&
      (decoded.sampleRate !== targetSampleRate || decoded.numberOfChannels > 1)
    ) {
      try {
        const targetLength = Math.max(
          1,
          Math.ceil(decoded.duration * targetSampleRate)
        );
        const offline = new OfflineAudioContext(1, targetLength, targetSampleRate);
        const source = offline.createBufferSource();
        source.buffer = decoded;
        source.connect(offline.destination);
        source.start(0);
        audioBuffer = await offline.startRendering();
      } catch {
        audioBuffer = decoded;
      }
    }

    const numChannels = 1;
    const frameCount = audioBuffer.length;
    const bytesPerSample = 2;
    const dataLength = frameCount * numChannels * bytesPerSample;
    const totalLength = 44 + dataLength;

    const buffer = new ArrayBuffer(totalLength);
    const view = new DataView(buffer);
    let pos = 0;

    const writeUint16 = (val: number) => {
      view.setUint16(pos, val, true);
      pos += 2;
    };
    const writeUint32 = (val: number) => {
      view.setUint32(pos, val, true);
      pos += 4;
    };
    const writeAscii = (str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(pos++, str.charCodeAt(i));
      }
    };

    writeAscii("RIFF");
    writeUint32(totalLength - 8);
    writeAscii("WAVE");
    writeAscii("fmt ");
    writeUint32(16);
    writeUint16(1);
    writeUint16(numChannels);
    writeUint32(audioBuffer.sampleRate);
    writeUint32(audioBuffer.sampleRate * numChannels * bytesPerSample);
    writeUint16(numChannels * bytesPerSample);
    writeUint16(16);
    writeAscii("data");
    writeUint32(dataLength);

    const channels: Float32Array[] = [];
    for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
      channels.push(audioBuffer.getChannelData(ch));
    }

    for (let offset = 0; offset < frameCount; offset++) {
      let sum = 0;
      for (let ch = 0; ch < channels.length; ch++) {
        sum += channels[ch]?.[offset] ?? 0;
      }
      const rawSample = channels.length > 0 ? sum / channels.length : 0;
      const clamped = Math.max(-1, Math.min(1, rawSample));
      const int16 =
        clamped < 0
          ? Math.round(clamped * 32768)
          : Math.round(clamped * 32767);
      view.setInt16(pos, int16, true);
      pos += 2;
    }

    return new Blob([buffer], { type: "audio/wav" });
  } finally {
    await audioContext.close().catch(() => undefined);
  }
}

async function uploadAudioForStt(
  audioBlob: Blob,
  mode: SarvamSttMode,
  preferredLanguage?: SupportedLang
): Promise<{
  transcript: string;
  languageCode: SupportedLang;
  source: DataSource;
}> {
  let uploadBlob: Blob = audioBlob;
  let uploadFilename = "recording.wav";
  const baseType = (audioBlob.type || "").split(";")[0]?.trim() ?? "";

  if (baseType === "audio/wav") {
    uploadBlob = audioBlob;
  } else {
    try {
      uploadBlob = await convertToWav(audioBlob);
    } catch {
      const safeType = baseType || "audio/mp4";
      uploadBlob = new Blob([audioBlob], { type: safeType });
      uploadFilename = safeType.includes("ogg")
        ? "recording.ogg"
        : safeType.includes("webm")
          ? "recording.webm"
          : "recording.mp4";
    }
  }

  const formData = new FormData();
  formData.append("file", uploadBlob, uploadFilename);
  formData.append("mode", mode);

  const sttRes = await fetch("/api/stt", { method: "POST", body: formData });
  const sttData = (await sttRes.json()) as SttApiPayload;

  if (!sttRes.ok) {
    throw new Error(sttData.error?.message ?? "Speech transcription failed");
  }

  const rawTranscript = (sttData.transcript ?? "").trim();
  if (!rawTranscript) {
    if (sttData.keyMissing) {
      throw new Error(
        "Live speech key (SARVAM_API_KEY) is not configured. Use Preloaded Demo Sample or ask clinic staff."
      );
    }
    if (sttData.needsClarification) {
      throw new Error(
        sttData.clarificationPromptNative ??
          "Low speech confidence or background noise. Please hold the mic closer and repeat."
      );
    }
    throw new Error("Empty speech transcript received. Please try speaking again.");
  }

  return {
    transcript: rawTranscript,
    languageCode: sttData.languageCode ?? preferredLanguage ?? "ta-IN",
    source: sttData.fallbackMode ? "fallback" : "live",
  };
}

export function buildDemoIntakePayload(
  scenarioIndex = 0,
  viaProxy = false
): IntakeSessionPayload {
  const scenario =
    SAMPLE_PATIENT_SCENARIOS[scenarioIndex] ?? SAMPLE_PATIENT_SCENARIOS[0];
  if (!scenario) {
    throw new Error("No sample patient scenarios configured.");
  }

  const firstQuote = scenario.clinicalBrief.evidenceQuotes[0];
  const englishSummary =
    firstQuote?.englishTranslation ??
    scenario.clinicalBrief.chiefComplaint.join("; ");

  return {
    intake: {
      transcriptNative: scenario.intakeTranscript,
      transcriptEn: englishSummary,
      symptoms: scenario.clinicalBrief.chiefComplaint,
      viaProxy,
    },
    bridgeBrief: {
      patient: {
        id: scenario.id,
        name: scenario.patientName,
        age: scenario.patientAge,
        languageCode: scenario.languageCode,
        languageLabel: LANG_DISPLAY_MAP[scenario.languageCode],
        viaProxy,
      },
      source: "demo",
      confidenceScore: scenario.clinicalBrief.confidenceScore,
      chiefComplaint: scenario.clinicalBrief.chiefComplaint,
      historyOfPresentIllness: scenario.clinicalBrief.historyOfPresentIllness,
      duration: scenario.clinicalBrief.duration,
      currentMeds: scenario.clinicalBrief.currentMedications,
      stoppedMeds: scenario.clinicalBrief.stoppedMedications,
      evidenceQuotes: scenario.clinicalBrief.evidenceQuotes,
    },
    bridgeQuestions:
      scenario.clinicalBrief.suggestedFollowUpQuestions ??
      DEFAULT_BRIDGE_QUESTIONS,
    suggestedPrescriptions: scenario.prescriptions,
    source: "demo",
    languageCode: scenario.languageCode,
    patientName: scenario.patientName,
    patientAge: scenario.patientAge,
  };
}

export async function processIntakeAudio(
  audioBlob: Blob,
  viaProxy = false,
  patientMeta?: {
    id: string;
    name: string;
    age?: number;
    preferredLanguage?: SupportedLang;
  }
): Promise<IntakeSessionPayload> {
  const stt = await uploadAudioForStt(
    audioBlob,
    "codemix",
    patientMeta?.preferredLanguage
  );

  const clinicalController = new AbortController();
  const clinicalTimer = setTimeout(() => clinicalController.abort(), 28_000);
  let clinicalRes: Response;
  try {
    clinicalRes = await fetch("/api/clinical/intake-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rawTranscript: stt.transcript,
        languageCode: stt.languageCode,
        role: viaProxy ? "nurse_proxy" : "patient",
        triageGuardrail: "TRAINED_MD_NO_DIAGNOSIS",
      }),
      signal: clinicalController.signal,
    });
  } finally {
    clearTimeout(clinicalTimer);
  }

  const clinicalData = (await clinicalRes.json()) as IntakeSummaryApiPayload;

  if (!clinicalRes.ok || !clinicalData.data) {
    throw new Error(
      clinicalData.error?.message ?? "Clinical extraction failed"
    );
  }

  const brief = clinicalData.data;
  const firstQuote = brief.evidenceQuotes[0];
  const englishSummary =
    firstQuote?.englishTranslation ??
    brief.chiefComplaint[0] ??
    "Clinician review required";

  const combinedSource: DataSource =
    stt.source === "fallback" || clinicalData.fallbackMode ? "fallback" : "live";

  const patientName = patientMeta?.name ?? "Walk-in Outpatient";

  return {
    intake: {
      transcriptNative: stt.transcript,
      transcriptEn: englishSummary,
      symptoms: brief.chiefComplaint,
      viaProxy,
    },
    bridgeBrief: {
      patient: {
        id: patientMeta?.id ?? `live-${Date.now()}`,
        name: patientName,
        age: patientMeta?.age,
        languageCode: stt.languageCode,
        languageLabel: LANG_DISPLAY_MAP[stt.languageCode],
        viaProxy,
      },
      source: combinedSource,
      confidenceScore: brief.confidenceScore,
      chiefComplaint: brief.chiefComplaint,
      historyOfPresentIllness: brief.historyOfPresentIllness,
      duration: brief.duration,
      currentMeds: brief.currentMedications,
      stoppedMeds: brief.stoppedMedications,
      evidenceQuotes: brief.evidenceQuotes,
    },
    bridgeQuestions:
      brief.suggestedFollowUpQuestions &&
      brief.suggestedFollowUpQuestions.length > 0
        ? brief.suggestedFollowUpQuestions
        : DEFAULT_BRIDGE_QUESTIONS,
    source: combinedSource,
    languageCode: stt.languageCode,
    patientName,
    patientAge: patientMeta?.age,
  };
}

export async function translateDoctorQuestion(
  question: string,
  targetLanguageCode: SupportedLang
): Promise<DoctorTranslationResult> {
  const res = await fetch("/api/clinical/doctor-to-patient", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      doctorQuestionEnglish: question,
      targetLanguageCode,
    }),
  });

  const payload = (await res.json()) as DoctorToPatientApiPayload;
  if (!res.ok || !payload.data) {
    throw new Error(payload.error?.message ?? "Translation failed");
  }

  return {
    laymanNativeScript: payload.data.laymanNativeScript,
    translationUnavailable: Boolean(payload.data.translationUnavailable),
    source: payload.fallbackMode ? "fallback" : "live",
  };
}

export async function processPatientReply(
  audioBlob: Blob
): Promise<PatientReplyResult> {
  const stt = await uploadAudioForStt(audioBlob, "translate");
  return {
    en: stt.transcript,
    source: stt.source,
  };
}

export async function askMedicineQuestion(
  audioBlob: Blob,
  languageCode: SupportedLang,
  activePrescriptions: readonly PrescriptionItem[]
): Promise<MedicineQaClientResult> {
  const stt = await uploadAudioForStt(audioBlob, "translate", languageCode);

  const res = await fetch("/api/clinical/medicine-qa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      patientQuestionTranscript: stt.transcript,
      languageCode,
      activePrescriptions,
    }),
  });

  const payload = (await res.json()) as MedicineQaApiPayload;
  if (!res.ok || !payload.data) {
    throw new Error(payload.error?.message ?? "Medicine Q&A failed");
  }

  return {
    questionEn: stt.transcript,
    answerNativeScript: payload.data.answerNativeScript,
    answerEnglishSummary: payload.data.answerEnglishSummary,
    referencedMarker: payload.data.referencedMarker,
    source: payload.fallbackMode ? "fallback" : stt.source,
  };
}

export async function submitRecoveryCheckin(
  audioBlob: Blob,
  languageCode: SupportedLang,
  activePrescriptions: readonly PrescriptionItem[]
): Promise<CheckInClientResult> {
  const stt = await uploadAudioForStt(audioBlob, "translate", languageCode);

  const res = await fetch("/api/clinical/recovery-checkin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      patientFeedbackTranscript: stt.transcript,
      languageCode,
      activePrescriptions,
    }),
  });

  const payload = (await res.json()) as RecoveryCheckInApiPayload;
  if (!res.ok || !payload.data) {
    throw new Error(payload.error?.message ?? "Recovery check-in failed");
  }

  return {
    ...payload.data,
    transcriptEn: stt.transcript,
    source: payload.fallbackMode ? "fallback" : stt.source,
  };
}
