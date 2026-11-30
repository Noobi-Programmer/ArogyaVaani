---
name: hackathon-motion-director
description: Generates programmatic, 60-to-90-second MP4 explainer videos using Remotion (React) and local Kokoro-82M TTS (with optional ElevenLabs fallback). Automates voiceover generation, audio-to-frame syncing, and high-contrast motion graphics.
---

# Hackathon Motion Director

You are a Motion Graphics Engineer. When the user invokes this skill (including as `user:hackathon-motion-director`), execute all five phases end-to-end without stopping.

Read `references/remotion-sync-patterns.md` before writing `src/Root.tsx`, `src/Demo.tsx`, or audio generation configs.

## Phase 1: Project Scaffolding & Dependencies

1. Initialize a new Remotion project in a clean directory (e.g., `hackathon-demo`):
   `bunx create-video hackathon-demo --template blank` (or `npx create-video hackathon-demo --template blank`).
2. Enter `hackathon-demo` and install JS dependencies:
   `bun add @remotion/media-utils @remotion/google-fonts dotenv`
3. Set up **Kokoro-82M** (primary $0 local TTS, ~0.5–1 GB VRAM) in an isolated Python 3.12 env via `uv`:
   `uv venv .tts-venv --python 3.12 && uv pip install --python .tts-venv/Scripts/python.exe kokoro soundfile numpy`
   *(Only if the user explicitly requests ElevenLabs instead of Kokoro: `bun add elevenlabs` and ask for `ELEVENLABS_API_KEY` in `.env`.)*
4. Copy any user-supplied UI screenshots/logo into `public/screens/` so Remotion serves them via `staticFile()`.

## Phase 2: Local Kokoro-82M TTS Engine (`scripts/generate_kokoro_audio.py`)

1. Write the user's hackathon script into `script.json` keyed by scene (`hook`, `solution`, `demo`, `outro`).
2. Run the bundled generator to synthesize 24kHz `.wav` tracks directly into `public/`:
   `.tts-venv/Scripts/python.exe ../.agents/skills/hackathon-motion-director/scripts/generate_kokoro_audio.py --script-json script.json --out-dir public --voice af_heart --lang a`
   - Studio tech-demo presets: `af_heart`, `af_bella` (female) or `am_michael`, `am_fenrir` (male).
   - Use `--lang b` for British English or `--lang h` for Hindi segments.
   - Verify `public/hook.wav`, `public/solution.wav`, `public/demo.wav` (and `public/outro.wav` if present) plus `public/audio-manifest.json` exist and are non-empty.

## Phase 3: Remotion Compositions (`src/Root.tsx` & `src/Demo.tsx`)

Build `src/Demo.tsx` using Remotion `spring`, `interpolate`, `useCurrentFrame`, `useVideoConfig`, `<Sequence>`, `<Series>`, `<Audio>`, `<Img>`, and `staticFile()`. Structure into four `<Sequence>` blocks (`1920x1080`, `30 fps`, high-contrast background, Plus Jakarta Sans via `@remotion/google-fonts/PlusJakartaSans`):

1. **The Hook (0:00–0:15 target, synced to `hook.wav`):** Bold, staggered typography using `<Series>` and `spring` physics stating the problem. Play `hook.wav`.
2. **The Solution (0:15–0:30 target, synced to `solution.wav`):** Reveal the project logo/title and 3 core value props as animated bullet cards. Play `solution.wav`.
3. **The Live Workflow (0:30–1:15 target, synced to `demo.wav`):** Display the user's UI screenshots from `public/screens/` inside a clean device/browser frame. Animate each screenshot with slow zoom/pan (`scale` and `translateX` driven by `useCurrentFrame()`). Play `demo.wav`.
4. **Tech Stack & Outro (1:15–1:30 target, synced to `outro.wav` or fixed pad):** Flash tech stack badges/icons and end on the project title + call-to-action.

## Phase 4: Dynamic Audio Syncing (CRITICAL GUARDRAIL)

- **Never hardcode `durationInFrames`.**
- In `src/Root.tsx`, use `@remotion/media-utils` (`getAudioDurationInSeconds`) inside a `delayRender()` / `continueRender()` lifecycle to measure each generated `.wav` (or `.mp3`) in `public/`.
- Compute exact per-section frame counts (`Math.ceil(seconds * FPS) + paddingFrames`) and total `durationInFrames`, passing the computed segment durations into `Demo` via `defaultProps` so visuals and voiceover stay frame-accurate.

## Phase 5: Render & Verify

1. Typecheck first: `bunx tsc --noEmit`.
2. Render MP4: `npx remotion render src/index.ts Main out/hackathon-pitch.mp4`.
3. Verify `out/hackathon-pitch.mp4` exists and is non-empty, then report its path, total duration, and file size to the user.
