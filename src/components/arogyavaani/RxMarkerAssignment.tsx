"use client";

import { useState } from "react";
import { Check, Pill, Send } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MARKER_SLOTS, STRIP_MARKERS, type MarkerSlot } from "./markers";

interface RxDrug {
  id: string;
  name: string;
  strength: string;
  slots: MarkerSlot[];
}

export function RxMarkerAssignment() {
  const [drugs, setDrugs] = useState<RxDrug[]>([
    { id: "d1", name: "Telmisartan", strength: "40 mg", slots: [] },
  ]);
  const [confirmed, setConfirmed] = useState(false);

  const toggleSlot = (id: string, slot: MarkerSlot) => {
    setConfirmed(false);
    setDrugs(
      drugs.map((d) =>
        d.id === id
          ? {
              ...d,
              slots: d.slots.includes(slot)
                ? d.slots.filter((s) => s !== slot)
                : [...d.slots, slot],
            }
          : d
      )
    );
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-24">
      <header className="pt-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Rx Visual Markers
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-700">
          Lakshmi Narayanan, 67 · OP #1042
        </p>
      </header>

      <div className="mt-4">
        {drugs.map((drug) => (
          <Card
            className="mb-4 border-2 border-slate-200 shadow-none"
            key={drug.id}
          >
            <CardContent className="p-[18px]">
              <div className="text-xl font-extrabold text-slate-900">
                {drug.name}{" "}
                <span className="text-teal-700">{drug.strength}</span>
              </div>
              <div className="mt-3.5 grid grid-cols-3 gap-2.5">
                {MARKER_SLOTS.map((slot) => {
                  const marker = STRIP_MARKERS[slot];
                  const selected = drug.slots.includes(slot);
                  const Icon = marker.icon;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => toggleSlot(drug.id, slot)}
                      className={cn(
                        "relative flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1.5 py-2.5",
                        selected
                          ? cn(marker.chipClass, "border-[3px]")
                          : "border-slate-300 bg-white"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-[30px] w-[30px]",
                          !selected && marker.iconClass
                        )}
                      />
                      <b className="text-base font-extrabold">{marker.label}</b>
                      {selected && (
                        <span className="absolute -right-2.5 -top-2.5 grid h-[30px] w-[30px] place-items-center rounded-full border-2 border-white bg-slate-900">
                          <Check
                            className="h-4 w-4 text-white"
                            strokeWidth={3}
                          />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="sticky bottom-20 z-10 border-2 border-slate-300 shadow-none">
        <CardContent className="p-[18px]">
          <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-teal-700">
            <Pill className="h-5 w-5" /> Sticker sheet
          </h2>
          {confirmed && (
            <p className="mt-2 text-sm font-bold text-teal-800">
              Visual strip stickers queued for pharmacy counter.
            </p>
          )}
          <Button
            type="button"
            onClick={() => setConfirmed(true)}
            className="mt-3 min-h-[60px] w-full justify-center gap-3 rounded-2xl bg-teal-700 text-base font-bold text-white hover:bg-teal-800"
          >
            <Send className="h-7 w-7" /> Send to pharmacy
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
