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
  processIntakeAudio,
  translateDoctorQuestion,
  type IntakeSessionPayload,
} from "@/lib/api-client";

const SCREENS = [
  { id: "s1", label: "1. Intake" },
  { id: "s2", label: "2. Bridge" },
  { id: "s3", label: "3. Rx" },
  { id: "s4", label: "4. Home" },
] as const;

type ScreenId = (typeof SCREENS)[number]["id"];

export default function App() {
  const [active, setActive] = useState<ScreenId>("s1");
  const [sessionBrief, setSessionBrief] = useState<BridgeBrief | undefined>(
    undefined
  );
  const [sessionQuestions, setSessionQuestions] = useState<
    BridgeQuestion[] | undefined
  >(undefined);

  const handleConfirmIntake = (fullPayload: IntakeSessionPayload) => {
    setSessionBrief(fullPayload.bridgeBrief);
    setSessionQuestions(fullPayload.bridgeQuestions);
    setActive("s2");
  };

  return (
    <>
      <div className={active === "s1" ? "block" : "hidden"}>
        <WaitingRoomIntake
          captureSpeech={processIntakeAudio}
          onConfirm={handleConfirmIntake}
        />
      </div>
      <div className={active === "s2" ? "block" : "hidden"}>
        <DoctorCabinBridge
          brief={sessionBrief}
          presetQuestions={sessionQuestions}
          translate={translateDoctorQuestion}
        />
      </div>
      <div className={active === "s3" ? "block" : "hidden"}>
        <RxMarkerAssignment />
      </div>
      <div className={active === "s4" ? "block" : "hidden"}>
        <HomeRecoveryCompanion />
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
