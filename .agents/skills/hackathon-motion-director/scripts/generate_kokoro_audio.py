#!/usr/bin/env python3
"""Generate per-scene 24kHz WAV voiceovers using local Kokoro-82M TTS."""

import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline

SAMPLE_RATE = 24000


def synthesize_segment(pipeline: KPipeline, text: str, voice: str, speed: float) -> np.ndarray:
    """Synthesize a full scene script into a single mono float32 waveform."""
    chunks = [
        np.asarray(audio, dtype=np.float32)
        for _, _, audio in pipeline(text.strip(), voice=voice, speed=speed)
        if audio is not None and len(audio) > 0
    ]
    if not chunks:
        raise RuntimeError(f"Kokoro produced no audio for text: {text[:60]!r}")
    return np.concatenate(chunks, axis=0)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Remotion scene WAVs via Kokoro-82M.")
    parser.add_argument("--script-json", required=True, help="JSON file mapping segment names to narration text.")
    parser.add_argument("--out-dir", default="public", help="Output directory for WAV files (default: public).")
    parser.add_argument("--voice", default="af_heart", help="Kokoro voice ID (e.g. af_heart, af_bella, am_michael, am_fenrir).")
    parser.add_argument("--lang", default="a", help="Kokoro lang_code: a=US En, b=UK En, h=Hindi, etc.")
    parser.add_argument("--speed", type=float, default=1.0, help="Speech speed multiplier (default: 1.0).")
    args = parser.parse_args()

    segments: dict[str, str] = json.loads(Path(args.script_json).read_text(encoding="utf-8"))
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    pipeline = KPipeline(lang_code=args.lang)
    durations: dict[str, float] = {}

    for name, text in segments.items():
        if not text.strip():
            continue
        waveform = synthesize_segment(pipeline, text, args.voice, args.speed)
        wav_path = out_dir / f"{name}.wav"
        sf.write(wav_path, waveform, SAMPLE_RATE)
        durations[name] = round(len(waveform) / SAMPLE_RATE, 3)
        print(f"Wrote {wav_path} ({durations[name]}s)")

    manifest_path = out_dir / "audio-manifest.json"
    manifest_path.write_text(json.dumps(durations, indent=2), encoding="utf-8")
    print(f"Saved manifest: {manifest_path}")


if __name__ == "__main__":
    main()
