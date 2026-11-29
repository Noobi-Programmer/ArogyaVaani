"use client";

import { useState } from "react";
import { WaitingRoomIntake } from "@/components/arogyavaani/WaitingRoomIntake";
import {
  DoctorCabinBridge,
  type BridgeBrief,
  type BridgeQuestion,
} from "@/components/arogyavaani/DoctorCabinBridge";
import { RxMarkerAssignment } from "@/components/arogyavaani/RxMarkerAssignment";
import { HomeRecoveryCompanion } from "@/components/arogyavaani/HomeRecoveryCompanion";
import {
  askMedicineQuestion,
  processIntakeAudio,
  processPatientReply,
  submitRecoveryCheckin,
  translateDoctorQuestion,
  type IntakeSessionPayload,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  PatientSession,
  PrescriptionItem,
  SupportedLang,
} from "@/types/clinical";

const SCREENS = [
  { id: "s1", label: "1. Intake" },
  { id: "s2", label: "2. Bridge" },
  { id: "s3", label: "3. Rx" },
  { id: "s4", label: "4. Home" },
] as const;

type ScreenId = (typeof SCREENS)[number]["id"];

const INITIAL_SESSION: PatientSession = {
  id: "session-walkin-1",
  name: "Walk-in Outpatient",
  age: 67,
  languageCode: "ta-IN",
  source: "demo",
  activePrescriptions: [],
};

export default function App() {
  const [active, setActive] = useState<ScreenId>("s1");
  const [session, setSession] = useState<PatientSession>(INITIAL_SESSION);
  const [sessionBrief, setSessionBrief] = useState<BridgeBrief | undefined>(
    undefined
  );
  const [sessionQuestions, setSessionQuestions] = useState<
    BridgeQuestion[] | undefined
  >(undefined);

  const handleConfirmIntake = (fullPayload: IntakeSessionPayload) => {
    setSession((prev) => ({
      ...prev,
      name: fullPayload.patientName,
      age: fullPayload.patientAge ?? prev.age,
      languageCode: fullPayload.languageCode,
      source: fullPayload.source,
      activePrescriptions:
        fullPayload.suggestedPrescriptions !== undefined
          ? [...fullPayload.suggestedPrescriptions]
          : prev.activePrescriptions,
    }));
    setSessionBrief(fullPayload.bridgeBrief);
    setSessionQuestions(fullPayload.bridgeQuestions);
    setActive("s2");
  };

  const handlePrescriptionsChange = (nextRx: PrescriptionItem[]) => {
    setSession((prev) => ({
      ...prev,
      activePrescriptions: nextRx,
    }));
  };

  return (
    <>
      <div className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-2">
          <div className="flex items-center gap-2">
            <Badge
              className={cn(
                "text-[11px] font-extrabold uppercase",
                session.source === "live"
                  ? "border-emerald-700 bg-emerald-100 text-emerald-950"
                  : session.source === "demo"
                    ? "border-amber-700 bg-amber-100 text-amber-950"
                    : "border-orange-700 bg-orange-100 text-orange-950"
              )}
            >
              {session.source}
            </Badge>
            <span className="text-[11px] font-semibold text-slate-600">
              In-memory session (resets on refresh)
            </span>
          </div>
          <select
            aria-label="Session language"
            value={session.languageCode}
            onChange={(e) => {
              const nextLang = e.target.value as SupportedLang;
              setSession((prev) => ({ ...prev, languageCode: nextLang }));
              setSessionBrief((prev) =>
                prev
                  ? {
                      ...prev,
                      patient: { ...prev.patient, languageCode: nextLang },
                    }
                  : prev
              );
            }}
            className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800"
          >
            <option value="ta-IN">Tamil (ta-IN)</option>
            <option value="hi-IN">Hindi (hi-IN)</option>
            <option value="kn-IN">Kannada (kn-IN)</option>
            <option value="en-IN">English (en-IN)</option>
          </select>
        </div>
      </div>

      <div className={active === "s1" ? "block" : "hidden"}>
        <WaitingRoomIntake
          session={session}
          captureSpeech={processIntakeAudio}
          onConfirm={handleConfirmIntake}
        />
      </div>
      <div className={active === "s2" ? "block" : "hidden"}>
        <DoctorCabinBridge
          brief={sessionBrief}
          presetQuestions={sessionQuestions}
          languageCode={session.languageCode}
          translate={translateDoctorQuestion}
          processReply={processPatientReply}
          onProceedToRx={() => setActive("s3")}
        />
      </div>
      <div className={active === "s3" ? "block" : "hidden"}>
        <RxMarkerAssignment
          patientName={session.name}
          patientAge={session.age}
          prescriptions={session.activePrescriptions}
          onChange={handlePrescriptionsChange}
          onConfirmPreview={() => setActive("s4")}
        />
      </div>
      <div className={active === "s4" ? "block" : "hidden"}>
        <HomeRecoveryCompanion
          session={session}
          onAskMedicine={askMedicineQuestion}
          onSubmitCheckin={submitRecoveryCheckin}
        />
      </div>

      <nav
        aria-label="Screen navigation"
        className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 gap-1 rounded-full border-2 border-slate-700 bg-slate-900 p-1.5 shadow-2xl"
      >
        {SCREENS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setActive(s.id)}
            className={`min-h-[48px] whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors ${
              active === s.id
                ? "bg-white text-slate-900"
                : "text-white hover:bg-slate-700"
            }`}
          >
            {s.label}
          </button>
        ))}
      </nav>
    </>
  );
}
