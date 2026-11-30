---
name: ppt-creator
description: Creates presentation decks (investor pitch decks, executive reports, live keynotes, and editorial storytelling) as interactive 16:9 HTML previews and editable native PPTX files. Use when asked to create a presentation, pitch deck, slides, keynote, thesis defense, or turn a document/report into a deck.
---

# PPT Creator Skill

Synthesizes presentation thinking (pacing, narrative arc, audience readability) with structured Bento Grid planning and dual HTML + editable PPTX delivery.

## 1. Choose Presentation Mode First

| Mode | Audience & Reading Speed | Text Budget | Narrative Structure |
|------|--------------------------|-------------|---------------------|
| `pitch-deck` | Async investors (30–60s/slide, forwardable) | 40–70 words/slide; metrics in text for AI screening | Sequoia/YC 10–12 slides; traction-first if strong |
| `live-keynote` | Live audience (3s glance; speaker adds context) | <= 25 words/slide; bold statement headlines | Hook -> Tension -> Insight -> Proof -> Action |
| `executive-report` | Decision-makers (scanned + forwarded) | 35–65 words/slide; KPIs + tables/charts | Pyramid Principle: Conclusion first -> Evidence -> Next steps |
| `editorial-story` | Readers/workshops (visual rhythm) | 20–50 words/slide; alternating hero & data slides | Hook -> Tension -> Evidence -> Resolution -> Empowerment |

## 2. Six-Step Pipeline

1. **Clarify Context:** Confirm presentation mode, target audience, slide count (`10–12` ideal for pitch; `<= 15` default), visual preset, and delivery needs (`preview.html` + `presentation.pptx`).
2. **Ground Content & Data:** Extract facts from workspace files or research via `google-ai-search` (`udm=50`). Never fabricate metrics or TAM math.
3. **Outline Narrative Arc:** Draft conclusion-first section flow. Separate **information slides** (KPIs, charts, comparisons) from **storytelling slides** (single focal claim, quotes) to control pacing.
4. **Lock Slide Plan (`planning.json`):** Read `references/frameworks-and-modes.md` and `references/bento-and-styles.md`. Assign each slide a statement headline (not a topic label), `layout_hint`, and typed `cards[]`.
5. **Apply Design Tokens & Visuals:** Use a preset (`dark_tech`, `executive_light`, `minimal_contrast`, `mocha_editorial`, `vibrant_accent`) or custom `style.json`. Source optional CC0 icons/imagery via `media-asset-harvester` (`iconify`, `openverse`).
6. **Validate, Build & QA:** Run `scripts/build_deck.py`:
   - `python .agents/skills/ppt-creator/scripts/build_deck.py validate --plan <planning.json> --strict`
   - `python .agents/skills/ppt-creator/scripts/build_deck.py build --plan <planning.json> --preset dark_tech --out ppt-output/`
   - `python .agents/skills/ppt-creator/scripts/build_deck.py qa --html ppt-output/preview.html`

## 3. Non-Negotiable Quality Rules

- **Statement Headlines:** Use claims with proof (`"1,000+ Customers, $10M ARR, 10% MoM"`), never bare topic labels (`"Traction"`).
- **One Core Message per Slide:** Every slide must pass the standalone "Forwardable Test" (`pitch-deck` / `executive-report`) or 3-second glance test (`live-keynote`).
- **No Layout Repetition:** Never assign the exact same `layout_hint` to consecutive content slides.
- **Data Backing:** In `pitch-deck` and `executive-report` modes, `>= 60%` of content slides must include quantitative `metric`, `chart`, or `comparison` cards.
- **Repair Order:** Fix issues in strict order: **(1) Content & Data Gaps -> (2) Layout & Density Balance -> (3) Typography & Visual Polish**. Never hide thin content behind decorative CSS.
- **Zero-Cost Assets:** Use native SVG charts, pure CSS/HTML layouts, `python-pptx` native shapes, and free CC0 assets only.
