"use client";

import { useState } from "react";
import { Check, Languages, Mic, RotateCcw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type IntakeMode = "patient" | "nurse";
type Phase = "idle" | "recording" | "review" | "saved";

export interface IntakeTranscript {
  transcriptTa: string;
  transcriptEn: string;
  symptoms: string[];
  viaProxy: boolean;
}

const DEMO_CAPTURE: IntakeTranscript = {
  transcriptTa:
    "எனக்கு நெஞ்சு வலி வருகிறது. இரண்டு நாட்களாக இருக்கிறது. நடக்கும் போது மூச்சு வாங்குகிறது.",
  transcriptEn:
    "I have chest pain. It has been there for two days. I get breathless when I walk.",
  symptoms: ["Chest pain", "2 days", "Breathless on walking", "Speaks Tamil"],
  viaProxy: false,
};

export function WaitingRoomIntake() {
  const [mode, setMode] = useState<IntakeMode>("patient");
  const [phase, setPhase] = useState<Phase>("idle");
  const [transcript, setTranscript] = useState<IntakeTranscript | null>(null);

  const isRecording = phase === "recording";

  const toggleMic = () => {
    if (isRecording) {
      setPhase("review");
      setTranscript({ ...DEMO_CAPTURE, viaProxy: mode === "nurse" });
    } else {
      setPhase("recording");
      setTranscript(null);
      setTimeout(() => {
        setTranscript({ ...DEMO_CAPTURE, viaProxy: mode === "nurse" });
        setPhase("review");
      }, 2500);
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

      <div className="flex min-h-[44vh] flex-col items-center justify-center gap-4 py-8">
        <button
          type="button"
          aria-pressed={isRecording}
          onClick={toggleMic}
          className={cn(
            "relative flex aspect-square w-[min(68vw,300px)] flex-col items-center justify-center gap-2 rounded-full",
            "border-8 border-teal-900 bg-teal-700 text-white outline-2 outline-offset-[5px] outline-slate-300",
            "cursor-pointer transition-transform hover:bg-teal-800 active:scale-[0.98]",
            isRecording && "bg-teal-800"
          )}
        >
          <Mic
            className={cn("h-[76px] w-[76px]", isRecording && "animate-pulse")}
          />
          <span className="text-lg font-extrabold">
            {isRecording ? "Listening…" : "Press & speak"}
          </span>
          <span className="ta text-base font-bold" lang="ta">
            {isRecording ? "கேட்கிறேன்…" : "அழுத்தி பேசுங்கள்"}
          </span>
        </button>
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
