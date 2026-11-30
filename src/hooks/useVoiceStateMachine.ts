'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SttClarificationChoice } from '@/lib/sarvam';
import { convertToWav } from '@/lib/api-client';
import { createPreferredMediaRecorder } from '@/lib/audioRecorder';
import type { SupportedLang, VoiceMachineState } from '@/types/clinical';

const MAX_RECORDING_SECONDS = 25;

export interface VoiceSttPayload {
  readonly transcript: string;
  readonly languageCode: SupportedLang;
  readonly languageProbability: number | null;
  readonly needsClarification: boolean;
  readonly clarificationReason: 'low_confidence' | 'ambiguous_marker' | null;
  readonly clarificationPromptNative: string | null;
  readonly clarificationChoices: readonly SttClarificationChoice[] | null;
}

export interface UseVoiceStateMachineReturn {
  readonly state: VoiceMachineState;
  readonly secondsRemaining: number;
  readonly failureCount: number;
  readonly errorMessage: string | null;
  readonly clarificationPrompt: string | null;
  readonly clarificationChoices: readonly SttClarificationChoice[] | null;
  readonly startRecording: (onTranscript: (payload: VoiceSttPayload) => Promise<void> | void) => Promise<void>;
  readonly stopRecording: () => void;
  readonly speakNative: (text: string, lang: SupportedLang) => Promise<void>;
  readonly enterFallbackTapMode: () => void;
  readonly resetToIdle: () => void;
}

export function useVoiceStateMachine(): UseVoiceStateMachineReturn {
  const [state, setState] = useState<VoiceMachineState>('idle');
  const [secondsRemaining, setSecondsRemaining] = useState<number>(MAX_RECORDING_SECONDS);
  const [failureCount, setFailureCount] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clarificationPrompt, setClarificationPrompt] = useState<string | null>(null);
  const [clarificationChoices, setClarificationChoices] = useState<
    readonly SttClarificationChoice[] | null
  >(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  const clearRecordingTimersAndStream = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearRecordingTimersAndStream();
      if (audioElementRef.current) {
        audioElementRef.current.pause();
        audioElementRef.current = null;
      }
    };
  }, [clearRecordingTimersAndStream]);

  const recordFailureAndMaybeFallback = useCallback((message: string) => {
    setErrorMessage(message);
    setFailureCount((prev) => {
      const next = prev + 1;
      if (next >= 2) {
        setState('fallback_tap_mode');
      } else {
        setState('error');
      }
      return next;
    });
  }, []);

  const speakWithBrowserFallback = useCallback((text: string, lang: SupportedLang) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setState('idle');
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.92;
      utterance.onend = () => setState('idle');
      utterance.onerror = () => setState('idle');
      window.speechSynthesis.speak(utterance);
    } catch {
      setState('idle');
    }
  }, []);

  const speakNative = useCallback(
    async (text: string, lang: SupportedLang): Promise<void> => {
      if (!text.trim()) {
        return;
      }

      setState('speaking');
      setErrorMessage(null);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, targetLanguageCode: lang }),
        });

        if (!res.ok) {
          speakWithBrowserFallback(text, lang);
          return;
        }

        const data = (await res.json()) as {
          fallbackToBrowserTts?: boolean;
          audioBase64?: string | null;
          mimeType?: string;
        };

        if (data.fallbackToBrowserTts || !data.audioBase64) {
          speakWithBrowserFallback(text, lang);
          return;
        }

        const audio = new Audio(
          `data:${data.mimeType ?? 'audio/mpeg'};base64,${data.audioBase64}`
        );
        audioElementRef.current = audio;
        audio.onended = () => setState('idle');
        audio.onerror = () => speakWithBrowserFallback(text, lang);
        await audio.play();
      } catch {
        speakWithBrowserFallback(text, lang);
      }
    },
    [speakWithBrowserFallback]
  );

  const stopRecording = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startRecording = useCallback(
    async (
      onTranscript: (payload: VoiceSttPayload) => Promise<void> | void
    ): Promise<void> => {
      setErrorMessage(null);
      setClarificationPrompt(null);
      setClarificationChoices(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        recordFailureAndMaybeFallback(
          'Microphone is unavailable in this browser. Switched to tap mode.'
        );
        setState('fallback_tap_mode');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        chunksRef.current = [];

        const recorder = createPreferredMediaRecorder(stream);

        mediaRecorderRef.current = recorder;
        setSecondsRemaining(MAX_RECORDING_SECONDS);
        setState('recording');

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = async () => {
          clearRecordingTimersAndStream();
          const audioBlob = new Blob(chunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });

          if (audioBlob.size === 0) {
            recordFailureAndMaybeFallback(
              'No audio captured. Please hold the mic button and speak clearly.'
            );
            return;
          }

          setState('transcribing');
          try {
            let uploadBlob: Blob = audioBlob;
            let uploadName = 'patient-voice.wav';
            const baseType = (audioBlob.type || '').split(';')[0]?.trim() ?? '';
            if (baseType !== 'audio/wav') {
              try {
                uploadBlob = await convertToWav(audioBlob);
              } catch {
                uploadBlob = new Blob([audioBlob], {
                  type: baseType || 'audio/mp4',
                });
                uploadName = baseType.includes('ogg')
                  ? 'patient-voice.ogg'
                  : baseType.includes('webm')
                    ? 'patient-voice.webm'
                    : 'patient-voice.mp4';
              }
            }

            const formData = new FormData();
            formData.append('file', uploadBlob, uploadName);

            const response = await fetch('/api/stt', {
              method: 'POST',
              body: formData,
            });

            if (!response.ok) {
              recordFailureAndMaybeFallback(
                'Speech service temporarily unavailable.'
              );
              return;
            }

            const payload = (await response.json()) as VoiceSttPayload;
            if (payload.needsClarification) {
              setClarificationPrompt(payload.clarificationPromptNative);
              setClarificationChoices(payload.clarificationChoices);
              setState('low_confidence_confirm');
              if (payload.clarificationPromptNative) {
                await speakNative(
                  payload.clarificationPromptNative,
                  payload.languageCode
                );
                setState('low_confidence_confirm');
              }
              return;
            }

            setFailureCount(0);
            setState('processing_clinical');
            await onTranscript(payload);
            setState((current) =>
              current === 'processing_clinical' ? 'idle' : current
            );
          } catch {
            recordFailureAndMaybeFallback(
              'Network drop during transcription. Please try again or use tap mode.'
            );
          }
        };

        recorder.start();

        let remaining = MAX_RECORDING_SECONDS;
        countdownTimerRef.current = setInterval(() => {
          remaining -= 1;
          setSecondsRemaining(Math.max(0, remaining));
          if (remaining <= 0) {
            stopRecording();
          }
        }, 1000);
      } catch {
        clearRecordingTimersAndStream();
        recordFailureAndMaybeFallback(
          'Microphone permission denied or blocked. Use Tap Mode below.'
        );
      }
    },
    [
      clearRecordingTimersAndStream,
      recordFailureAndMaybeFallback,
      speakNative,
      stopRecording,
    ]
  );

  const enterFallbackTapMode = useCallback(() => {
    clearRecordingTimersAndStream();
    setState('fallback_tap_mode');
  }, [clearRecordingTimersAndStream]);

  const resetToIdle = useCallback(() => {
    clearRecordingTimersAndStream();
    setErrorMessage(null);
    setClarificationPrompt(null);
    setClarificationChoices(null);
    setState('idle');
  }, [clearRecordingTimersAndStream]);

  return {
    state,
    secondsRemaining,
    failureCount,
    errorMessage,
    clarificationPrompt,
    clarificationChoices,
    startRecording,
    stopRecording,
    speakNative,
    enterFallbackTapMode,
    resetToIdle,
  };
}
