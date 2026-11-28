"use client";

import { useState } from "react";
import { HeartPulse, Languages, MessageSquare, Quote, Volume2, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const PRESETS = [
  { en: "Any pedal edema?", ta: "கால் வீக்கம் ஏதேனும் உள்ளதா?" },
  {
    en: "Any breathlessness at rest?",
    ta: "ஓய்வாக இருக்கும் போது மூச்சுத் திணறல் உள்ளதா?",
  },
] as const;

export interface DoctorCabinBridgeProps {
  translate?: (question: string) => Promise<string>;
}

export function DoctorCabinBridge({ translate }: DoctorCabinBridgeProps) {
  const [flashcard, setFlashcard] = useState<{ en: string; ta: string } | null>(
    null
  );
  const [speaking, setSpeaking] = useState(false);
  const [translating, setTranslating] = useState(false);

  const handleSelectPreset = async (q: { en: string; ta: string }) => {
    setFlashcard(q);
    if (!translate) {
      return;
    }
    setTranslating(true);
    try {
      const translatedTa = await translate(q.en);
      if (translatedTa.trim()) {
        setFlashcard({ en: q.en, ta: translatedTa });
      }
    } catch {
      // Keep preset Tamil translation if API is unavailable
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

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-24">
      <header className="pt-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Doctor&apos;s Cabin Bridge
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-700">
          Lakshmi Narayanan, 67 · OP #1042
        </p>
      </header>

      <Card className="mt-4 border-2 border-slate-200 shadow-none">
        <CardContent className="p-5">
          <section>
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-teal-700">
              <HeartPulse className="h-[18px] w-[18px]" /> Chief complaint
            </h2>
            <p className="mt-1.5 text-lg font-bold text-slate-900">
              Central chest pain, worse on walking
            </p>
            <div className="mt-2.5 flex gap-2.5 rounded-r-xl border-l-[5px] border-teal-700 bg-teal-50 py-3 pl-3.5 pr-3.5">
              <Quote className="mt-0.5 h-5 w-5 flex-none text-teal-700" />
              <div>
                <p
                  className="ta text-[1.05rem] font-bold leading-7 text-teal-900"
                  lang="ta"
                >
                  எனக்கு நெஞ்சு வலி வருகிறது… நடக்கும் போது மூச்சு வாங்குகிறது.
                </p>
                <p className="mt-1 text-sm font-semibold italic text-slate-700">
                  &ldquo;I have chest pain… I get breathless when I walk.&rdquo;
                </p>
              </div>
            </div>
          </section>
        </CardContent>
      </Card>

      <Card className="mt-4 border-2 border-slate-200 shadow-none">
        <CardContent className="p-5">
          <h2 className="text-xl font-extrabold text-slate-900">
            Ask the patient
          </h2>
          <div className="mt-4 flex flex-col gap-2.5">
            {PRESETS.map((q) => (
              <button
                key={q.en}
                type="button"
                onClick={() => void handleSelectPreset(q)}
                className="flex min-h-[60px] items-center gap-2.5 rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-left text-[0.96rem] font-bold text-slate-900 hover:border-teal-700 hover:bg-teal-50"
              >
                <MessageSquare className="h-5 w-5 flex-none text-teal-700" />{" "}
                {q.en}
              </button>
            ))}
          </div>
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
              disabled={speaking}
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
