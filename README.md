# ArogyaVaani (ஆரோக்யவாணி)

**Voice-first clinical companion for elderly and low-literacy Indian patients.**

## The Problem
Existing digital health tools rely on text forms or expensive smartwatches. In Tier-2/3 India, elderly patients rely on physical blister-pack colors and spoken vernacular to manage complex prescriptions.

## The ArogyaVaani Solution (Zero Typing, Zero Hardware)
1. **Waiting Room Intake:** 100% voice (Tamil/Hindi/Kannada) -> English clinical brief.
2. **Cabin Bridge:** Doctors speak English clinical questions -> massive native-script flashcards with audio playback.
3. **Rx Visual Markers:** Doctors tap visual markers (☀️ Sun, 🍃 Leaf, 🌙 Moon) mapped directly to pharmacist blister-pack stickers.
4. **Home Companion:** Voice-triggered Q&A and daily check-ins that automatically alert the clinic on red-flag side effects (e.g., dizziness).

## Hackathon Start Instructions (Docker)
This app starts without any secret keys and falls back gracefully to demo data if keys are omitted.
1. `cp .env.example .env` *(Optional: add your Sarvam and Gemini keys for live API testing)*
2. `docker compose up --build`
3. Open `http://localhost:3000`

*UI/UX Note: Designed with strict WCAG AAA contrast, massive 72px touch targets for elderly patients, and Lexend / Plus Jakarta Sans / Noto Sans Tamil typography for maximum reading fluency.*
