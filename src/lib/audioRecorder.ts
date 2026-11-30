/**
 * Selects a browser-supported MediaRecorder MIME type that prioritizes formats
 * accepted directly by Sarvam STT (MP4/AAC or PCM) before falling back to WebM.
 */
const PREFERRED_MIME_TYPES: readonly string[] = [
  "audio/mp4",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/webm;codecs=pcm",
  "audio/ogg;codecs=opus",
  "audio/webm",
] as const;

export function createPreferredMediaRecorder(stream: MediaStream): MediaRecorder {
  if (typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function") {
    for (const mimeType of PREFERRED_MIME_TYPES) {
      if (MediaRecorder.isTypeSupported(mimeType)) {
        try {
          return new MediaRecorder(stream, { mimeType });
        } catch {
          // Try next candidate
        }
      }
    }
  }
  return new MediaRecorder(stream);
}
