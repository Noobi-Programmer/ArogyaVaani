"use client";

import { useState } from "react";
import { Check, Eye, Leaf, Moon, Pill, Plus, Sun, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  STRIP_MARKER_META,
  type FoodTiming,
  type PrescriptionItem,
  type StripMarker,
} from "@/types/clinical";

/**
 * Display-only selection aid (generic/brand name & strength only).
 * Never stores or infers patient-specific indication or dosage schedule.
 */
const DISPLAY_DRUG_OPTIONS = [
  { label: "Amlodipine 5mg (Tablet)", value: "Amlodipine 5mg" },
  { label: "Pantoprazole 40mg (Tablet)", value: "Pantoprazole 40mg" },
  { label: "Paracetamol 500mg (Tablet)", value: "Paracetamol 500mg" },
  { label: "Telmisartan 40mg (Tablet)", value: "Telmisartan 40mg" },
  { label: "Metformin 500mg (Tablet)", value: "Metformin 500mg" },
  { label: "Cefixime 200mg (Tablet)", value: "Cefixime 200mg" },
] as const;

const MARKER_LIST: readonly StripMarker[] = [
  "yellow_sun",
  "green_leaf",
  "blue_moon",
];

type DoseCount = 0 | 1 | 2;
const DOSE_COUNTS: readonly DoseCount[] = [0, 1, 2];

const QUICK_SCHEDULES: readonly {
  readonly label: string;
  readonly m: DoseCount;
  readonly a: DoseCount;
  readonly n: DoseCount;
}[] = [
  { label: "1-0-0", m: 1, a: 0, n: 0 },
  { label: "0-1-0", m: 0, a: 1, n: 0 },
  { label: "0-0-1", m: 0, a: 0, n: 1 },
  { label: "1-0-1", m: 1, a: 0, n: 1 },
  { label: "1-1-1", m: 1, a: 1, n: 1 },
] as const;

function markersFromSchedule(
  m: DoseCount,
  a: DoseCount,
  n: DoseCount
): StripMarker[] {
  const next: StripMarker[] = [];
  if (m > 0) next.push("yellow_sun");
  if (a > 0) next.push("green_leaf");
  if (n > 0) next.push("blue_moon");
  return next.length > 0 ? next : ["yellow_sun"];
}

function getRxMarkers(rx: PrescriptionItem): readonly StripMarker[] {
  return rx.markers && rx.markers.length > 0 ? rx.markers : [rx.marker];
}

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

export interface RxMarkerAssignmentProps {
  patientName: string;
  patientAge?: number;
  prescriptions: readonly PrescriptionItem[];
  onChange: (next: PrescriptionItem[]) => void;
  onConfirmPreview?: () => void;
}

export function RxMarkerAssignment({
  patientName,
  patientAge,
  prescriptions,
  onChange,
  onConfirmPreview,
}: RxMarkerAssignmentProps) {
  const [drugName, setDrugName] = useState("Amlodipine 5mg");
  const [morningDose, setMorningDose] = useState<DoseCount>(1);
  const [afternoonDose, setAfternoonDose] = useState<DoseCount>(0);
  const [nightDose, setNightDose] = useState<DoseCount>(0);
  const [foodTiming, setFoodTiming] = useState<FoodTiming>("after_food");
  const [selectedMarkers, setSelectedMarkers] = useState<StripMarker[]>([
    "yellow_sun",
  ]);
  const [purposeSimple, setPurposeSimple] = useState("");
  const [sideEffectsSimple, setSideEffectsSimple] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const dosagePattern = `${morningDose}-${afternoonDose}-${nightDose}`;

  const updateSchedule = (m: DoseCount, a: DoseCount, n: DoseCount) => {
    setMorningDose(m);
    setAfternoonDose(a);
    setNightDose(n);
    setSelectedMarkers(markersFromSchedule(m, a, n));
  };

  const toggleFormMarker = (m: StripMarker) => {
    setSelectedMarkers((prev) => {
      if (prev.includes(m)) {
        return prev.length > 1 ? prev.filter((item) => item !== m) : prev;
      }
      return MARKER_LIST.filter((candidate) =>
        candidate === m || prev.includes(candidate)
      );
    });
  };

  const handleAddPrescription = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDrug = drugName.trim();
    const cleanPurpose = purposeSimple.trim();
    const cleanNotes = sideEffectsSimple.trim();

    if (morningDose === 0 && afternoonDose === 0 && nightDose === 0) {
      setFormError("Select at least one non-zero dose (Morning, Afternoon, or Night).");
      return;
    }

    if (!cleanDrug || !cleanPurpose) {
      setFormError(
        "Clinician must enter both medicine name and patient-specific purpose before adding."
      );
      return;
    }

    setFormError(null);
    const primaryMarker = selectedMarkers[0] ?? "yellow_sun";
    const nextItem: PrescriptionItem = {
      id: `rx-${Date.now()}`,
      drugName: cleanDrug,
      dosagePattern,
      foodTiming,
      marker: primaryMarker,
      markers: [...selectedMarkers],
      purposeSimple: cleanPurpose,
      sideEffectsSimple:
        cleanNotes || "Contact clinic staff if any new symptoms appear.",
      clinicianConfirmed: true,
    };

    onChange([...prescriptions, nextItem]);
    setPurposeSimple("");
    setSideEffectsSimple("");
    setPreviewOpen(false);
  };

  const handleRemove = (id: string) => {
    onChange(prescriptions.filter((item) => item.id !== id));
  };

  const handleCardMarkerToggle = (id: string, targetMarker: StripMarker) => {
    onChange(
      prescriptions.map((item) => {
        if (item.id !== id) return item;
        const current = [...getRxMarkers(item)];
        let nextMarkers: StripMarker[];
        if (current.includes(targetMarker)) {
          nextMarkers =
            current.length > 1
              ? current.filter((m) => m !== targetMarker)
              : current;
        } else {
          nextMarkers = MARKER_LIST.filter(
            (candidate) =>
              candidate === targetMarker || current.includes(candidate)
          );
        }
        return {
          ...item,
          marker: nextMarkers[0] ?? item.marker,
          markers: nextMarkers,
        };
      })
    );
  };

  const countMarkerStickers = (target: StripMarker) =>
    prescriptions.filter((p) => getRxMarkers(p).includes(target)).length;

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-28">
      <header className="pt-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
          Rx Visual Markers
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-300">
          {patientName}
          {patientAge ? `, ${patientAge}` : ""} · Shared Session Rx
        </p>
      </header>

      <Card className="mt-4 border-2 border-slate-200 shadow-none dark:border-slate-700">
        <CardContent className="p-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-teal-800 dark:text-teal-400">
            Add Clinician-Confirmed Prescription
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            Supports all 26 M-A-N dosage combinations; tap any visual marker to override.
          </p>

          <form onSubmit={handleAddPrescription} className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="rx-drug-select"
                className="block text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Display Name Aid (Optional)
              </label>
              <select
                id="rx-drug-select"
                value={
                  DISPLAY_DRUG_OPTIONS.some((o) => o.value === drugName)
                    ? drugName
                    : ""
                }
                onChange={(e) => {
                  if (e.target.value) setDrugName(e.target.value);
                }}
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
              >
                <option value="">Custom medicine name…</option>
                {DISPLAY_DRUG_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={drugName}
                onChange={(e) => setDrugName(e.target.value)}
                placeholder="Medicine name & strength"
                className="mt-2 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
              />
            </div>

            {/* 26-variant Morning-Afternoon-Night schedule builder */}
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Schedule (M-A-N):{" "}
                  <b className="text-teal-800 dark:text-teal-400">
                    {dosagePattern}
                  </b>
                </span>
                <div className="flex flex-wrap gap-1">
                  {QUICK_SCHEDULES.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => updateSchedule(q.m, q.a, q.n)}
                      className={cn(
                        "rounded-lg border px-2 py-1 text-[11px] font-extrabold",
                        dosagePattern === q.label
                          ? "border-teal-700 bg-teal-700 text-white"
                          : "border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                      )}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      label: "Morning",
                      value: morningDose,
                      onSelect: (v: DoseCount) =>
                        updateSchedule(v, afternoonDose, nightDose),
                    },
                    {
                      label: "Afternoon",
                      value: afternoonDose,
                      onSelect: (v: DoseCount) =>
                        updateSchedule(morningDose, v, nightDose),
                    },
                    {
                      label: "Night",
                      value: nightDose,
                      onSelect: (v: DoseCount) =>
                        updateSchedule(morningDose, afternoonDose, v),
                    },
                  ] as const
                ).map((slot) => (
                  <div
                    key={slot.label}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/70"
                  >
                    <span className="block text-center text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {slot.label}
                    </span>
                    <div className="mt-1 grid grid-cols-3 gap-1">
                      {DOSE_COUNTS.map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => slot.onSelect(cnt)}
                          className={cn(
                            "min-h-[36px] rounded-lg text-xs font-extrabold",
                            slot.value === cnt
                              ? "bg-slate-900 text-white dark:bg-teal-600"
                              : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300"
                          )}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="rx-food"
                className="block text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Food Timing
              </label>
              <select
                id="rx-food"
                value={foodTiming}
                onChange={(e) => setFoodTiming(e.target.value as FoodTiming)}
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
              >
                <option value="after_food">After Food</option>
                <option value="before_food">Before Food</option>
              </select>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Visual Blister Markers (Auto-matched to {dosagePattern}, tap to override)
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {MARKER_LIST.map((m) => {
                  const meta = STRIP_MARKER_META[m];
                  const selected = selectedMarkers.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleFormMarker(m)}
                      className={cn(
                        "relative flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-xs font-extrabold transition-all duration-200",
                        selected
                          ? cn(
                              meta.badgeClasses,
                              "scale-100 border-[3px] opacity-100 shadow-sm grayscale-0"
                            )
                          : "scale-95 border-slate-200 bg-slate-50 text-slate-400 opacity-60 grayscale hover:bg-slate-100 hover:grayscale-0 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500 dark:hover:bg-slate-800"
                      )}
                    >
                      <MarkerIcon marker={m} className="h-6 w-6" />
                      <span>{meta.label}</span>
                      {selected && (
                        <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-slate-900 shadow-sm">
                          <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="rx-purpose"
                className="block text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Patient-Specific Indication (Required)
              </label>
              <input
                id="rx-purpose"
                type="text"
                value={purposeSimple}
                onChange={(e) => setPurposeSimple(e.target.value)}
                placeholder="e.g., Prescribed by Dr. for blood pressure"
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="rx-notes"
                className="block text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Counselling / Side-Effect Note
              </label>
              <input
                id="rx-notes"
                type="text"
                value={sideEffectsSimple}
                onChange={(e) => setSideEffectsSimple(e.target.value)}
                placeholder="e.g., Contact clinic if dizziness or rash appears"
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
              />
            </div>

            {formError && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100">
                {formError}
              </p>
            )}

            <Button
              type="submit"
              className="min-h-[52px] w-full gap-2 rounded-xl text-sm font-bold"
            >
              <Plus className="h-5 w-5" /> Add to Patient Prescription
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="mt-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Active Patient Prescriptions ({prescriptions.length})
          </h2>
        </div>

        {prescriptions.length === 0 ? (
          <Card className="border-2 border-dashed border-slate-300 shadow-none dark:border-slate-700">
            <CardContent className="p-5 text-center text-sm font-semibold text-slate-600 dark:text-slate-300">
              No prescriptions added yet. Add above or load a Preloaded Demo Sample on Intake.
            </CardContent>
          </Card>
        ) : (
          prescriptions.map((rx) => {
            const activeMarkers = getRxMarkers(rx);
            return (
              <Card
                key={rx.id}
                className="border-2 border-slate-200 shadow-none dark:border-slate-700"
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
                        {rx.drugName}
                      </div>
                      <p className="text-xs font-bold text-teal-800 dark:text-teal-400">
                        {rx.dosagePattern} ·{" "}
                        {rx.foodTiming === "after_food"
                          ? "After Food"
                          : "Before Food"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(rx.id)}
                      aria-label={`Remove ${rx.drugName}`}
                      className="grid min-h-[44px] min-w-[44px] place-items-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </div>

                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {rx.purposeSimple}
                  </p>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Note: {rx.sideEffectsSimple}
                  </p>

                  <div className="grid grid-cols-3 gap-2">
                    {MARKER_LIST.map((m) => {
                      const itemMeta = STRIP_MARKER_META[m];
                      const selected = activeMarkers.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => handleCardMarkerToggle(rx.id, m)}
                          className={cn(
                            "relative flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1.5 py-2 text-xs font-extrabold transition-all duration-200",
                            selected
                              ? cn(
                                  itemMeta.badgeClasses,
                                  "scale-100 border-[3px] opacity-100 shadow-sm grayscale-0"
                                )
                              : "scale-95 border-slate-200 bg-slate-50 text-slate-400 opacity-60 grayscale hover:bg-slate-100 hover:grayscale-0 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500 dark:hover:bg-slate-800"
                          )}
                        >
                          <MarkerIcon marker={m} className="h-6 w-6" />
                          <span>{itemMeta.label}</span>
                          {selected && (
                            <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-slate-900 shadow-sm">
                              <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {activeMarkers.map((m) => {
                      const mMeta = STRIP_MARKER_META[m];
                      return (
                        <Badge
                          key={m}
                          className={cn("text-xs font-bold", mMeta.badgeClasses)}
                        >
                          {mMeta.label}
                        </Badge>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {prescriptions.length > 0 && (
        <Card className="mt-4 border-2 border-slate-300 shadow-none dark:border-slate-700">
          <CardContent className="space-y-3 p-[18px]">
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-teal-700 dark:text-teal-400">
              <Pill className="h-5 w-5" /> Sticker Sheet Preview
            </h2>
            <p className="text-[12px] font-medium leading-tight text-slate-600 dark:text-slate-300">
              Physical sticker count ready for thermal printing and blister-pack attachment (local preview — no external pharmacy API).
            </p>
            {previewOpen && (
              <div className="space-y-3">
                <div className="flex items-center justify-around rounded-xl border border-teal-100 bg-teal-50/60 p-4 dark:border-teal-800 dark:bg-teal-950/50">
                  <div className="flex flex-col items-center">
                    <span className="mb-1 grid h-9 w-9 place-items-center rounded-full border border-slate-900 bg-yellow-300 text-slate-950">
                      <Sun className="h-5 w-5" />
                    </span>
                    <span className="text-lg font-extrabold text-yellow-700 dark:text-yellow-300">
                      {countMarkerStickers("yellow_sun")} pcs
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      Yellow Strip
                    </span>
                  </div>
                  <div className="h-10 w-px bg-teal-200 dark:bg-teal-800" />
                  <div className="flex flex-col items-center">
                    <span className="mb-1 grid h-9 w-9 place-items-center rounded-full border border-slate-900 bg-green-500 text-slate-950">
                      <Leaf className="h-5 w-5" />
                    </span>
                    <span className="text-lg font-extrabold text-green-700 dark:text-green-300">
                      {countMarkerStickers("green_leaf")} pcs
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      Green Strip
                    </span>
                  </div>
                  <div className="h-10 w-px bg-teal-200 dark:bg-teal-800" />
                  <div className="flex flex-col items-center">
                    <span className="mb-1 grid h-9 w-9 place-items-center rounded-full border border-slate-900 bg-blue-600 text-white">
                      <Moon className="h-5 w-5" />
                    </span>
                    <span className="text-lg font-extrabold text-blue-700 dark:text-blue-300">
                      {countMarkerStickers("blue_moon")} pcs
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      Blue Strip
                    </span>
                  </div>
                </div>
                <ul className="list-disc space-y-1 pl-5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {prescriptions.map((p) => (
                    <li key={p.id}>
                      {getRxMarkers(p)
                        .map((m) => STRIP_MARKER_META[m].label)
                        .join(" + ")}
                      : {p.drugName} ({p.dosagePattern})
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-1 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPreviewOpen((prev) => !prev)}
                className="min-h-[52px] w-full justify-center gap-2 rounded-xl text-sm font-bold"
              >
                <Eye className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                {previewOpen ? "Hide Sticker Preview" : "Preview Sticker Sheet"}
              </Button>
              {onConfirmPreview && (
                <Button
                  type="button"
                  onClick={onConfirmPreview}
                  className="min-h-[56px] w-full justify-center gap-2 rounded-xl text-base font-bold"
                >
                  Continue to Home Companion →
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
