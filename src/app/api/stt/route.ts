import { NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/rateLimit';
import { transcribeWithSarvam } from '@/lib/sarvam';
import { SarvamSttModeSchema, type SarvamSttMode } from '@/types/clinical';

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB safety cap

export async function POST(request: Request): Promise<NextResponse> {
  const limited = enforceRateLimit(request, 'api-stt', 60, 60_000);
  if (limited) return limited;

  try {
    const formData = await request.formData();
    const audioEntry = formData.get('file');
    const rawMode = formData.get('mode');

    let mode: SarvamSttMode = 'codemix';
    if (rawMode !== null && rawMode !== '') {
      if (typeof rawMode !== 'string') {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: 'INVALID_STT_MODE',
              message: 'Form field "mode" must be a valid string.',
            },
          },
          { status: 400 }
        );
      }
      const parsedMode = SarvamSttModeSchema.safeParse(rawMode);
      if (!parsedMode.success) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: 'INVALID_STT_MODE',
              message:
                'Invalid STT mode. Expected transcribe, translate, verbatim, translit, or codemix.',
            },
          },
          { status: 400 }
        );
      }
      mode = parsedMode.data;
    }

    if (!(audioEntry instanceof Blob) || audioEntry.size === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'INVALID_AUDIO',
            message: 'A non-empty audio file is required in form field "file".',
          },
        },
        { status: 400 }
      );
    }

    if (audioEntry.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'AUDIO_TOO_LARGE',
            message: 'Audio exceeds 10 MB limit. Keep recordings under 25 seconds.',
          },
        },
        { status: 413 }
      );
    }

    const filename =
      audioEntry instanceof File && audioEntry.name
        ? audioEntry.name
        : 'recording.webm';

    const result = await transcribeWithSarvam(audioEntry, filename, mode);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Speech transcription failed.';
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'STT_UPSTREAM_ERROR',
          message,
        },
      },
      { status: 502 }
    );
  }
}
