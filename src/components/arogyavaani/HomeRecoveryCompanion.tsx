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
import { createPreferredMediaRecorder } from "@/lib/audioRecorder";
import {
  STRIP_MARKER_META,
  type FoodTiming,
  type PatientSession,
  type PrescriptionItem,
  type StripMarker,
  type SupportedLang,
} from "@/types/clinical";

interface HomeLocaleCopy {
  readonly nativeGreeting: string;
  readonly greetingPrefix: string;
  readonly activeMedicinesHeading: string;
  readonly hearInstructions: string;
  readonly playingInstructions: string;
  readonly askMedTitle: string;
  readonly askMedSub: string;
  readonly checkinTitle: string;
  readonly checkinSub: string;
  readonly beforeFood: string;
  readonly afterFood: string;
  readonly safetyScopeNote: string;
  readonly markers: Record<StripMarker, string>;
}

const HOME_COPY: Record<SupportedLang, HomeLocaleCopy> = {
  "ta-IN": {
    nativeGreeting: "வணக்கம்",
    greetingPrefix: "வணக்கம்",
    activeMedicinesHeading: "உங்கள் மருந்துகள்",
    hearInstructions: "அறிவுரைகளைக் கேட்க",
    playingInstructions: "ஒலிக்கிறது…",
    askMedTitle: "மருந்து பற்றி கேளுங்கள்",
    askMedSub: "தட்டிப் பேசுங்கள் — மருந்து பெயர் அல்லது நிறத்தைச் சொல்லுங்கள்",
    checkinTitle: "தினசரி உடல்நிலை பதிவு",
    checkinSub: "தட்டிப் பேசுங்கள் — இன்று எப்படி உணர்கிறீர்கள்?",
    beforeFood: "உணவுக்கு முன்",
    afterFood: "உணவுக்குப் பின்",
    safetyScopeNote:
      "பாதுகாப்பு வரம்பு: நெஞ்சு வலி, மூச்சுத்திணறல், மயக்கம், முகம்/தொண்டை வீக்கம் போன்ற முக்கிய அறிகுறிகள் தானியங்கியாக சரிபார்க்கப்படும். பிற தீவிர அவசர நிலைகளில் உடனே 112 அழைக்கவும்.",
    markers: {
      yellow_sun: "மஞ்சள் சூரியன் (காலை)",
      green_leaf: "பச்சை இலை (மதியம்)",
      blue_moon: "நீல நிலா (இரவு)",
    },
  },
  "hi-IN": {
    nativeGreeting: "नमस्ते",
    greetingPrefix: "नमस्ते",
    activeMedicinesHeading: "आपकी सक्रिय दवाइयाँ",
    hearInstructions: "निर्देश सुनें",
    playingInstructions: "सुनाया जा रहा है…",
    askMedTitle: "दवाई के बारे में पूछें",
    askMedSub: "दबाकर बोलें — दवाई का नाम या रंग बताएं",
    checkinTitle: "दैनिक स्वास्थ्य जांच",
    checkinSub: "दबाकर बोलें — आज आप कैसा महसूस कर रहे हैं?",
    beforeFood: "खाने से पहले",
    afterFood: "खाने के बाद",
    safetyScopeNote:
      "सुरक्षा दायरा: स्वचालित जांच सीने में दर्द, सांस लेने में गंभीर तकलीफ, बेहोशी व चेहरे/गले की सूजन देखती है। किसी भी गंभीर आपात स्थिति में तुरंत 112 पर कॉल करें।",
    markers: {
      yellow_sun: "पीला सूरज (सुबह)",
      green_leaf: "हरा पत्ता (दोपहर)",
      blue_moon: "नीला चाँद (रात)",
    },
  },
  "kn-IN": {
    nativeGreeting: "ನಮಸ್ಕಾರ",
    greetingPrefix: "ನಮಸ್ಕಾರ",
    activeMedicinesHeading: "ನಿಮ್ಮ ಸಕ್ರಿಯ ಔಷಧಿಗಳು",
    hearInstructions: "ಸೂಚನೆಗಳನ್ನು ಕೇಳಿ",
    playingInstructions: "ಕೇಳಿಸಲಾಗುತ್ತಿದೆ…",
    askMedTitle: "ಔಷಧಿ ಬಗ್ಗೆ ಕೇಳಿ",
    askMedSub: "ಒತ್ತಿ ಮಾತನಾಡಿ — ಔಷಧಿಯ ಹೆಸರು ಅಥವಾ ಬಣ್ಣ ಹೇಳಿ",
    checkinTitle: "ದೈನಂದಿನ ಆರೋಗ್ಯ ತಪಾಸಣೆ",
    checkinSub: "ಒತ್ತಿ ಮಾತನಾಡಿ — ಇಂದು ನಿಮಗೆ ಹೇಗನಿಸುತ್ತಿದೆ?",
    beforeFood: "ಊಟಕ್ಕೆ ಮೊದಲು",
    afterFood: "ಊಟದ ನಂತರ",
    safetyScopeNote:
      "ಸುರಕ್ಷತಾ ವ್ಯಾಪ್ತಿ: ಎದೆ ನೋವು, ಉಸಿರಾಟದ ತೊಂದರೆ, ಮೂರ್ಛೆ, ಮುಖ/ಗಂಟಲು ಊತದಂತಹ ಲಕ್ಷಣಗಳನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಪರಿಶೀಲಿಸಲಾಗುತ್ತದೆ. ಯಾವುದೇ ಗಂಭೀರ ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
    markers: {
      yellow_sun: "ಹಳದಿ ಸೂರ್ಯ (ಬೆಳಿಗ್ಗೆ)",
      green_leaf: "ಹಸಿರು ಎಲೆ (ಮಧ್ಯಾಹ್ನ)",
      blue_moon: "ನೀಲಿ ಚಂದ್ರ (ರಾತ್ರಿ)",
    },
  },
  "en-IN": {
    nativeGreeting: "Hello",
    greetingPrefix: "Hello",
    activeMedicinesHeading: "Your Active Medicines",
    hearInstructions: "Hear Instructions",
    playingInstructions: "Playing instructions…",
    askMedTitle: "Ask about my medicine",
    askMedSub: "Tap & Speak — say medicine name or marker color",
    checkinTitle: "Daily Health Check-in",
    checkinSub: "Tap & Speak how you feel today",
    beforeFood: "Before Food",
    afterFood: "After Food",
    safetyScopeNote:
      "Safety Scope: Automated screening checks specific red flags (chest pain, severe breathlessness, fainting, face/throat swelling). For any severe unlisted emergency, call 112 or visit the nearest hospital immediately.",
    markers: {
      yellow_sun: "Yellow Sun (Morning)",
      green_leaf: "Green Leaf (Afternoon)",
      blue_moon: "Blue Moon (Night)",
    },
  },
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

function getAssignedMarkers(rx: PrescriptionItem): readonly StripMarker[] {
  return rx.markers && rx.markers.length > 0 ? rx.markers : [rx.marker];
}

function buildLocalizedSpokenLine(
  rx: PrescriptionItem,
  lang: SupportedLang,
  copy: HomeLocaleCopy
): string {
  const markerText = getAssignedMarkers(rx)
    .map((m) => copy.markers[m])
    .join(", ");
  const timingText =
    rx.foodTiming === "after_food" ? copy.afterFood : copy.beforeFood;
  if (lang === "ta-IN") {
    return `${markerText} குறியீடு உள்ள ${rx.drugName} மாத்திரை, ${timingText} எடுத்துக்கொள்ளவும்.`;
  }
  if (lang === "hi-IN") {
    return `${markerText} वाली ${rx.drugName} गोली, ${timingText} लें।`;
  }
  if (lang === "kn-IN") {
    return `${markerText} ಗುರುತಿನ ${rx.drugName} ಮಾತ್ರೆ, ${timingText} ತೆಗೆದುಕೊಳ್ಳಿ.`;
  }
  return `${markerText}: ${rx.drugName}, ${rx.dosagePattern}, ${timingText}. ${rx.purposeSimple}`;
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

      const recorder = createPreferredMediaRecorder(stream);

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

  const copy = HOME_COPY[session.languageCode];
  const todayFormatted = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const getTimingLabel = (timing: FoodTiming) =>
    timing === "after_food" ? copy.afterFood : copy.beforeFood;

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-28">
      <header className="pt-4">
        <p className="ta text-xl font-bold text-teal-700 dark:text-teal-400">
          {copy.nativeGreeting}
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
          {copy.greetingPrefix}, {session.name}
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-300">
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
          <Card className="mt-4 border-2 border-amber-600 bg-amber-50 shadow-none dark:border-amber-500 dark:bg-amber-950/50">
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                <ShieldAlert className="h-5 w-5" /> Clinician Review Needed
              </div>
              <p className="ta text-base font-bold text-slate-900 dark:text-slate-100">
                {checkinResult.patientSpokenGuidance}
              </p>
              {checkinResult.doctorAlertBanner && (
                <p className="rounded-lg border border-amber-300 bg-white p-2.5 text-xs font-bold text-slate-800 dark:border-amber-700 dark:bg-slate-900 dark:text-slate-200">
                  In-app Clinician Alert (not externally dispatched):{" "}
                  {checkinResult.doctorAlertBanner}
                </p>
              )}
            </CardContent>
          </Card>
        )}

      {/* Active Patient Prescriptions (Localized) */}
      <section className="mt-4 space-y-2.5">
        <h2 className="ta text-sm font-extrabold tracking-wide text-slate-700 dark:text-slate-200">
          {copy.activeMedicinesHeading} ({session.activePrescriptions.length})
        </h2>

        {session.activePrescriptions.length === 0 ? (
          <Card className="border-2 border-dashed border-slate-300 shadow-none dark:border-slate-700">
            <CardContent className="p-4 text-sm font-semibold text-slate-600 dark:text-slate-300">
              No prescription recorded in this demo session yet. Add medicines in{" "}
              <b>3. Rx</b> or load a Preloaded Demo Sample on <b>1. Intake</b>.
            </CardContent>
          </Card>
        ) : (
          session.activePrescriptions.map((rx) => {
            const assignedMarkers = getAssignedMarkers(rx);
            const localizedTiming = getTimingLabel(rx.foodTiming);
            const spokenLine = buildLocalizedSpokenLine(
              rx,
              session.languageCode,
              copy
            );

            return (
              <Card
                key={rx.id}
                className="border-2 border-slate-200 shadow-none dark:border-slate-700"
              >
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {assignedMarkers.map((m) => {
                        const meta = STRIP_MARKER_META[m];
                        return (
                          <Badge
                            key={m}
                            className={cn(
                              "ta gap-1.5 px-3 py-1 text-xs font-extrabold",
                              meta.badgeClasses
                            )}
                          >
                            <MarkerIcon marker={m} className="h-4 w-4" />
                            {copy.markers[m]}
                          </Badge>
                        );
                      })}
                    </div>
                    <span className="ta text-xs font-bold text-slate-700 dark:text-slate-300">
                      {rx.dosagePattern} · {localizedTiming}
                    </span>
                  </div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
                    {rx.drugName}
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {rx.purposeSimple}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={speakingId === rx.id}
                    onClick={() =>
                      void speakText(rx.id, spokenLine, session.languageCode)
                    }
                    className="ta min-h-[48px] w-full justify-start gap-2 rounded-xl text-sm font-bold"
                  >
                    <Volume2 className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                    {speakingId === rx.id
                      ? copy.playingInstructions
                      : copy.hearInstructions}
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
          disabled={
            phase === "processing" ||
            (phase === "recording" && activeAction !== "qa")
          }
          onClick={() => void triggerVoiceAction("qa")}
          className={cn(
            "min-h-[76px] w-full justify-start gap-3 rounded-2xl px-5 text-base font-bold text-white",
            phase === "recording" && activeAction === "qa"
              ? "bg-red-600 hover:bg-red-700"
              : "bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
          )}
        >
          {phase === "recording" && activeAction === "qa" ? (
            <Square className="h-7 w-7 shrink-0 fill-white" />
          ) : (
            <Mic className="h-7 w-7 shrink-0" />
          )}
          <span className="flex flex-col items-start text-left leading-tight">
            <b className="ta">
              {phase === "processing" && activeAction === "qa"
                ? "Checking prescription…"
                : phase === "recording" && activeAction === "qa"
                  ? `Tap to stop (${secondsLeft}s)`
                  : copy.askMedTitle}
            </b>
            <small className="ta mt-0.5 whitespace-normal text-xs font-medium opacity-90">
              {copy.askMedSub}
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
            "min-h-[76px] w-full justify-start gap-3 rounded-2xl border-2 px-5 text-base font-bold",
            phase === "recording" && activeAction === "checkin"
              ? "border-red-700 bg-red-50 text-red-900 dark:border-red-500 dark:bg-red-950/60 dark:text-red-100"
              : "border-teal-700 bg-white text-slate-900 hover:bg-teal-50 dark:border-teal-500 dark:bg-slate-900 dark:text-slate-50 dark:hover:bg-slate-800"
          )}
        >
          {phase === "recording" && activeAction === "checkin" ? (
            <Square className="h-7 w-7 shrink-0 fill-red-700 text-red-700" />
          ) : (
            <div className="flex shrink-0 items-center gap-1">
              <Mic className="h-6 w-6 text-teal-700 dark:text-teal-400" />
              <Stethoscope className="h-6 w-6 text-teal-700 dark:text-teal-400" />
            </div>
          )}
          <span className="flex flex-col items-start text-left leading-tight">
            <b className="ta">
              {phase === "processing" && activeAction === "checkin"
                ? "Evaluating check-in…"
                : phase === "recording" && activeAction === "checkin"
                  ? `Tap to stop (${secondsLeft}s)`
                  : copy.checkinTitle}
            </b>
            <small className="ta mt-0.5 whitespace-normal text-xs font-semibold text-slate-600 dark:text-slate-300">
              {copy.checkinSub}
            </small>
          </span>
        </Button>

        <p className="ta rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold leading-snug text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
          {copy.safetyScopeNote}
        </p>
      </div>

      {errorMsg && (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100">
          {errorMsg}
        </p>
      )}

      {qaResult && (
        <Card className="mt-4 border-2 border-teal-700 shadow-none dark:border-teal-500">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                Medicine Answer
              </span>
              <Badge className="text-xs font-bold uppercase">
                {qaResult.source}
              </Badge>
            </div>
            <p className="text-xs font-semibold italic text-slate-600 dark:text-slate-300">
              Heard: &ldquo;{qaResult.questionEn}&rdquo;
            </p>
            <p className="ta text-lg font-bold text-slate-900 dark:text-slate-50">
              {qaResult.answerNativeScript}
            </p>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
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
              <Volume2 className="h-4 w-4 text-teal-700 dark:text-teal-400" /> Replay Audio
            </Button>
          </CardContent>
        </Card>
      )}

      {checkinResult && (
        <Card className="mt-4 border-2 border-slate-200 shadow-none dark:border-slate-700">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Daily Check-in Outcome
              </span>
              <Badge className="text-xs font-bold uppercase">
                {checkinResult.status} · {checkinResult.source}
              </Badge>
            </div>
            <p className="text-xs font-semibold italic text-slate-600 dark:text-slate-300">
              Heard: &ldquo;{checkinResult.transcriptEn}&rdquo;
            </p>
            <p className="ta text-base font-bold text-slate-900 dark:text-slate-50">
              {checkinResult.patientSpokenGuidance}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
