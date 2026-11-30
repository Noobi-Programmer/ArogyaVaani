import {
  STRIP_MARKER_META,
  type FoodTiming,
  type PrescriptionItem,
  type StripMarker,
  type SupportedLang,
} from '@/types/clinical';

export type StickerPrintFormat = 'a4' | 'thermal';

export interface StickerLocaleLabels {
  readonly sheetTitle: string;
  readonly beforeFood: string;
  readonly afterFood: string;
  readonly markers: Record<StripMarker, string>;
  readonly timeHint: Record<StripMarker, string>;
}

export const STICKER_LOCALE_LABELS: Record<SupportedLang, StickerLocaleLabels> = {
  'ta-IN': {
    sheetTitle: 'மருந்து அட்டை ஸ்டிக்கர் தாள்',
    beforeFood: 'உணவுக்கு முன்',
    afterFood: 'உணவுக்குப் பின்',
    markers: {
      yellow_sun: 'மஞ்சள் சூரியன் (காலை)',
      green_leaf: 'பச்சை இலை (மதியம்)',
      blue_moon: 'நீல நிலா (இரவு)',
    },
    timeHint: {
      yellow_sun: 'Morning / காலை',
      green_leaf: 'Afternoon / மதியம்',
      blue_moon: 'Night / இரவு',
    },
  },
  'hi-IN': {
    sheetTitle: 'दवाई स्ट्रिप स्टिकर शीट',
    beforeFood: 'खाने से पहले',
    afterFood: 'खाने के बाद',
    markers: {
      yellow_sun: 'पीला सूरज (सुबह)',
      green_leaf: 'हरा पत्ता (दोपहर)',
      blue_moon: 'नीला चाँद (रात)',
    },
    timeHint: {
      yellow_sun: 'Morning / सुबह',
      green_leaf: 'Afternoon / दोपहर',
      blue_moon: 'Night / रात',
    },
  },
  'kn-IN': {
    sheetTitle: 'ಔಷಧಿ ಸ್ಟ್ರಿಪ್ ಸ್ಟಿಕರ್ ಹಾಳೆ',
    beforeFood: 'ಊಟಕ್ಕೆ ಮೊದಲು',
    afterFood: 'ಊಟದ ನಂತರ',
    markers: {
      yellow_sun: 'ಹಳದಿ ಸೂರ್ಯ (ಬೆಳಿಗ್ಗೆ)',
      green_leaf: 'ಹಸಿರು ಎಲೆ (ಮಧ್ಯಾಹ್ನ)',
      blue_moon: 'ನೀಲಿ ಚಂದ್ರ (ರಾತ್ರಿ)',
    },
    timeHint: {
      yellow_sun: 'Morning / ಬೆಳಿಗ್ಗೆ',
      green_leaf: 'Afternoon / ಮಧ್ಯಾಹ್ನ',
      blue_moon: 'Night / ರಾತ್ರಿ',
    },
  },
  'en-IN': {
    sheetTitle: 'Blister-Pack Sticker Sheet',
    beforeFood: 'Before Food',
    afterFood: 'After Food',
    markers: {
      yellow_sun: 'Yellow Sun (Morning)',
      green_leaf: 'Green Leaf (Afternoon)',
      blue_moon: 'Blue Moon (Night)',
    },
    timeHint: {
      yellow_sun: '6–9 AM',
      green_leaf: '12–3 PM',
      blue_moon: '8–10 PM',
    },
  },
};

export interface FlattenedSticker {
  readonly key: string;
  readonly rx: PrescriptionItem;
  readonly marker: StripMarker;
}

export function flattenPrescriptionsToStickers(
  prescriptions: readonly PrescriptionItem[]
): FlattenedSticker[] {
  const result: FlattenedSticker[] = [];
  for (const rx of prescriptions) {
    const markers = rx.markers && rx.markers.length > 0 ? rx.markers : [rx.marker];
    for (const marker of markers) {
      result.push({
        key: `${rx.id}-${marker}`,
        rx,
        marker,
      });
    }
  }
  return result;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function markerSvgIcon(marker: StripMarker): string {
  if (marker === 'yellow_sun') {
    return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
  }
  if (marker === 'green_leaf') {
    return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`;
  }
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
}

function timingLabel(timing: FoodTiming, locale: StickerLocaleLabels): string {
  const en = timing === 'after_food' ? 'After Food' : 'Before Food';
  const nat = timing === 'after_food' ? locale.afterFood : locale.beforeFood;
  return en === nat ? en : `${nat} · ${en}`;
}

export interface BuildStickerSheetOptions {
  readonly patientName: string;
  readonly patientAge?: number;
  readonly languageCode: SupportedLang;
  readonly prescriptions: readonly PrescriptionItem[];
  readonly format: StickerPrintFormat;
}

export function buildPrintableStickerSheetHtml(
  options: BuildStickerSheetOptions
): string {
  const { patientName, patientAge, languageCode, prescriptions, format } = options;
  const locale = STICKER_LOCALE_LABELS[languageCode];
  const stickers = flattenPrescriptionsToStickers(prescriptions);
  const dateStr = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const safePatient = `${escapeHtml(patientName)}${patientAge ? `, ${patientAge}` : ''}`;

  const stickerCardsHtml = stickers
    .map(({ rx, marker }) => {
      const meta = STRIP_MARKER_META[marker];
      const headerClass =
        marker === 'yellow_sun'
          ? 'hdr-sun'
          : marker === 'green_leaf'
            ? 'hdr-leaf'
            : 'hdr-moon';

      return `
        <article class="sticker ${format === 'thermal' ? 'sticker--thermal' : ''}">
          <div class="sticker-hdr ${headerClass}">
            ${markerSvgIcon(marker)}
            <div class="hdr-text">
              <div class="hdr-native">${escapeHtml(locale.markers[marker])}</div>
              <div class="hdr-en">${escapeHtml(meta.label)} · ${escapeHtml(locale.timeHint[marker])}</div>
            </div>
          </div>
          <div class="sticker-body">
            <div class="drug-name">${escapeHtml(rx.drugName)}</div>
            <div class="meta-row">
              <span class="dose-pill">${escapeHtml(rx.dosagePattern)}</span>
              <span class="timing-text">${escapeHtml(timingLabel(rx.foodTiming, locale))}</span>
            </div>
            <p class="purpose">${escapeHtml(rx.purposeSimple)}</p>
            <div class="cut-line">
              <span>${escapeHtml(patientName)}</span>
              <span>&#9986; Attach to blister strip</span>
            </div>
          </div>
        </article>`;
    })
    .join('\n');

  const pageCss =
    format === 'thermal'
      ? `@page { size: 58mm auto; margin: 2mm; }`
      : `@page { size: A4 portrait; margin: 10mm; }`;

  const gridCss =
    format === 'thermal'
      ? `.grid { display: flex; flex-direction: column; gap: 6px; width: 54mm; margin: 0 auto; }`
      : `.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }`;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(languageCode)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ArogyaVaani Blister Stickers — ${safePatient}</title>
  <style>
    ${pageCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Tamil", "Noto Sans Devanagari", "Noto Sans Kannada", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      padding: ${format === 'thermal' ? '4px' : '14px'};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      margin-bottom: 14px;
      border: 1.5px solid #cbd5e1;
      border-radius: 10px;
      background: #f8fafc;
    }
    .toolbar button {
      border: none;
      border-radius: 8px;
      background: #0f766e;
      color: #ffffff;
      font-weight: 800;
      font-size: 13px;
      padding: 8px 14px;
      cursor: pointer;
    }
    .sheet-hdr {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 8px;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 6px;
    }
    .sheet-title {
      font-size: ${format === 'thermal' ? '13px' : '18px'};
      font-weight: 900;
      color: #0f172a;
    }
    .sheet-sub {
      font-size: ${format === 'thermal' ? '10px' : '12px'};
      font-weight: 700;
      color: #475569;
    }
    ${gridCss}
    .sticker {
      border: 2px dashed #334155;
      border-radius: 10px;
      overflow: hidden;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sticker--thermal {
      margin-bottom: 4px;
    }
    .sticker-hdr {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-bottom: 2px solid #0f172a;
    }
    .hdr-sun { background: #fde047; color: #0f172a; }
    .hdr-leaf { background: #22c55e; color: #052e16; }
    .hdr-moon { background: #2563eb; color: #ffffff; }
    .hdr-text { min-width: 0; }
    .hdr-native { font-size: 12px; font-weight: 900; line-height: 1.2; }
    .hdr-en { font-size: 10px; font-weight: 700; opacity: 0.9; margin-top: 2px; }
    .sticker-body { padding: 8px 10px; }
    .drug-name { font-size: 14px; font-weight: 900; color: #0f172a; }
    .meta-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 5px;
    }
    .dose-pill {
      display: inline-block;
      border: 1.5px solid #0f172a;
      border-radius: 5px;
      padding: 1px 6px;
      font-size: 11px;
      font-weight: 900;
      background: #f1f5f9;
    }
    .timing-text { font-size: 11px; font-weight: 800; color: #115e59; }
    .purpose { font-size: 11px; font-weight: 600; color: #334155; margin-top: 5px; line-height: 1.3; }
    .cut-line {
      margin-top: 8px;
      padding-top: 5px;
      border-top: 1px dotted #94a3b8;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      font-weight: 700;
      color: #64748b;
    }
    .footer-note {
      margin-top: 12px;
      font-size: 10px;
      font-weight: 600;
      color: #475569;
    }
    @media print {
      .toolbar { display: none !important; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:12px;font-weight:700;">
      ArogyaVaani · ${format === 'thermal' ? '58mm Thermal Roll' : 'A4 3-Column Sheet'} (${stickers.length} stickers)
    </span>
    <button type="button" onclick="window.print()">Print / Save PDF</button>
  </div>

  <header class="sheet-hdr">
    <div>
      <div class="sheet-title">ArogyaVaani · ${escapeHtml(locale.sheetTitle)}</div>
      <div class="sheet-sub">${safePatient} · ${escapeHtml(languageCode)} · ${escapeHtml(dateStr)}</div>
    </div>
    <div class="sheet-sub">${stickers.length} blister label${stickers.length === 1 ? '' : 's'}</div>
  </header>

  <section class="grid">
    ${stickerCardsHtml}
  </section>

  <p class="footer-note">
    Clinician-confirmed dispensing aid only. Verify patient name and drug strip before attaching sticker. Never alter prescribed doses without clinician approval.
  </p>
</body>
</html>`;
}

export function openPrintableStickerWindow(
  options: BuildStickerSheetOptions
): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const html = buildPrintableStickerSheetHtml(options);
  const popup = window.open('', '_blank', 'noopener,noreferrer');
  if (!popup) {
    return false;
  }
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  setTimeout(() => {
    try {
      popup.print();
    } catch {
      // User can click Print button inside popup
    }
  }, 200);
  return true;
}

export function downloadPrintableStickerHtml(
  options: BuildStickerSheetOptions
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  const html = buildPrintableStickerSheetHtml(options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = options.patientName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'patient';

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `arogyavaani-stickers-${slug}-${options.format}.html`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
