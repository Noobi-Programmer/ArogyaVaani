---
name: accessible-clinical-ui
description: Builds the 4 connected mobile-first screens of ArogyaVaani with WCAG AAA contrast, large visual medicine markers, and Nurse Proxy Mode. Use when creating or styling React components and pages.
---

# Accessible Clinical UI Design System (`src/components/screens/*`)

## Anti-Slop & Accessibility Mandates
- **No Generic SaaS Slop:** Zero purple/neon gradients, zero tiny badges, zero text inputs required for patients. Use a warm clinical palette (`#FAF9F6` off-white background, `#0F172A` high-contrast slate ink, `#0D9488` clinical teal primary action, `#DC2626` urgent red alert).
- **Elderly-First Ergonomics:**
  - Minimum body font size: `18px` (`text-lg`) on patient views.
  - Minimum interactive touch target: `56px` height (`min-h-14`) with generous `16px` spacing.
  - Mobile-first container (`max-w-md mx-auto` on patient screens; responsive split view for Doctor Cabin).

## Four Connected Screens (Shared Session Context)
1. **Screen 1: Waiting Room Intake (`WaitingRoomScreen.tsx`)**
   - Top segmented switch: **Patient Mode** vs. **Nurse Proxy Mode** (Nurse Mode adds quick vitals/mobility tags and patient-consent confirmation).
   - Single `72px`-tall **Hold / Tap to Speak** mic button with live waveform + **"Load Tamil/Hinglish Sample"** quick-demo pill.
   - Displays spoken confirmation card in native script + English preview.
2. **Screen 2: Live Cabin Bridge (`CabinBridgeScreen.tsx`)**
   - Doctor panel: 10-second structured clinical brief with expandable **Source Quote Evidence** under every bullet, plus quick-tap clinical questions (*"Any ankle swelling?"*, *"Trouble breathing lying flat?"*) or free text/voice input.
   - Patient panel: Plays warm female Indic audio automatically and displays large native-script question card + reply mic.
3. **Screen 3: Doctor Prescription & Visual Markers (`PrescriptionMarkerScreen.tsx`)**
   - One-tap presets for medicine, dose (`1-0-1`, `1-0-0`, `0-0-1`), and food timing (`Before Food` / `After Food`).
   - Renders bold **Visual Strip Sticker Badges**: **Yellow Sun** (Morning), **Green Leaf** (Afternoon), **Blue Moon** (Night) with large SVG icons so nurses/pharmacists can tag blister packs immediately.
4. **Screen 4: Home Voice Companion & Recovery Loop (`HomeCompanionScreen.tsx`)**
   - Large visual marker cards with one-tap **"Hear Instructions"** speaker buttons.
   - Two voice actions: **"Ask About My Medicine"** (purpose & side effects) and **"Daily Health Check-In"**.
   - Live Doctor Tracking Drawer showing patient status (`Active -> Red-Flag Alert -> Cleared`) and instant red alert banner on adverse symptoms.
