"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Languages, Mic, Pencil, RotateCcw, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  buildDemoIntakePayload,
  type IntakeSessionPayload,
  type IntakeTranscript,
} from "@/lib/api-client";
import { createPreferredMediaRecorder } from "@/lib/audioRecorder";
import type { PatientSession, SupportedLang } from "@/types/clinical";

export type { IntakeTranscript };

type IntakeMode = "patient" | "nurse";
type Phase = "idle" | "recording" | "transcribing" | "review" | "saved";

interface IntakeLocaleStrings {
  readonly shortLabel: string;
  readonly patientSub: string;
  readonly nurseSub: string;
  readonly micIdle: string;
  readonly micRecording: string;
  readonly micTranscribing: string;
  readonly confirmSub: string;
}

const LANGUAGE_CHOICES: readonly SupportedLang[] = [
  "ta-IN",
  "hi-IN",
  "kn-IN",
  "en-IN",
];

const INTAKE_LOCALE: Record<SupportedLang, IntakeLocaleStrings> = {
  "ta-IN": {
    shortLabel: "தமிழ்",
    patientSub: "நோயாளி",
    nurseSub: "செவிலியர்",
    micIdle: "அழுத்தி பேசுங்கள்",
    micRecording: "கேட்கிறேன்…",
    micTranscribing: "பரிசீலிக்கிறேன்…",
    confirmSub: "உறுதிப்படுத்து",
  },
  "hi-IN": {
    shortLabel: "हिन्दी",
    patientSub: "मरीज़",
    nurseSub: "नर्स सहायता",
    micIdle: "दबाकर बोलें",
    micRecording: "सुन रहा हूँ…",
    micTranscribing: "जाँच हो रही है…",
    confirmSub: "पुष्टि करें और आगे बढ़ें",
  },
  "kn-IN": {
    shortLabel: "ಕನ್ನಡ",
    patientSub: "ರೋಗಿ",
    nurseSub: "ನರ್ಸ್ ಸಹಾಯ",
    micIdle: "ಒತ್ತಿ ಮಾತನಾಡಿ",
    micRecording: "ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ…",
    micTranscribing: "ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…",
    confirmSub: "ಖಚಿತಪಡಿಸಿ",
  },
  "en-IN": {
    shortLabel: "English",
    patientSub: "Self-speak",
    nurseSub: "Staff assist",
    micIdle: "Tap & speak",
    micRecording: "Listening…",
    micTranscribing: "Processing…",
    confirmSub: "Proceed to Doctor Bridge",
  },
};

export interface WaitingRoomIntakeProps {
  session: PatientSession;
  onLanguageChange?: (lang: SupportedLang) => void;
  captureSpeech?: (
    blob: Blob,
    viaProxy?: boolean,
    patientMeta?: {
      id: string;
      name: string;
      age?: number;
      preferredLanguage?: SupportedLang;
    }
  ) => Promise<IntakeSessionPayload>;
  onConfirm?: (payload: IntakeSessionPayload) => void;
}

const MAX_RECORDING_SECONDS = 25;

export function WaitingRoomIntake({
  session,
  onLanguageChange,
  captureSpeech,
  onConfirm,
}: WaitingRoomIntakeProps) {
  const locale = INTAKE_LOCALE[session.languageCode];
  const [mode, setMode] = useState<IntakeMode>("patient");
  const [phase, setPhase] = useState<Phase>("idle");
  const [secondsLeft, setSecondsLeft] = useState<number>(MAX_RECORDING_SECONDS);
  const [payload, setPayload] = useState<IntakeSessionPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [editedSummary, setEditedSummary] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const modeRef = useRef<IntakeMode>(mode);
  modeRef.current = mode;

  const isRecording = phase === "recording";

  const cleanupMedia = useCallback(() => {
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
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const stopRecording = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const populateReview = useCallback((nextPayload: IntakeSessionPayload) => {
    setPayload(nextPayload);
    setEditedSummary(nextPayload.bridgeBrief.chiefComplaint.join("\n"));
    setIsEditingSummary(false);
    setPhase("review");
  }, []);

  const handleConfirm = useCallback(() => {
    if (!payload) {
      return;
    }
    const editedBullets = editedSummary
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const finalPayload: IntakeSessionPayload =
      editedBullets.length > 0
        ? {
            ...payload,
            bridgeBrief: {
              ...payload.bridgeBrief,
              chiefComplaint: editedBullets,
            },
          }
        : payload;

    onConfirm?.(finalPayload);
    setPhase("saved");
  }, [editedSummary, onConfirm, payload]);

  const toggleMic = async () => {
    if (phase === "transcribing") {
      return;
    }

    if (isRecording) {
      stopRecording();
      return;
    }

    setErrorMsg(null);
    setPayload(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setErrorMsg(
        "Microphone is unavailable in this browser. Use a Preloaded Demo Sample below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = createPreferredMediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      setSecondsLeft(MAX_RECORDING_SECONDS);
      setPhase("recording");

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        cleanupMedia();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });

        const viaProxy = modeRef.current === "nurse";
        if (blob.size === 0) {
          setErrorMsg("No audio captured. Tap to retry or load a preloaded sample.");
          setPhase("idle");
          return;
        }

        if (!captureSpeech) {
          setErrorMsg("Live speech handler unavailable. Use Preloaded Demo Sample.");
          setPhase("idle");
          return;
        }

        setPhase("transcribing");
        try {
          const result = await captureSpeech(blob, viaProxy, {
            id: session.id,
            name: session.name,
            age: session.age,
            preferredLanguage: session.languageCode,
          });
          populateReview(result);
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Could not process voice. Check API keys or use a Preloaded Demo Sample.";
          setErrorMsg(msg);
          setPhase("idle");
        }
      };

      recorder.start();

      let remaining = MAX_RECORDING_SECONDS;
      timerRef.current = setInterval(() => {
        remaining -= 1;
        setSecondsLeft(Math.max(0, remaining));
        if (remaining <= 0) {
          stopRecording();
        }
      }, 1000);
    } catch {
      cleanupMedia();
      setErrorMsg(
        "Microphone permission blocked or missing. Use a Preloaded Demo Sample below."
      );
      setPhase("idle");
    }
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-24">
      <header className="pt-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
          Waiting Room Intake
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-300">
          {session.name}
          {session.age ? `, ${session.age}` : ""} · {session.languageCode}
        </p>
      </header>

      {onLanguageChange && (
        <div
          role="group"
          aria-label="Choose patient language"
          className="mt-3 grid grid-cols-4 gap-1.5"
        >
          {LANGUAGE_CHOICES.map((code) => {
            const active = session.languageCode === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                onClick={() => onLanguageChange(code)}
                className={cn(
                  "flex min-h-[48px] flex-col items-center justify-center rounded-xl border-2 px-1.5 py-1.5 text-center transition-colors",
                  active
                    ? "border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                )}
              >
                <span className="text-xs font-extrabold leading-tight">
                  {INTAKE_LOCALE[code].shortLabel}
                </span>
                <span className="mt-0.5 text-[10px] font-bold uppercase opacity-75">
                  {code.split("-")[0]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div
        role="radiogroup"
        aria-label="Intake mode"
        className="mt-4 grid grid-cols-2 overflow-hidden rounded-2xl border-2 border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
      >
        {(
          [
            { id: "patient", label: "Patient", sub: locale.patientSub },
            { id: "nurse", label: "Nurse Proxy", sub: locale.nurseSub },
          ] as const
        ).map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={mode === option.id}
            onClick={() => setMode(option.id)}
            className={cn(
              "flex min-h-[64px] flex-col items-center justify-center gap-0.5 px-4 py-3 font-bold",
              option.id === "nurse" && "border-l-2 border-slate-200 dark:border-slate-700",
              mode === option.id
                ? "bg-teal-700 text-white"
                : "bg-white text-slate-700 hover:bg-teal-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            )}
          >
            {option.label}
            <span
              className={cn(
                "ta text-xs font-bold",
                mode === option.id ? "text-teal-100" : "text-slate-600 dark:text-slate-400"
              )}
            >
              {option.sub}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center justify-center gap-3 py-6">
        <button
          type="button"
          aria-pressed={isRecording}
          disabled={phase === "transcribing"}
          onClick={() => void toggleMic()}
          className={cn(
            "relative flex aspect-square w-[min(64vw,260px)] flex-col items-center justify-center gap-2 rounded-full",
            "border-8 border-teal-900 bg-teal-700 text-white outline-2 outline-offset-[5px] outline-slate-300",
            "cursor-pointer transition-transform hover:bg-teal-800 active:scale-[0.98] disabled:opacity-70",
            isRecording && "bg-red-700 border-red-950"
          )}
        >
          <Mic
            className={cn("h-[68px] w-[68px]", isRecording && "animate-pulse")}
          />
          <span className="text-lg font-extrabold">
            {phase === "transcribing"
              ? "Transcribing…"
              : isRecording
                ? `Tap to stop (${secondsLeft}s)`
                : "Press & speak"}
          </span>
          <span className="ta text-base font-bold" lang={session.languageCode.split("-")[0]}>
            {phase === "transcribing"
              ? locale.micTranscribing
              : isRecording
                ? locale.micRecording
                : locale.micIdle}
          </span>
        </button>

        <div className="flex w-full flex-col gap-2 pt-2">
          <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-500">
            Preloaded Demo Samples (Not From Mic)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setErrorMsg(null);
                const demo = buildDemoIntakePayload(0, mode === "nurse");
                onLanguageChange?.(demo.languageCode);
                populateReview(demo);
              }}
              className="min-h-[48px] gap-1.5 rounded-xl px-3 text-xs font-bold"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-teal-700" />
              Demo: Tamil (ta-IN)
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setErrorMsg(null);
                const demo = buildDemoIntakePayload(1, mode === "nurse");
                onLanguageChange?.(demo.languageCode);
                populateReview(demo);
              }}
              className="min-h-[48px] gap-1.5 rounded-xl px-3 text-xs font-bold"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-teal-700" />
              Demo: Hinglish (hi-IN)
            </Button>
          </div>
        </div>

        {errorMsg && (
          <p className="w-full rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-center text-sm font-semibold text-amber-950">
            {errorMsg}
          </p>
        )}
      </div>

      {payload && phase === "review" && (
        <Card className="border-2 border-slate-200 shadow-none">
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-teal-700">
                <Languages className="h-5 w-5" /> Original Transcript
              </div>
              <Badge
                className={cn(
                  "text-xs font-bold uppercase",
                  payload.source === "live"
                    ? "border-emerald-700 bg-emerald-100 text-emerald-950"
                    : payload.source === "demo"
                      ? "border-amber-700 bg-amber-100 text-amber-950"
                      : "border-orange-700 bg-orange-100 text-orange-950"
                )}
              >
                {payload.source} · {Math.round(payload.bridgeBrief.confidenceScore * 100)}%
              </Badge>
            </div>

            <p className="ta text-xl font-semibold leading-relaxed text-slate-900 dark:text-slate-50">
              {payload.intake.transcriptNative}
            </p>
            <p className="rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
              <span className="block text-xs font-extrabold uppercase text-slate-500 dark:text-slate-400">
                English Rendering
              </span>
              {payload.intake.transcriptEn}
            </p>

            {payload.source === "fallback" && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950">
                Fallback mode active — please verify or edit summary bullets before sending to doctor.
              </p>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Clinician Summary Bullets
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingSummary((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-bold text-teal-800 hover:bg-teal-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {isEditingSummary ? "Done Editing" : "Correct / Edit"}
                </button>
              </div>
              {isEditingSummary ? (
                <textarea
                  value={editedSummary}
                  onChange={(e) => setEditedSummary(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border-2 border-teal-700 p-2.5 text-sm font-semibold text-slate-900"
                />
              ) : (
                <ul className="list-disc space-y-1 pl-5 text-sm font-semibold text-slate-800">
                  {editedSummary
                    .split(/\r?\n/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                </ul>
              )}
            </div>

            <Button
              type="button"
              onClick={handleConfirm}
              className="min-h-[64px] w-full justify-start gap-3 rounded-2xl bg-teal-700 px-5 text-base font-bold text-white hover:bg-teal-800"
            >
              <Check className="h-7 w-7" />
              <span className="flex flex-col items-start leading-tight">
                <b>Confirm &amp; Open Doctor Bridge</b>
                <small className="ta text-teal-100" lang={session.languageCode.split("-")[0]}>
                  {locale.confirmSub}
                </small>
              </span>
            </Button>
          </CardContent>
        </Card>
      )}

      {phase === "saved" && (
        <Card className="border-2 border-teal-200 bg-teal-50 shadow-none">
          <CardContent className="flex items-start gap-3.5 p-5">
            <Check className="mt-0.5 h-10 w-10 text-teal-700" />
            <div className="flex-1">
              <b className="block text-lg text-slate-900">Confirmed in session</b>
              <p className="mt-1 text-sm font-semibold text-slate-700">
                Clinical brief and follow-up questions attached to Doctor&apos;s Bridge.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPhase("idle");
                  setPayload(null);
                  setErrorMsg(null);
                }}
                className="mt-3.5 min-h-[56px] w-full justify-start gap-3 rounded-xl border-2 border-teal-700"
              >
                <RotateCcw className="h-6 w-6 text-teal-700" /> New Intake
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
