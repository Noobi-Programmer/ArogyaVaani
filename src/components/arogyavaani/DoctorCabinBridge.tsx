"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clock,
  HeartPulse,
  Languages,
  MessageSquare,
  Mic,
  Pill,
  Quote,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  type BridgeBrief,
  type BridgeQuestion,
  type DoctorTranslationResult,
  type PatientReplyResult,
} from "@/lib/api-client";
import { createPreferredMediaRecorder } from "@/lib/audioRecorder";
import type { DataSource, SupportedLang } from "@/types/clinical";

export type { BridgeBrief, BridgeQuestion };

export interface ChatMessage {
  readonly id: string;
  readonly role: "doctor" | "patient";
  readonly en: string;
  readonly nativeText?: string;
  readonly source: DataSource;
  readonly timestamp: string;
}

export interface DoctorCabinBridgeProps {
  brief?: BridgeBrief;
  presetQuestions?: BridgeQuestion[];
  languageCode: SupportedLang;
  translate?: (
    question: string,
    targetLanguageCode: SupportedLang
  ) => Promise<DoctorTranslationResult>;
  processReply?: (audioBlob: Blob) => Promise<PatientReplyResult>;
  onProceedToRx?: () => void;
}

const MAX_REPLY_SECONDS = 25;

const LANG_LABEL_MAP: Record<SupportedLang, string> = {
  "ta-IN": "Tamil",
  "hi-IN": "Hindi",
  "kn-IN": "Kannada",
  "en-IN": "English",
};

const REPLY_LISTENING_LABEL: Record<SupportedLang, string> = {
  "ta-IN": "கேட்கிறேன்… நிறுத்த அழுத்தவும்",
  "hi-IN": "सुन रहा हूँ… रोकने के लिए दबाएं",
  "kn-IN": "ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ… ನಿಲ್ಲಿಸಲು ಒತ್ತಿ",
  "en-IN": "Listening… tap to stop",
};

export function DoctorCabinBridge({
  brief,
  presetQuestions,
  languageCode,
  translate,
  processReply,
  onProceedToRx,
}: DoctorCabinBridgeProps) {
  const [flashcard, setFlashcard] = useState<{
    en: string;
    nativeText: string;
    translationUnavailable?: boolean;
  } | null>(null);
  const [chatLog, setChatLog] = useState<ChatMessage[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [typedQuestion, setTypedQuestion] = useState("");
  const [replyState, setReplyState] = useState<
    "idle" | "recording" | "transcribing"
  >("idle");
  const [replySeconds, setReplySeconds] = useState(MAX_REPLY_SECONDS);
  const [replyError, setReplyError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const activeLang: SupportedLang = languageCode;

  const cleanupReplyMedia = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupReplyMedia();
    };
  }, [cleanupReplyMedia]);

  const formatTime = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const playAloud = useCallback(
    async (textNative: string, lang: SupportedLang) => {
      if (!textNative.trim()) {
        return;
      }
      setSpeaking(true);
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: textNative, targetLanguageCode: lang }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            fallbackToBrowserTts?: boolean;
            audioBase64?: string | null;
            mimeType?: string;
          };
          if (!data.fallbackToBrowserTts && data.audioBase64) {
            const audio = new Audio(
              `data:${data.mimeType ?? "audio/mpeg"};base64,${data.audioBase64}`
            );
            audio.onended = () => setSpeaking(false);
            audio.onerror = () => setSpeaking(false);
            await audio.play();
            return;
          }
        }
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utt = new SpeechSynthesisUtterance(textNative);
          utt.lang = lang;
          utt.rate = 0.92;
          utt.onend = () => setSpeaking(false);
          utt.onerror = () => setSpeaking(false);
          window.speechSynthesis.speak(utt);
          return;
        }
      } catch {
        // Keep UI responsive
      }
      setSpeaking(false);
    },
    []
  );

  const askDoctorQuestion = useCallback(
    async (qEn: string, preTranslated?: string) => {
      setReplyError(null);
      const matchesPatientScript =
        Boolean(preTranslated?.trim()) &&
        activeLang === brief?.patient.languageCode;

      if (matchesPatientScript && preTranslated) {
        setFlashcard({ en: qEn, nativeText: preTranslated });
        setChatLog((prev) => [
          ...prev,
          {
            id: `doc-${Date.now()}`,
            role: "doctor",
            en: qEn,
            nativeText: preTranslated,
            source: brief?.source ?? "demo",
            timestamp: formatTime(),
          },
        ]);
        void playAloud(preTranslated, activeLang);
        return;
      }

      setFlashcard({ en: qEn, nativeText: "Translating…" });
      setTranslating(true);
      try {
        if (!translate) {
          throw new Error("Translation service unavailable");
        }
        const res = await translate(qEn, activeLang);
        setFlashcard({
          en: qEn,
          nativeText: res.laymanNativeScript,
          translationUnavailable: res.translationUnavailable,
        });
        setChatLog((prev) => [
          ...prev,
          {
            id: `doc-${Date.now()}`,
            role: "doctor",
            en: qEn,
            nativeText: res.laymanNativeScript,
            source: res.source,
            timestamp: formatTime(),
          },
        ]);
        void playAloud(res.laymanNativeScript, activeLang);
      } catch {
        const unavailableText =
          "Translation unavailable — please ask clinic staff.";
        setFlashcard({
          en: qEn,
          nativeText: unavailableText,
          translationUnavailable: true,
        });
        void playAloud(unavailableText, "en-IN");
      } finally {
        setTranslating(false);
      }
    },
    [activeLang, brief?.patient.languageCode, brief?.source, playAloud, translate]
  );

  const handleSendCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const qEn = typedQuestion.trim();
    if (!qEn || translating) {
      return;
    }
    setTypedQuestion("");
    await askDoctorQuestion(qEn);
  };

  const stopReplyRecording = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const togglePatientReply = async () => {
    if (replyState === "transcribing") {
      return;
    }
    if (replyState === "recording") {
      stopReplyRecording();
      return;
    }

    setReplyError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setReplyError("Microphone is unavailable in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = createPreferredMediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      setReplySeconds(MAX_REPLY_SECONDS);
      setReplyState("recording");

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        cleanupReplyMedia();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });

        if (blob.size === 0) {
          setReplyError("No audio captured. Tap Record Patient Reply again.");
          setReplyState("idle");
          return;
        }

        if (!processReply) {
          setReplyError("Patient reply handler is not configured.");
          setReplyState("idle");
          return;
        }

        setReplyState("transcribing");
        try {
          const result = await processReply(blob);
          setChatLog((prev) => [
            ...prev,
            {
              id: `pat-${Date.now()}`,
              role: "patient",
              en: result.en,
              source: result.source,
              timestamp: formatTime(),
            },
          ]);
          setFlashcard(null);
        } catch (err) {
          setReplyError(
            err instanceof Error
              ? err.message
              : "Could not translate patient reply."
          );
        } finally {
          setReplyState("idle");
        }
      };

      recorder.start();

      let remaining = MAX_REPLY_SECONDS;
      timerRef.current = setInterval(() => {
        remaining -= 1;
        setReplySeconds(Math.max(0, remaining));
        if (remaining <= 0) {
          stopReplyRecording();
        }
      }, 1000);
    } catch {
      cleanupReplyMedia();
      setReplyError("Microphone permission denied.");
      setReplyState("idle");
    }
  };

  if (!brief || !presetQuestions) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pb-24">
        <header className="pt-4">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Doctor&apos;s Cabin Bridge
          </h1>
        </header>
        <Card className="mt-6 border-2 border-slate-200 shadow-none">
          <CardContent className="p-8 text-center">
            <p className="text-lg font-bold text-slate-700">
              Awaiting live or demo patient intake…
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-500">
              Record on <b>1. Intake</b> (or load a Preloaded Demo Sample) and tap{" "}
              <b>Confirm</b> to review the clinical brief and start the bilingual loop.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-28">
      <header className="pt-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
            Doctor&apos;s Cabin Bridge
          </h1>
          <Badge className="border-teal-700 bg-teal-50 text-xs font-bold text-teal-800 dark:border-teal-500 dark:bg-teal-950 dark:text-teal-200">
            <ShieldAlert className="mr-1 h-3.5 w-3.5" />
            {brief.source.toUpperCase()}
          </Badge>
        </div>
        <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-300">
          {brief.patient.name}
          {brief.patient.age ? `, ${brief.patient.age}` : ""} ·{" "}
          {LANG_LABEL_MAP[activeLang]} ({activeLang})
          {brief.patient.viaProxy ? " · Nurse Proxy" : ""}
        </p>
      </header>

      <Card className="mt-4 border-2 border-slate-200 shadow-none dark:border-slate-700">
        <CardContent className="space-y-4 p-5">
          <section>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-teal-700 dark:text-teal-400">
                <HeartPulse className="h-[18px] w-[18px]" /> Chief Complaint
              </h2>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Conf: {Math.round(brief.confidenceScore * 100)}%
              </span>
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-base font-bold text-slate-900 dark:text-slate-50">
              {brief.chiefComplaint.map((bullet, idx) => (
                <li key={idx}>{bullet}</li>
              ))}
            </ul>

            {brief.historyOfPresentIllness.length > 0 && (
              <div className="mt-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Timeline &amp; Context
                </h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {brief.historyOfPresentIllness.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-3 space-y-2">
              {brief.evidenceQuotes.map((q, idx) => (
                <div
                  key={idx}
                  className="flex gap-2.5 rounded-r-xl border-l-[5px] border-teal-700 bg-teal-50 py-2.5 pl-3.5 pr-3 dark:border-teal-500 dark:bg-teal-950/50"
                >
                  <Quote className="mt-0.5 h-5 w-5 flex-none text-teal-700 dark:text-teal-400" />
                  <div>
                    <p className="ta text-sm font-bold leading-6 text-teal-950 dark:text-teal-100">
                      {q.originalTranscript}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold italic text-slate-700 dark:text-slate-300">
                      &ldquo;{q.englishTranslation}&rdquo;
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="flex items-center gap-2 border-t border-slate-100 pt-3 text-sm font-bold text-slate-800 dark:border-slate-800 dark:text-slate-200">
            <Clock className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <span>Duration: {brief.duration}</span>
          </section>

          {(brief.currentMeds.length > 0 || brief.stoppedMeds.length > 0) && (
            <section className="space-y-1.5 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                <Pill className="h-4 w-4 text-teal-700 dark:text-teal-400" /> Medications Reported
              </h3>
              {brief.currentMeds.map((med) => (
                <p key={med} className="font-semibold text-slate-800 dark:text-slate-200">
                  • Current: {med}
                </p>
              ))}
              {brief.stoppedMeds.map((med) => (
                <p key={med.name} className="font-semibold text-red-700 dark:text-red-400">
                  • Stopped {med.name} ({med.reason})
                </p>
              ))}
            </section>
          )}
        </CardContent>
      </Card>

      {chatLog.length > 0 && (
        <Card className="mt-4 border-2 border-slate-200 bg-slate-50 shadow-none dark:border-slate-700 dark:bg-slate-900">
          <CardContent className="space-y-2.5 p-4">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Doctor ↔ Patient Conversation Log
            </h2>
            <div className="flex max-h-64 flex-col gap-2.5 overflow-y-auto">
              {chatLog.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm",
                    msg.role === "doctor"
                      ? "self-end rounded-tr-sm bg-teal-700 text-white"
                      : "self-start rounded-tl-sm border-2 border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
                  )}
                >
                  <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px] font-bold opacity-80">
                    <span>
                      {msg.role === "doctor" ? "Doctor" : "Patient (English)"}
                    </span>
                    <span>
                      {msg.source.toUpperCase()} · {msg.timestamp}
                    </span>
                  </div>
                  <p className="font-bold">{msg.en}</p>
                  {msg.nativeText && (
                    <p className="ta mt-1 text-xs opacity-90">{msg.nativeText}</p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="mt-4 border-2 border-slate-200 shadow-none dark:border-slate-700">
        <CardContent className="p-5">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-50">
            Ask the patient
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            Tap a differential-ruling question or type in English
          </p>
          <div className="mt-3.5 flex flex-col gap-2.5">
            {presetQuestions.map((q) => (
              <button
                key={q.en}
                type="button"
                disabled={translating}
                onClick={() => void askDoctorQuestion(q.en, q.ta)}
                className="flex min-h-[56px] items-center gap-2.5 rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-left text-[0.95rem] font-bold text-slate-900 hover:border-teal-700 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50 dark:hover:border-teal-500 dark:hover:bg-slate-700"
              >
                <MessageSquare className="h-5 w-5 flex-none text-teal-700 dark:text-teal-400" />
                <span>{q.en}</span>
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => void handleSendCustom(e)}
            className="mt-4 flex gap-2"
          >
            <input
              type="text"
              value={typedQuestion}
              onChange={(e) => setTypedQuestion(e.target.value)}
              placeholder="Type custom question in English…"
              className="min-h-[48px] flex-1 rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-teal-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
            />
            <Button
              type="submit"
              disabled={translating || !typedQuestion.trim()}
              className="min-h-[48px] min-w-[48px] rounded-xl px-4"
              aria-label="Translate and show question"
            >
              <Send className="h-5 w-5" />
            </Button>
          </form>
        </CardContent>
      </Card>

      {flashcard && (
        <div className="mt-[18px] overflow-hidden rounded-3xl border-4 border-teal-700 bg-white dark:border-teal-500 dark:bg-slate-900">
          <div className="flex items-center justify-between bg-teal-700 px-4 py-2.5 text-sm font-bold text-white">
            <span className="flex items-center gap-2">
              <Languages className="h-5 w-5" />
              {translating ? "Translating…" : `Show to Patient (${activeLang})`}
            </span>
          </div>
          <div className="px-5 pb-4 pt-5">
            <p className="text-sm font-extrabold text-slate-600 dark:text-slate-300">
              {flashcard.en}
            </p>
            <p
              className={cn(
                "ta mt-2 text-[clamp(1.4rem,5.5vw,2rem)] font-bold leading-[1.55]",
                flashcard.translationUnavailable
                  ? "text-amber-900 dark:text-amber-300"
                  : "text-slate-900 dark:text-slate-50"
              )}
            >
              {flashcard.nativeText}
            </p>
          </div>
          <div className="flex flex-col gap-3 px-5 pb-5">
            <Button
              type="button"
              disabled={speaking || translating}
              onClick={() => {
                const isAsciiOnly = /^[\x00-\x7F]*$/.test(flashcard.nativeText);
                void playAloud(
                  flashcard.nativeText,
                  isAsciiOnly ? "en-IN" : activeLang
                );
              }}
              className="min-h-[60px] justify-start gap-3 rounded-2xl bg-teal-700 px-5 text-base font-bold text-white hover:bg-teal-800"
            >
              <Volume2 className="h-7 w-7" />
              <span>{speaking ? "Playing…" : "Play Question Aloud"}</span>
            </Button>

            <Button
              type="button"
              disabled={replyState === "transcribing"}
              onClick={() => void togglePatientReply()}
              className={cn(
                "min-h-[72px] justify-start gap-3 rounded-2xl px-5 text-base font-bold text-white",
                replyState === "recording"
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-slate-900 hover:bg-slate-800"
              )}
            >
              {replyState === "recording" ? (
                <Square className="h-7 w-7 fill-white" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
              <span className="flex flex-col items-start leading-tight">
                <b>
                  {replyState === "transcribing"
                    ? "Translating Reply to English…"
                    : replyState === "recording"
                      ? `Stop & Translate Reply (${replySeconds}s)`
                      : "Record Patient Reply"}
                </b>
                <small className="ta text-xs opacity-90" lang={activeLang.split("-")[0]}>
                  {replyState === "recording"
                    ? REPLY_LISTENING_LABEL[activeLang]
                    : "Patient speaks in native language → English log"}
                </small>
              </span>
            </Button>

            {replyError && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950">
                {replyError}
              </p>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={() => setFlashcard(null)}
              className="min-h-[56px] justify-start gap-3 rounded-2xl border-2 border-teal-700 px-5 text-base font-bold text-slate-900"
            >
              <X className="h-6 w-6 text-teal-700" />
              <span>Close Card</span>
            </Button>
          </div>
        </div>
      )}

      {onProceedToRx && (
        <Button
          type="button"
          onClick={onProceedToRx}
          className="mt-5 min-h-[60px] w-full rounded-2xl bg-slate-900 text-base font-bold text-white hover:bg-slate-800"
        >
          Proceed to Visual Rx Markers →
        </Button>
      )}
    </div>
  );
}
