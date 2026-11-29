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

const SCHEDULE_DEFAULT_MARKER: Record<string, StripMarker> = {
  "1-0-0": "yellow_sun",
  "0-1-0": "green_leaf",
  "0-0-1": "blue_moon",
  "1-0-1": "yellow_sun",
  "1-1-1": "yellow_sun",
};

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
  const [dosagePattern, setDosagePattern] = useState("1-0-0");
  const [foodTiming, setFoodTiming] = useState<FoodTiming>("after_food");
  const [marker, setMarker] = useState<StripMarker>("yellow_sun");
  const [purposeSimple, setPurposeSimple] = useState("");
  const [sideEffectsSimple, setSideEffectsSimple] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleScheduleChange = (nextSchedule: string) => {
    setDosagePattern(nextSchedule);
    const autoMarker = SCHEDULE_DEFAULT_MARKER[nextSchedule];
    if (autoMarker) {
      setMarker(autoMarker);
    }
  };

  const handleAddPrescription = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDrug = drugName.trim();
    const cleanPurpose = purposeSimple.trim();
    const cleanNotes = sideEffectsSimple.trim();

    if (!cleanDrug || !cleanPurpose) {
      setFormError(
        "Clinician must enter both medicine name and patient-specific purpose before adding."
      );
      return;
    }

    setFormError(null);
    const nextItem: PrescriptionItem = {
      id: `rx-${Date.now()}`,
      drugName: cleanDrug,
      dosagePattern: dosagePattern.trim() || "As directed",
      foodTiming,
      marker,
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

  const handleMarkerSwitch = (id: string, nextMarker: StripMarker) => {
    onChange(
      prescriptions.map((item) =>
        item.id === id ? { ...item, marker: nextMarker } : item
      )
    );
  };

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
            Schedule auto-selects a visual marker (tap any marker to override).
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

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="rx-dose"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Schedule
                </label>
                <select
                  id="rx-dose"
                  value={dosagePattern}
                  onChange={(e) => handleScheduleChange(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
                >
                  <option value="1-0-0">1-0-0 (Morning)</option>
                  <option value="0-1-0">0-1-0 (Afternoon)</option>
                  <option value="0-0-1">0-0-1 (Night)</option>
                  <option value="1-0-1">1-0-1 (Morn + Night)</option>
                  <option value="1-1-1">1-1-1 (3x Daily)</option>
                </select>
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
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Visual Blister Marker (Auto-matched, tap to override)
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {MARKER_LIST.map((m) => {
                  const meta = STRIP_MARKER_META[m];
                  const selected = marker === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMarker(m)}
                      className={cn(
                        "flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2 text-xs font-extrabold",
                        selected
                          ? meta.badgeClasses
                          : "border-slate-300 bg-white text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                      )}
                    >
                      <MarkerIcon marker={m} className="h-5 w-5" />
                      <span>{meta.label}</span>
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
            const meta = STRIP_MARKER_META[rx.marker];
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
                      const selected = rx.marker === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleMarkerSwitch(rx.id, m)}
                          className={cn(
                            "relative flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-1.5 py-2 text-xs font-extrabold",
                            selected
                              ? itemMeta.badgeClasses
                              : "border-slate-300 bg-white text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                          )}
                        >
                          <MarkerIcon marker={m} className="h-5 w-5" />
                          <span>{itemMeta.label}</span>
                          {selected && (
                            <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-slate-900">
                              <Check className="h-3.5 w-3.5 text-white" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <Badge className={cn("text-xs font-bold", meta.badgeClasses)}>
                    Sticker: {meta.label} ({meta.mealTiming})
                  </Badge>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {prescriptions.length > 0 && (
        <Card className="mt-4 border-2 border-slate-300 shadow-none dark:border-slate-700">
          <CardContent className="space-y-3 p-4">
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-teal-700 dark:text-teal-400">
              <Pill className="h-5 w-5" /> Local Sticker Sheet Preview
            </h2>
            {previewOpen && (
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-semibold text-teal-950 dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-100">
                <p className="font-extrabold">
                  Sticker sheet ready for local print/labelling (demo preview — no external pharmacy API connected):
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {prescriptions.map((p) => (
                    <li key={p.id}>
                      {STRIP_MARKER_META[p.marker].label}: {p.drugName} ({p.dosagePattern})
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
