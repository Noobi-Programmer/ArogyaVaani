"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Leaf,
  Mic,
  Moon,
  Phone,
  ShieldAlert,
  Square,
  Stethoscope,
  Sun,
  TriangleAlert,
  Volume2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  CheckInClientResult,
  MedicineQaClientResult,
} from "@/lib/api-client";
import {
  STRIP_MARKER_META,
  type PatientSession,
  type PrescriptionItem,
  type StripMarker,
  type SupportedLang,
} from "@/types/clinical";

const GREETINGS: Record<SupportedLang, { native: string; prefix: string }> = {
  "ta-IN": { native: "வணக்கம்", prefix: "Vanakkam" },
  "kn-IN": { native: "ನಮಸ್ಕಾರ", prefix: "Namaskara" },
  "hi-IN": { native: "नमस्ते", prefix: "Namaste" },
  "en-IN": { native: "Hello", prefix: "Hello" },
};

const MAX_RECORDING_SECONDS = 25;

function MarkerIcon({
  marker,
  className,
}: {
  marker: StripMarker;
  className?: string;
}) {
  const iconName = STRIP_MARKER_META[marker].iconName;
  if (iconName === "Sun") return <Sun className={className} />;
  if (iconName === "Leaf") return <Leaf className={className} />;
  return <Moon className={className} />;
}

export interface HomeRecoveryCompanionProps {
  session: PatientSession;
  onAskMedicine?: (
    audioBlob: Blob,
    languageCode: SupportedLang,
    activePrescriptions: readonly PrescriptionItem[]
  ) => Promise<MedicineQaClientResult>;
  onSubmitCheckin?: (
    audioBlob: Blob,
    languageCode: SupportedLang,
    activePrescriptions: readonly PrescriptionItem[]
  ) => Promise<CheckInClientResult>;
}

export function HomeRecoveryCompanion({
  session,
  onAskMedicine,
  onSubmitCheckin,
}: HomeRecoveryCompanionProps) {
  const [activeAction, setActiveAction] = useState<"qa" | "checkin" | null>(
    null
  );
  const [phase, setPhase] = useState<"idle" | "recording" | "processing">(
    "idle"
  );
  const [secondsLeft, setSecondsLeft] = useState(MAX_RECORDING_SECONDS);
  const [qaResult, setQaResult] = useState<MedicineQaClientResult | null>(null);
  const [checkinResult, setCheckinResult] =
    useState<CheckInClientResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  const speakText = useCallback(
    async (id: string, text: string, lang: SupportedLang) => {
      if (!text.trim()) return;
      setSpeakingId(id);
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, targetLanguageCode: lang }),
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
            audio.onended = () => setSpeakingId(null);
            audio.onerror = () => setSpeakingId(null);
            await audio.play();
            return;
          }
        }
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utt = new SpeechSynthesisUtterance(text);
          utt.lang = lang;
          utt.rate = 0.92;
          utt.onend = () => setSpeakingId(null);
          utt.onerror = () => setSpeakingId(null);
          window.speechSynthesis.speak(utt);
          return;
        }
      } catch {
        // Keep UI responsive
      }
      setSpeakingId(null);
    },
    []
  );

  const stopRecording = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const triggerVoiceAction = async (target: "qa" | "checkin") => {
    if (phase === "processing") {
      return;
    }

    if (phase === "recording") {
      stopRecording();
      return;
    }

    setErrorMsg(null);
    setActiveAction(target);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setErrorMsg("Microphone is unavailable in this browser.");
      setActiveAction(null);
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

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        cleanupMedia();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });

        if (blob.size === 0) {
          setErrorMsg("No audio captured. Please tap and speak clearly.");
          setPhase("idle");
          setActiveAction(null);
          return;
        }

        setPhase("processing");
        try {
          if (target === "qa") {
            if (!onAskMedicine) {
              throw new Error("Medicine Q&A handler not connected.");
            }
            const res = await onAskMedicine(
              blob,
              session.languageCode,
              session.activePrescriptions
            );
            setQaResult(res);
            void speakText("qa-answer", res.answerNativeScript, session.languageCode);
          } else {
            if (!onSubmitCheckin) {
              throw new Error("Check-in handler not connected.");
            }
            const res = await onSubmitCheckin(
              blob,
              session.languageCode,
              session.activePrescriptions
            );
            setCheckinResult(res);
            void speakText(
              "checkin-guidance",
              res.patientSpokenGuidance,
              session.languageCode
            );
          }
        } catch (err) {
          setErrorMsg(
            err instanceof Error ? err.message : "Voice processing failed."
          );
        } finally {
          setPhase("idle");
          setActiveAction(null);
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
      setErrorMsg("Microphone permission denied.");
      setPhase("idle");
      setActiveAction(null);
    }
  };

  const greeting = GREETINGS[session.languageCode];
  const todayFormatted = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-28">
      <header className="pt-4">
        <p className="ta text-xl font-bold text-teal-700">{greeting.native}</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {greeting.prefix}, {session.name}
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-700">
          {todayFormatted} · {session.languageCode}
        </p>
      </header>

      {/* Emergency Pathway (India 112 ONLY on emergency status) */}
      {checkinResult?.isEmergency && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border-4 border-red-900 bg-red-600 p-4 text-white"
        >
          <div className="flex items-start gap-3">
            <TriangleAlert className="h-8 w-8 shrink-0" />
            <div>
              <p className="text-lg font-extrabold leading-tight">
                Emergency Symptoms Reported — Seek Urgent Care
              </p>
              <p className="ta mt-1.5 text-base font-bold">
                {checkinResult.patientSpokenGuidance}
              </p>
            </div>
          </div>
          <a
            href="tel:112"
            className="mt-3 flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl border-2 border-red-950 bg-white px-4 text-base font-extrabold text-red-700 hover:bg-red-50"
          >
            <Phone className="h-6 w-6" /> Call India Emergency (112)
          </a>
        </div>
      )}

      {/* Clinician Review Alert (Non-emergency adverse effect; never auto-stops medication) */}
      {checkinResult &&
        !checkinResult.isEmergency &&
        checkinResult.requiresClinicianReview && (
          <Card className="mt-4 border-2 border-amber-600 bg-amber-50 shadow-none">
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-900">
                <ShieldAlert className="h-5 w-5" /> Clinician Review Needed
              </div>
              <p className="ta text-base font-bold text-slate-900">
                {checkinResult.patientSpokenGuidance}
              </p>
              {checkinResult.doctorAlertBanner && (
                <p className="rounded-lg border border-amber-300 bg-white p-2.5 text-xs font-bold text-slate-800">
                  In-app Clinician Alert (not externally dispatched):{" "}
                  {checkinResult.doctorAlertBanner}
                </p>
              )}
            </CardContent>
          </Card>
        )}

      {/* Active Patient Prescriptions */}
      <section className="mt-4 space-y-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          Your Active Medicines ({session.activePrescriptions.length})
        </h2>

        {session.activePrescriptions.length === 0 ? (
          <Card className="border-2 border-dashed border-slate-300 shadow-none">
            <CardContent className="p-4 text-sm font-semibold text-slate-600">
              No prescription recorded in this demo session yet. Add medicines in{" "}
              <b>3. Rx</b> or load a Preloaded Demo Sample on <b>1. Intake</b>.
            </CardContent>
          </Card>
        ) : (
          session.activePrescriptions.map((rx) => {
            const meta = STRIP_MARKER_META[rx.marker];
            const timingText =
              rx.foodTiming === "after_food" ? "After Food" : "Before Food";
            const spokenLine = `${meta.label}: ${rx.drugName}, ${rx.dosagePattern}, ${timingText}. ${rx.purposeSimple}`;
            return (
              <Card
                key={rx.id}
                className="border-2 border-slate-200 shadow-none"
              >
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge className={cn("gap-1.5 px-2.5 py-1 text-xs font-extrabold", meta.badgeClasses)}>
                      <MarkerIcon marker={rx.marker} className="h-4 w-4" />
                      {meta.label}
                    </Badge>
                    <span className="text-xs font-bold text-slate-600">
                      {rx.dosagePattern} · {timingText}
                    </span>
                  </div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {rx.drugName}
                  </div>
                  <p className="text-sm font-semibold text-slate-700">
                    {rx.purposeSimple}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={speakingId === rx.id}
                    onClick={() =>
                      void speakText(rx.id, spokenLine, session.languageCode)
                    }
                    className="min-h-[48px] w-full justify-start gap-2 rounded-xl text-sm font-bold"
                  >
                    <Volume2 className="h-5 w-5 text-teal-700" />
                    {speakingId === rx.id
                      ? "Playing instructions…"
                      : "Hear Instructions"}
                  </Button>
                </CardContent>
              </Card>
            );
          })
        )}
      </section>

      {/* Voice Actions */}
      <div className="mt-5 flex flex-col gap-3">
        <Button
          type="button"
          disabled={phase === "processing" || (phase === "recording" && activeAction !== "qa")}
          onClick={() => void triggerVoiceAction("qa")}
          className={cn(
            "min-h-[72px] w-full justify-start gap-3 rounded-2xl px-5 text-base font-bold text-white",
            phase === "recording" && activeAction === "qa"
              ? "bg-red-600 hover:bg-red-700"
              : "bg-teal-700 hover:bg-teal-800"
          )}
        >
          {phase === "recording" && activeAction === "qa" ? (
            <Square className="h-7 w-7 fill-white" />
          ) : (
            <Mic className="h-7 w-7" />
          )}
          <span className="flex flex-col items-start leading-tight">
            <b>
              {phase === "processing" && activeAction === "qa"
                ? "Checking prescription…"
                : phase === "recording" && activeAction === "qa"
                  ? `Tap to stop (${secondsLeft}s)`
                  : "Ask about my medicine"}
            </b>
            <small className="ta text-xs opacity-90">
              Speak medicine name or marker color
            </small>
          </span>
        </Button>

        <Button
          type="button"
          variant="outline"
          disabled={
            phase === "processing" ||
            (phase === "recording" && activeAction !== "checkin")
          }
          onClick={() => void triggerVoiceAction("checkin")}
          className={cn(
            "min-h-[72px] w-full justify-start gap-3 rounded-2xl border-2 px-5 text-base font-bold",
            phase === "recording" && activeAction === "checkin"
              ? "border-red-700 bg-red-50 text-red-900"
              : "border-teal-700 bg-white text-slate-900 hover:bg-teal-50"
          )}
        >
          {phase === "recording" && activeAction === "checkin" ? (
            <Square className="h-7 w-7 fill-red-700 text-red-700" />
          ) : (
            <Stethoscope className="h-7 w-7 text-teal-700" />
          )}
          <span className="flex flex-col items-start leading-tight">
            <b>
              {phase === "processing" && activeAction === "checkin"
                ? "Evaluating check-in…"
                : phase === "recording" && activeAction === "checkin"
                  ? `Tap to stop (${secondsLeft}s)`
                  : "Daily Health Check-in"}
            </b>
            <small className="text-xs font-semibold text-slate-600">
              Speak how you feel today
            </small>
          </span>
        </Button>
      </div>

      {errorMsg && (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-950">
          {errorMsg}
        </p>
      )}

      {qaResult && (
        <Card className="mt-4 border-2 border-teal-700 shadow-none">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700">
                Medicine Answer
              </span>
              <Badge className="text-xs font-bold uppercase">
                {qaResult.source}
              </Badge>
            </div>
            <p className="text-xs font-semibold italic text-slate-600">
              Heard: &ldquo;{qaResult.questionEn}&rdquo;
            </p>
            <p className="ta text-lg font-bold text-slate-900">
              {qaResult.answerNativeScript}
            </p>
            <p className="text-sm font-semibold text-slate-700">
              {qaResult.answerEnglishSummary}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                void speakText(
                  "qa-replay",
                  qaResult.answerNativeScript,
                  session.languageCode
                )
              }
              className="min-h-[48px] gap-2 rounded-xl text-sm font-bold"
            >
              <Volume2 className="h-4 w-4 text-teal-700" /> Replay Audio
            </Button>
          </CardContent>
        </Card>
      )}

      {checkinResult && (
        <Card className="mt-4 border-2 border-slate-200 shadow-none">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Daily Check-in Outcome
              </span>
              <Badge className="text-xs font-bold uppercase">
                {checkinResult.status} · {checkinResult.source}
              </Badge>
            </div>
            <p className="text-xs font-semibold italic text-slate-600">
              Heard: &ldquo;{checkinResult.transcriptEn}&rdquo;
            </p>
            <p className="ta text-base font-bold text-slate-900">
              {checkinResult.patientSpokenGuidance}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
