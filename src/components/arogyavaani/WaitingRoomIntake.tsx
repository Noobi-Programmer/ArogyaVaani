"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Languages, Mic, RotateCcw, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type IntakeMode = "patient" | "nurse";
type Phase = "idle" | "recording" | "transcribing" | "review" | "saved";

export interface IntakeTranscript {
  transcriptTa: string;
  transcriptEn: string;
  symptoms: string[];
  viaProxy: boolean;
}

export interface WaitingRoomIntakeProps {
  captureSpeech?: (blob: Blob, viaProxy?: boolean) => Promise<IntakeTranscript>;
}

const MAX_RECORDING_SECONDS = 25;

const DEMO_CAPTURE: IntakeTranscript = {
  transcriptTa:
    "எனக்கு நெஞ்சு வலி வருகிறது. இரண்டு நாட்களாக இருக்கிறது. நடக்கும் போது மூச்சு வாங்குகிறது.",
  transcriptEn:
    "I have chest pain. It has been there for two days. I get breathless when I walk.",
  symptoms: ["Chest pain", "2 days", "Breathless on walking", "Speaks Tamil"],
  viaProxy: false,
};

export function WaitingRoomIntake({ captureSpeech }: WaitingRoomIntakeProps) {
  const [mode, setMode] = useState<IntakeMode>("patient");
  const [phase, setPhase] = useState<Phase>("idle");
  const [secondsLeft, setSecondsLeft] = useState<number>(MAX_RECORDING_SECONDS);
  const [transcript, setTranscript] = useState<IntakeTranscript | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const toggleMic = async () => {
    if (phase === "transcribing") {
      return;
    }

    if (isRecording) {
      stopRecording();
      return;
    }

    setErrorMsg(null);
    setTranscript(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setTranscript({ ...DEMO_CAPTURE, viaProxy: mode === "nurse" });
      setPhase("review");
      setErrorMsg("Microphone unavailable; loaded sample intake instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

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
          setErrorMsg("No audio captured. Tap to retry or load demo sample.");
          setPhase("idle");
          return;
        }

        if (!captureSpeech) {
          setTranscript({ ...DEMO_CAPTURE, viaProxy });
          setPhase("review");
          return;
        }

        setPhase("transcribing");
        try {
          const result = await captureSpeech(blob, viaProxy);
          setTranscript(result);
          setPhase("review");
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Could not process voice. Loaded sample fallback.";
          setErrorMsg(msg);
          setTranscript({ ...DEMO_CAPTURE, viaProxy });
          setPhase("review");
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
      setErrorMsg("Microphone permission blocked. Use Sample Patient below.");
      setPhase("idle");
    }
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-24">
      <header className="pt-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Waiting Room Intake
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-700">
          Token 14 · Salem Clinic
        </p>
      </header>

      <div
        role="radiogroup"
        aria-label="Intake mode"
        className="mt-5 grid grid-cols-2 overflow-hidden rounded-2xl border-2 border-slate-200 bg-white"
      >
        {(
          [
            { id: "patient", label: "Patient", ta: "நோயாளி" },
            { id: "nurse", label: "Nurse", ta: "செவிலியர்" },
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
              option.id === "nurse" && "border-l-2 border-slate-200",
              mode === option.id
                ? "bg-teal-700 text-white"
                : "bg-white text-slate-700 hover:bg-teal-50"
            )}
          >
            {option.label}
            <span
              className={cn(
                "ta text-xs font-bold",
                mode === option.id ? "text-teal-100" : "text-slate-600"
              )}
            >
              {option.ta}
            </span>
          </button>
        ))}
      </div>

      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 py-6">
        <button
          type="button"
          aria-pressed={isRecording}
          disabled={phase === "transcribing"}
          onClick={() => void toggleMic()}
          className={cn(
            "relative flex aspect-square w-[min(68vw,280px)] flex-col items-center justify-center gap-2 rounded-full",
            "border-8 border-teal-900 bg-teal-700 text-white outline-2 outline-offset-[5px] outline-slate-300",
            "cursor-pointer transition-transform hover:bg-teal-800 active:scale-[0.98] disabled:opacity-70",
            isRecording && "bg-teal-800"
          )}
        >
          <Mic
            className={cn("h-[72px] w-[72px]", isRecording && "animate-pulse")}
          />
          <span className="text-lg font-extrabold">
            {phase === "transcribing"
              ? "Processing…"
              : isRecording
                ? `Tap to stop (${secondsLeft}s)`
                : "Press & speak"}
          </span>
          <span className="ta text-base font-bold" lang="ta">
            {phase === "transcribing"
              ? "பரிசீலிக்கிறேன்…"
              : isRecording
                ? "கேட்கிறேன்…"
                : "அழுத்தி பேசுங்கள்"}
          </span>
        </button>

        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setErrorMsg(null);
            setTranscript({ ...DEMO_CAPTURE, viaProxy: mode === "nurse" });
            setPhase("review");
          }}
          className="min-h-[48px] gap-2 rounded-full px-5 text-sm font-bold"
        >
          <Sparkles className="h-4 w-4 text-teal-700" />
          Load Tamil Demo Sample
        </Button>

        {errorMsg && (
          <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-center text-sm font-semibold text-amber-950">
            {errorMsg}
          </p>
        )}
      </div>

      {transcript && phase === "review" && (
        <Card className="border-2 border-slate-200 shadow-none">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-teal-700">
              <Languages className="h-5 w-5" /> What we heard
            </div>
            <p
              className="ta mt-3 text-2xl font-semibold leading-relaxed text-slate-900"
              lang="ta"
            >
              {transcript.transcriptTa}
            </p>
            <p className="mt-1.5 text-base font-semibold text-slate-700">
              {transcript.transcriptEn}
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <Button
                type="button"
                onClick={() => setPhase("saved")}
                className="min-h-[72px] justify-start gap-3 rounded-2xl bg-teal-700 px-5 text-base font-bold text-white hover:bg-teal-800"
              >
                <Check className="h-8 w-8" />
                <span className="flex flex-col items-start leading-tight">
                  <b>Confirm</b>
                  <small className="ta text-teal-100" lang="ta">
                    உறுதிப்படுத்து
                  </small>
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {phase === "saved" && (
        <Card className="border-2 border-teal-200 bg-teal-50 shadow-none">
          <CardContent className="flex items-start gap-3.5 p-5">
            <Check className="mt-0.5 h-10 w-10 text-teal-700" />
            <div className="flex-1">
              <b className="block text-lg text-slate-900">Saved — in queue</b>
              <p className="mt-1 text-sm font-semibold text-slate-700">
                Tamil transcript attached for the doctor.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPhase("idle");
                  setTranscript(null);
                  setErrorMsg(null);
                }}
                className="mt-3.5 min-h-[64px] w-full justify-start gap-3 rounded-xl border-2 border-teal-700"
              >
                <RotateCcw className="h-6 w-6 text-teal-700" /> Next Patient
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
