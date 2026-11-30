# Remotion Sync & Kokoro-82M / ElevenLabs Reference

## 1. Primary Engine: Kokoro-82M (Local, $0, ~0.5–1 GB VRAM)

- Generator script: `.agents/skills/hackathon-motion-director/scripts/generate_kokoro_audio.py`
- Voice presets:
  - Female: `af_heart` (warm, energetic), `af_bella` (crisp, clear)
  - Male: `am_michael` (confident, grounded), `am_fenrir` (bold)
- Language codes: `'a'` (US English), `'b'` (UK English), `'h'` (Hindi).
- System note on Windows: `kokoro` uses `misaki` / `espeak-ng` for OOD English phonemization; if `espeak-ng` is absent and OOD words fail, install `espeak-ng` or normalize technical acronyms phonetically in `script.json` (e.g., `"Arogya Vaani"`).
- Note on voice cloning: Kokoro-82M uses 54 fixed voices (or blended voice tensors). If the user explicitly asks to clone their own recorded voice sample, swap Phase 2 to **Chatterbox** (~3–4 GB VRAM) or **Qwen3-TTS** (~4–6 GB VRAM).

## 2. Optional Fallback: ElevenLabs REST (`src/generate-audio.ts`)

- Only use if the user provides `ELEVENLABS_API_KEY` and requests ElevenLabs.
- Standard voices: `Rachel` (`21m00Tcm4TlvDq8ikWAM`), `Adam` (`pNInz6obpgDQGcFmaJgB`).
- Call `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}` with `AbortController` (`15000ms`), write `public/${segment}.mp3`, and reference `.mp3` instead of `.wav` in `Root.tsx` and `Demo.tsx`.

## 3. Dynamic `delayRender` + `getAudioDurationInSeconds` (`src/Root.tsx`)

```tsx
import React, { useEffect, useState } from "react";
import { Composition, cancelRender, continueRender, delayRender, staticFile } from "remotion";
import { getAudioDurationInSeconds } from "@remotion/media-utils";
import { Demo, DemoProps } from "./Demo";

const FPS = 30;
const PAD = 15; // 0.5s breathing room between sections

export const RemotionRoot: React.FC = () => {
  const [handle] = useState(() => delayRender("Measuring voiceover durations"));
  const [durations, setDurations] = useState<DemoProps["durations"] | null>(null);

  useEffect(() => {
    Promise.all([
      getAudioDurationInSeconds(staticFile("hook.wav")),
      getAudioDurationInSeconds(staticFile("solution.wav")),
      getAudioDurationInSeconds(staticFile("demo.wav")),
    ])
      .then(([hookSec, solutionSec, demoSec]) => {
        setDurations({
          hook: Math.ceil(hookSec * FPS) + PAD,
          solution: Math.ceil(solutionSec * FPS) + PAD,
          demo: Math.ceil(demoSec * FPS) + PAD,
          outro: 10 * FPS, // or measure outro.wav if generated
        });
        continueRender(handle);
      })
      .catch((err) => cancelRender(err));
  }, [handle]);

  if (!durations) return null;
  const totalFrames = durations.hook + durations.solution + durations.demo + durations.outro;

  return (
    <Composition
      id="Main"
      component={Demo}
      durationInFrames={totalFrames}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={{ durations, screens: [] }}
    />
  );
};
```

## 4. Remotion Motion & Asset Guardrails

- **Always use `<Img>` from `remotion`** (never raw `<img>`) with `staticFile("screens/...")` so Chromium waits for image decoding before capturing frames.
- **Always use `<Audio src={staticFile("...")} />`** inside each `<Sequence>` so audio starts cleanly at that sequence's offset.
- **Screenshot Ken Burns Motion (Phase 3.3):**
  Divide `durations.demo` evenly across `screens.length`. Inside each screen slice, compute:
  - `scale = interpolate(localFrame, [0, sliceFrames], [1.0, 1.08], { extrapolateRight: "clamp" })`
  - `translateX = interpolate(localFrame, [0, sliceFrames], [16, -16], { extrapolateRight: "clamp" })`
  - For portrait mobile screenshots (e.g. `390x844`), render inside a centered rounded phone bezel (`aspect-[9/19]`, `object-contain` or `object-cover`) with a side-by-side caption card on the `1920x1080` canvas so nothing gets cropped.
- **Typography:** Load Plus Jakarta Sans once at module scope in `Demo.tsx`:
  `import { loadFont } from "@remotion/google-fonts/PlusJakartaSans"; const { fontFamily } = loadFont();`
