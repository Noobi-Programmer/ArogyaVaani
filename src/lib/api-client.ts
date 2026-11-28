import type {
  ClinicalBrief,
  DoctorToPatientResponse,
  FollowUpQuestion,
  StoppedMedication,
  SupportedLang,
} from "@/types/clinical";

export interface IntakeTranscript {
  transcriptTa: string;
  transcriptEn: string;
  symptoms: string[];
  viaProxy: boolean;
}

export interface BridgeQuote {
  ta: string;
  en: string;
}

export interface BridgeBrief {
  patient: {
    name: string;
    age: number;
    language: string;
    viaProxy: boolean;
  };
  chiefComplaint: {
    summary: string;
    quote: BridgeQuote;
  };
  duration: {
    summary: string;
  };
  currentMeds: string[];
  stoppedMeds: StoppedMedication[];
}

export type BridgeQuestion = FollowUpQuestion;

export interface IntakeSessionPayload {
  intake: IntakeTranscript;
  bridgeBrief: BridgeBrief;
  bridgeQuestions: BridgeQuestion[];
}

interface SttApiPayload {
  ok?: boolean;
  fallbackMode?: boolean;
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

const LANG_DISPLAY_MAP: Record<SupportedLang, string> = {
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
    en: "Does it get worse after eating or walking?",
    ta: "சாப்பிட்ட பிறகோ அல்லது நடக்கும்போதோ இது அதிகமாகிறதா?",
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
 * into uncompressed 16-bit PCM WAV required by Sarvam STT.
 */
async function convertToWav(blob: Blob): Promise<Blob> {
  const AudioCtx = getAudioContextConstructor();
  const audioContext = new AudioCtx();

  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

    const numChannels = audioBuffer.numberOfChannels;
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
    writeUint16(1); // PCM
    writeUint16(numChannels);
    writeUint32(audioBuffer.sampleRate);
    writeUint32(audioBuffer.sampleRate * numChannels * bytesPerSample);
    writeUint16(numChannels * bytesPerSample);
    writeUint16(16);
    writeAscii("data");
    writeUint32(dataLength);

    const channels: Float32Array[] = [];
    for (let ch = 0; ch < numChannels; ch++) {
      channels.push(audioBuffer.getChannelData(ch));
    }

    for (let offset = 0; offset < frameCount; offset++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const channelData = channels[ch];
        const rawSample = channelData?.[offset] ?? 0;
        const clamped = Math.max(-1, Math.min(1, rawSample));
        const int16 =
          clamped < 0
            ? Math.round(clamped * 32768)
            : Math.round(clamped * 32767);
        view.setInt16(pos, int16, true);
        pos += 2;
      }
    }

    return new Blob([buffer], { type: "audio/wav" });
  } finally {
    await audioContext.close().catch(() => undefined);
  }
}

export function buildDemoIntakePayload(viaProxy = false): IntakeSessionPayload {
  const transcriptTa =
    "எனக்கு நெஞ்சு வலி வருகிறது. இரண்டு நாட்களாக இருக்கிறது. நடக்கும் போது மூச்சு வாங்குகிறது.";
  const transcriptEn =
    "I have chest pain. It has been there for two days. I get breathless when I walk.";

  return {
    intake: {
      transcriptTa,
      transcriptEn,
      symptoms: ["Chest pain", "2 days", "Breathless on walking", "Speaks Tamil"],
      viaProxy,
    },
    bridgeBrief: {
      patient: {
        name: "Lakshmi Narayanan",
        age: 67,
        language: "Tamil",
        viaProxy,
      },
      chiefComplaint: {
        summary: "Central chest discomfort with exertional breathlessness",
        quote: { ta: transcriptTa, en: transcriptEn },
      },
      duration: { summary: "2 days" },
      currentMeds: [],
      stoppedMeds: [],
    },
    bridgeQuestions: [
      {
        en: "Does the pain spread to your left arm, jaw, or back?",
        ta: "வலி இடது கை, தாடை அல்லது முதுகுக்குப் பரவுகிறதா?",
      },
      {
        en: "Any ankle swelling or breathlessness when lying flat?",
        ta: "காலில் வீக்கம் அல்லது படுக்கும்போது மூச்சுத் திணறல் உள்ளதா?",
      },
      {
        en: "Have you had sweating or dizziness along with the pain?",
        ta: "வலியுடன் வியர்வை அல்லது தலைச்சுற்றல் வந்ததா?",
      },
    ],
  };
}

export async function processIntakeAudio(
  audioBlob: Blob,
  viaProxy = false
): Promise<IntakeSessionPayload> {
  const wavBlob = await convertToWav(audioBlob);

  const formData = new FormData();
  formData.append("file", wavBlob, "intake.wav");

  const sttRes = await fetch("/api/stt", { method: "POST", body: formData });
  const sttData = (await sttRes.json()) as SttApiPayload;

  if (!sttRes.ok) {
    throw new Error(sttData.error?.message ?? "Speech transcription failed");
  }

  const rawTranscript = (sttData.transcript ?? "").trim();
  if (!rawTranscript) {
    if (sttData.fallbackMode || sttData.needsClarification) {
      throw new Error(
        sttData.clarificationPromptNative ??
          "Could not hear clearly. Please try again or tap Load Tamil Demo Sample."
      );
    }
    throw new Error("Empty speech transcript received.");
  }

  const detectedLang: SupportedLang = sttData.languageCode ?? "ta-IN";

  const clinicalRes = await fetch("/api/clinical/intake-summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawTranscript,
      languageCode: detectedLang,
      role: viaProxy ? "nurse_proxy" : "patient",
      triageGuardrail: "TRAINED_MD_NO_DIAGNOSIS",
    }),
  });

  const clinicalData = (await clinicalRes.json()) as IntakeSummaryApiPayload;

  if (!clinicalRes.ok || !clinicalData.data) {
    throw new Error(
      clinicalData.error?.message ?? "Clinical extraction failed"
    );
  }

  const brief = clinicalData.data;
  const firstQuote = brief.evidenceQuotes[0];
  const englishSummary = firstQuote?.englishTranslation ?? brief.chiefComplaint;

  const intake: IntakeTranscript = {
    transcriptTa: rawTranscript,
    transcriptEn: englishSummary,
    symptoms: [
      brief.chiefComplaint,
      `Duration: ${brief.duration}`,
      ...brief.currentMedications,
    ].filter(Boolean),
    viaProxy,
  };

  const bridgeBrief: BridgeBrief = {
    patient: {
      name: "Walk-in Outpatient",
      age: 67,
      language: LANG_DISPLAY_MAP[detectedLang],
      viaProxy,
    },
    chiefComplaint: {
      summary: brief.chiefComplaint,
      quote: {
        ta: firstQuote?.originalTranscript ?? rawTranscript,
        en: englishSummary,
      },
    },
    duration: {
      summary: brief.duration,
    },
    currentMeds: brief.currentMedications,
    stoppedMeds: brief.stoppedMedications,
  };

  const bridgeQuestions: BridgeQuestion[] =
    brief.suggestedFollowUpQuestions && brief.suggestedFollowUpQuestions.length > 0
      ? brief.suggestedFollowUpQuestions
      : DEFAULT_BRIDGE_QUESTIONS;

  return { intake, bridgeBrief, bridgeQuestions };
}

export async function translateDoctorQuestion(
  question: string,
  targetLanguageCode: SupportedLang = "ta-IN"
): Promise<string> {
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

  return payload.data.laymanNativeScript;
}
