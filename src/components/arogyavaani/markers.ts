import { Sun, Leaf, Moon, type LucideIcon } from "lucide-react";

export const MARKER_SLOTS = ["morning", "afternoon", "night"] as const;
export type MarkerSlot = (typeof MARKER_SLOTS)[number];

export interface StripMarker {
  id: MarkerSlot;
  label: string;
  labelTa: string;
  window: string;
  windowTa: string;
  timeHint: string;
  icon: LucideIcon;
  chipClass: string;
  outlineClass: string;
  iconClass: string;
}

export const STRIP_MARKERS: Record<MarkerSlot, StripMarker> = {
  morning: {
    id: "morning",
    label: "Morning",
    labelTa: "காலை",
    window: "After breakfast",
    windowTa: "காலை உணவுக்குப் பிறகு",
    timeHint: "6–9 AM",
    icon: Sun,
    chipClass: "bg-yellow-400 text-yellow-950 border-yellow-700",
    outlineClass: "border-slate-300 bg-white text-slate-900",
    iconClass: "text-yellow-600",
  },
  afternoon: {
    id: "afternoon",
    label: "Afternoon",
    labelTa: "மதியம்",
    window: "After lunch",
    windowTa: "மதிய உணவுக்குப் பிறகு",
    timeHint: "12–3 PM",
    icon: Leaf,
    chipClass: "bg-green-500 text-green-950 border-green-700",
    outlineClass: "border-slate-300 bg-white text-slate-900",
    iconClass: "text-green-700",
  },
  night: {
    id: "night",
    label: "Night",
    labelTa: "இரவு",
    window: "After dinner",
    windowTa: "இரவு உணவுக்குப் பிறகு",
    timeHint: "8–10 PM",
    icon: Moon,
    chipClass: "bg-blue-500 text-white border-blue-700",
    outlineClass: "border-slate-300 bg-white text-slate-900",
    iconClass: "text-blue-700",
  },
};
