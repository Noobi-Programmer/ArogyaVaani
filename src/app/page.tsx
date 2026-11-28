"use client";

import { useState } from "react";
import { WaitingRoomIntake } from "@/components/arogyavaani/WaitingRoomIntake";
import { DoctorCabinBridge } from "@/components/arogyavaani/DoctorCabinBridge";
import { RxMarkerAssignment } from "@/components/arogyavaani/RxMarkerAssignment";
import { HomeRecoveryCompanion } from "@/components/arogyavaani/HomeRecoveryCompanion";
import {
  processIntakeAudio,
  translateDoctorQuestion,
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

  return (
    <>
      {active === "s1" && (
        <WaitingRoomIntake captureSpeech={processIntakeAudio} />
      )}
      {active === "s2" && (
        <DoctorCabinBridge translate={translateDoctorQuestion} />
      )}
      {active === "s3" && <RxMarkerAssignment />}
      {active === "s4" && <HomeRecoveryCompanion />}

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
