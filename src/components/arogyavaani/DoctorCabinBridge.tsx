"use client";

import { useState } from "react";
import {
  Clock,
  HeartPulse,
  Languages,
  MessageSquare,
  Pill,
  Quote,
  Send,
  ShieldAlert,
  Volume2,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { BridgeBrief, BridgeQuestion } from "@/lib/api-client";

export type { BridgeBrief, BridgeQuestion };

export interface DoctorCabinBridgeProps {
  brief?: BridgeBrief;
  presetQuestions?: BridgeQuestion[];
  translate?: (question: string) => Promise<string>;
}

export function DoctorCabinBridge({
  brief,
  presetQuestions,
  translate,
}: DoctorCabinBridgeProps) {
  const [flashcard, setFlashcard] = useState<BridgeQuestion | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [typedQuestion, setTypedQuestion] = useState("");

  const handleSelectQuestion = async (q: BridgeQuestion) => {
    setFlashcard(q);
    if (!translate || q.ta.trim().length > 0) {
      return;
    }
    setTranslating(true);
    try {
      const translatedTa = await translate(q.en);
      if (translatedTa.trim()) {
        setFlashcard({ en: q.en, ta: translatedTa });
      }
    } catch {
      // keep fallback question if translation request fails
    } finally {
      setTranslating(false);
    }
  };

  const handleSendCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const qEn = typedQuestion.trim();
    if (!qEn) {
      return;
    }
    setTypedQuestion("");
    setFlashcard({ en: qEn, ta: "மொழிபெயர்க்கிறது…" });
    if (!translate) {
      setFlashcard({ en: qEn, ta: qEn });
      return;
    }
    setTranslating(true);
    try {
      const translatedTa = await translate(qEn);
      setFlashcard({ en: qEn, ta: translatedTa || qEn });
    } catch {
      setFlashcard({ en: qEn, ta: qEn });
    } finally {
      setTranslating(false);
    }
  };

  const playAloud = async (textTa: string) => {
    setSpeaking(true);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textTa, targetLanguageCode: "ta-IN" }),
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
        const utt = new SpeechSynthesisUtterance(textTa);
        utt.lang = "ta-IN";
        utt.rate = 0.92;
        utt.onend = () => setSpeaking(false);
        utt.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utt);
        return;
      }
    } catch {
      // keep UI responsive even on network failure
    }
    setSpeaking(false);
  };

  if (!brief || !presetQuestions) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pb-24">
        <header className="pt-6">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Doctor&apos;s Cabin Bridge
          </h1>
        </header>
        <Card className="mt-6 border-2 border-slate-200 shadow-none">
          <CardContent className="p-8 text-center">
            <p className="text-lg font-bold text-slate-700">
              Awaiting live patient intake…
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-500">
              Speak or load a demo on <b>1. Intake</b> and tap <b>Confirm</b> to populate the 10-second clinical brief and follow-up questions here.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-24">
      <header className="pt-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Doctor&apos;s Cabin Bridge
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full border border-teal-700 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800">
            <ShieldAlert className="h-3.5 w-3.5" /> MD Triage
          </span>
        </div>
        <p className="mt-1 text-sm font-semibold text-slate-700">
          {brief.patient.name}, {brief.patient.age} · {brief.patient.language}
          {brief.patient.viaProxy ? " (Nurse Proxy)" : ""}
        </p>
      </header>

      <Card className="mt-4 border-2 border-slate-200 shadow-none">
        <CardContent className="space-y-4 p-5">
          <section>
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-teal-700">
              <HeartPulse className="h-[18px] w-[18px]" /> Chief complaint
            </h2>
            <p className="mt-1.5 text-lg font-bold text-slate-900">
              {brief.chiefComplaint.summary}
            </p>
            <div className="mt-2.5 flex gap-2.5 rounded-r-xl border-l-[5px] border-teal-700 bg-teal-50 py-3 pl-3.5 pr-3.5">
              <Quote className="mt-0.5 h-5 w-5 flex-none text-teal-700" />
              <div>
                <p
                  className="ta text-[1.05rem] font-bold leading-7 text-teal-900"
                  lang="ta"
                >
                  {brief.chiefComplaint.quote.ta}
                </p>
                <p className="mt-1 text-sm font-semibold italic text-slate-700">
                  &ldquo;{brief.chiefComplaint.quote.en}&rdquo;
                </p>
              </div>
            </div>
          </section>

          <section className="flex items-center gap-2 border-t border-slate-100 pt-3 text-sm font-bold text-slate-800">
            <Clock className="h-4 w-4 text-teal-700" />
            <span>Duration: {brief.duration.summary}</span>
          </section>

          {(brief.currentMeds.length > 0 || brief.stoppedMeds.length > 0) && (
            <section className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                <Pill className="h-4 w-4 text-teal-700" /> Medications Reported
              </h3>
              {brief.currentMeds.map((med) => (
                <p key={med} className="font-semibold text-slate-800">
                  • Current: {med}
                </p>
              ))}
              {brief.stoppedMeds.map((med) => (
                <p key={med.name} className="font-semibold text-red-700">
                  • Stopped {med.name} ({med.reason})
                </p>
              ))}
            </section>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4 border-2 border-slate-200 shadow-none">
        <CardContent className="p-5">
          <h2 className="text-xl font-extrabold text-slate-900">
            Ask the patient
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-slate-600">
            Differential-ruling follow-ups from this intake
          </p>
          <div className="mt-3.5 flex flex-col gap-2.5">
            {presetQuestions.map((q) => (
              <button
                key={q.en}
                type="button"
                onClick={() => void handleSelectQuestion(q)}
                className="flex min-h-[60px] items-center gap-2.5 rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-left text-[0.96rem] font-bold text-slate-900 hover:border-teal-700 hover:bg-teal-50"
              >
                <MessageSquare className="h-5 w-5 flex-none text-teal-700" />{" "}
                {q.en}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleSendCustom(e)} className="mt-4 flex gap-2">
            <input
              type="text"
              value={typedQuestion}
              onChange={(e) => setTypedQuestion(e.target.value)}
              placeholder="Ask custom question in English…"
              className="min-h-[48px] flex-1 rounded-xl border-2 border-slate-200 px-3 text-sm font-semibold text-slate-900 focus:border-teal-700 focus:outline-none"
            />
            <Button
              type="submit"
              className="min-h-[48px] min-w-[48px] rounded-xl px-4"
              aria-label="Translate question"
            >
              <Send className="h-5 w-5" />
            </Button>
          </form>
        </CardContent>
      </Card>

      {flashcard && (
        <div className="mt-[18px] overflow-hidden rounded-3xl border-4 border-teal-700 bg-white">
          <div className="flex items-center gap-2 bg-teal-700 px-4 py-2.5 text-sm font-bold text-white">
            <Languages className="h-5 w-5" />{" "}
            {translating ? "Translating…" : "Showing to patient"}
          </div>
          <div className="px-5 pb-4 pt-6">
            <p className="font-extrabold text-slate-700">{flashcard.en}</p>
            <p
              className="ta mt-2 text-[clamp(1.55rem,6vw,2.2rem)] font-bold leading-[1.6] text-slate-900"
              lang="ta"
            >
              {flashcard.ta}
            </p>
          </div>
          <div className="flex flex-col gap-3 px-5 pb-5">
            <Button
              type="button"
              disabled={speaking || translating}
              onClick={() => void playAloud(flashcard.ta)}
              className="min-h-[72px] justify-start gap-3 rounded-2xl bg-teal-700 px-5 text-base font-bold text-white hover:bg-teal-800"
            >
              <Volume2 className="h-8 w-8" />{" "}
              <b>{speaking ? "Playing…" : "Play aloud"}</b>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFlashcard(null)}
              className="min-h-[72px] justify-start gap-3 rounded-2xl border-2 border-teal-700 px-5 text-base font-bold text-slate-900"
            >
              <X className="h-8 w-8 text-teal-700" /> <b>Ask another</b>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
