import type { IntakeTranscript } from "@/components/arogyavaani/WaitingRoomIntake";
import type { ClinicalBrief, DoctorToPatientResponse, SupportedLang } from "@/types/clinical";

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

export async function processIntakeAudio(
  audioBlob: Blob,
  viaProxy = false
): Promise<IntakeTranscript> {
  const formData = new FormData();
  formData.append("file", audioBlob, "intake.webm");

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
          "Could not hear clearly. Please try again or tap Demo Sample."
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
