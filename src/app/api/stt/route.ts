import { NextResponse } from 'next/server';
import { transcribeWithSarvam } from '@/lib/sarvam';

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB safety cap

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const formData = await request.formData();
    const audioEntry = formData.get('file');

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

    const result = await transcribeWithSarvam(audioEntry, filename);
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
