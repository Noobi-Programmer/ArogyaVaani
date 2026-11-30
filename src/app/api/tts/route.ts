import { NextResponse } from 'next/server';
import { z } from 'zod';
import { enforceRateLimit } from '@/lib/rateLimit';
import { synthesizeWithSarvam } from '@/lib/sarvam';
import { SupportedLangSchema } from '@/types/clinical';

const TtsRequestSchema = z.object({
  text: z.string().trim().min(1).max(2500),
  targetLanguageCode: SupportedLangSchema,
});

export async function POST(request: Request): Promise<NextResponse> {
  const limited = enforceRateLimit(request, 'api-tts', 80, 60_000);
  if (limited) return limited;

  try {
    const body: unknown = await request.json();
    const parsed = TtsRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'INVALID_TTS_PAYLOAD',
            message: 'Provide non-empty text (<=2500 chars) and a valid targetLanguageCode.',
          },
        },
        { status: 400 }
      );
    }

    const result = await synthesizeWithSarvam(
      parsed.data.text,
      parsed.data.targetLanguageCode
    );
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Speech synthesis failed.';
    return NextResponse.json(
      {
        ok: true,
        fallbackToBrowserTts: true,
        requestId: null,
        audioBase64: null,
        mimeType: 'audio/mpeg',
        modelUsed: 'browser_fallback',
        warning: message,
      },
      { status: 200 }
    );
  }
}
