import type { IntakeTranscript } from "@/components/arogyavaani/WaitingRoomIntake";
import type {
  ClinicalBrief,
  DoctorToPatientResponse,
  SupportedLang,
} from "@/types/clinical";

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
    writeUint32(16); // PCM chunk size
    writeUint16(1); // PCM format
    writeUint16(numChannels);
    writeUint32(audioBuffer.sampleRate);
    writeUint32(audioBuffer.sampleRate * numChannels * bytesPerSample);
    writeUint16(numChannels * bytesPerSample);
    writeUint16(16); // bits per sample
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

export async function processIntakeAudio(
  audioBlob: Blob,
  viaProxy = false
): Promise<IntakeTranscript> {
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

  const clinicalRes = await fetch("/api/clinical/intake-summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawTranscript,
      languageCode: sttData.languageCode ?? "ta-IN",
      role: viaProxy ? "nurse_proxy" : "patient",
    }),
  });

  const clinicalData = (await clinicalRes.json()) as IntakeSummaryApiPayload;

  if (!clinicalRes.ok || !clinicalData.data) {
    throw new Error(
      clinicalData.error?.message ?? "Clinical extraction failed"
    );
  }

  const brief = clinicalData.data;
  const firstQuoteEn = brief.evidenceQuotes[0]?.englishTranslation;

  return {
    transcriptTa: rawTranscript,
    transcriptEn: firstQuoteEn ?? brief.chiefComplaint,
    symptoms: [
      brief.chiefComplaint,
      `Duration: ${brief.duration}`,
      ...brief.currentMedications,
    ].filter(Boolean),
    viaProxy,
  };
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
