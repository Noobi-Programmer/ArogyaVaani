# Bento Grid Layouts, Style Presets & JSON Contracts

## A. `planning.json` Schema

Pass this file to `scripts/build_deck.py validate` and `scripts/build_deck.py build`.

```json
{
  "title": "Series A Pitch Deck",
  "mode": "pitch-deck",
  "author": "Acme AI",
  "animate": false,
  "slides": [
    {
      "id": 1,
      "section": "OPENING",
      "page_type": "cover",
      "layout_hint": "cover",
      "headline": "Acme AI Cuts Clinical Triage Time by 62%",
      "subheadline": "Multilingual voice intake for community clinics — Seed Deck, Nov 2026",
      "speaker_notes": "Open with clinic wait-time pain point.",
      "cards": [
        { "card_type": "metric", "title": "ARR", "value": "$1.8M", "detail": "+14% MoM across 42 clinics" }
      ]
    }
  ]
}
```

### Valid Enums
- `mode`: `"pitch-deck" | "live-keynote" | "executive-report" | "editorial-story"`
- `page_type`: `"cover" | "section" | "content" | "end"`
- `layout_hint`:
  - `"cover"` — Hero title, subtitle, optional traction badge/metrics (`>= 0` cards)
  - `"section"` — Section divider with eyebrow label + bold thesis (`>= 0` cards)
  - `"single-focus"` — One commanding focal card or statement (`1–2` cards)
  - `"symmetric-2col"` — Balanced 2-column grid (`2` or `4` cards)
  - `"asymmetric-split"` — 60/40 primary insight + supporting metrics/chart (`2–3` cards)
  - `"hero-top"` — Full-width top KPI/chart banner + 2–3 bottom cards (`3–4` cards)
  - `"three-column"` — 3 equal Bento pillars/steps (`3` cards)
  - `"comparison"` — Two-column `Before -> After` or `Us vs Legacy` (`2` cards)
  - `"timeline"` — Sequential horizontal milestones (`3–5` cards)
  - `"end"` — Closing Ask / CTA / contact summary (`1–3` cards)
- `card_type`: `"metric" | "chart" | "insight" | "quote" | "comparison" | "timeline" | "list"`
  - For `chart` cards, include `"chart": { "kind": "bar" | "line" | "donut", "labels": [...], "values": [...], "unit": "%" }`.
  - For `list` / `comparison` cards, include `"items": ["...", "..."]`.

## B. Curated Style Presets (`--preset <name>`)

| Preset ID | Mood & Best Mode | `--bg-primary` | `--bg-card` | `--text-primary` | `--accent-1` | `--accent-2` |
|-----------|-----------------|----------------|-----------|------------------|--------------|--------------|
| `dark_tech` | Pitch / AI / Product | `#070B14` | `#111827` | `#F8FAFC` | `#38BDF8` | `#818CF8` |
| `executive_light` | Board / Strategy | `#F8FAFC` | `#FFFFFF` | `#0F172A` | `#1D4ED8` | `#0F766E` |
| `minimal_contrast` | Keynote / Thesis | `#09090B` | `#18181B` | `#FAFAFA` | `#22D3EE` | `#F43F5E` |
| `mocha_editorial` | Editorial / Narrative | `#FBF8F3` | `#FFFFFF` | `#1C1917` | `#B45309` | `#0F766E` |
| `vibrant_accent` | Launch / Education | `#0F172A` | `#1E293B` | `#F8FAFC` | `#F59E0B` | `#10B981` |

Custom `style.json` files use those same keys: `bg_primary`, `bg_card`, `border_color`, `text_primary`, `text_secondary`, `accent_1`, `accent_2`, `font_sans`, `font_serif`.

## C. Typography & 1280x720 Canvas Rules

- **Canvas:** Exact `1280x720px` (`16:9` / `13.333" x 7.5"` PPTX), `overflow: hidden` per slide.
- **Scale:** Eyebrow `12px` uppercase (`0.12em` tracking), Headline `34–48px` (`-0.03em` tracking), KPI Value `40–52px` with `font-variant-numeric: tabular-nums`, Body `16–18px` (`1.45` line-height).
- **Safe Padding:** `48px` outer margin, `20px` grid gap, `24px` card padding.
