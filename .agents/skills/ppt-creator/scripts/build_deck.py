#!/usr/bin/env python3
"""Validate slide plans, build 16:9 interactive HTML previews + editable PPTX decks, and run Playwright QA."""

from __future__ import annotations

import argparse
import html
import json
import math
import sys
from pathlib import Path
from typing import Any

PRESETS: dict[str, dict[str, str]] = {
    "dark_tech": {
        "bg_primary": "#070B14",
        "bg_card": "#111827",
        "border_color": "#1E293B",
        "text_primary": "#F8FAFC",
        "text_secondary": "#94A3B8",
        "accent_1": "#38BDF8",
        "accent_2": "#818CF8",
        "font_sans": "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        "font_serif": "Georgia, 'Times New Roman', serif",
    },
    "executive_light": {
        "bg_primary": "#F8FAFC",
        "bg_card": "#FFFFFF",
        "border_color": "#E2E8F0",
        "text_primary": "#0F172A",
        "text_secondary": "#475569",
        "accent_1": "#1D4ED8",
        "accent_2": "#0F766E",
        "font_sans": "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        "font_serif": "Georgia, 'Times New Roman', serif",
    },
    "minimal_contrast": {
        "bg_primary": "#09090B",
        "bg_card": "#18181B",
        "border_color": "#27272A",
        "text_primary": "#FAFAFA",
        "text_secondary": "#A1A1AA",
        "accent_1": "#22D3EE",
        "accent_2": "#F43F5E",
        "font_sans": "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        "font_serif": "Georgia, 'Times New Roman', serif",
    },
    "mocha_editorial": {
        "bg_primary": "#FBF8F3",
        "bg_card": "#FFFFFF",
        "border_color": "#E7E5E4",
        "text_primary": "#1C1917",
        "text_secondary": "#57534E",
        "accent_1": "#B45309",
        "accent_2": "#0F766E",
        "font_sans": "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        "font_serif": "Georgia, 'Times New Roman', serif",
    },
    "vibrant_accent": {
        "bg_primary": "#0F172A",
        "bg_card": "#1E293B",
        "border_color": "#334155",
        "text_primary": "#F8FAFC",
        "text_secondary": "#CBD5E1",
        "accent_1": "#F59E0B",
        "accent_2": "#10B981",
        "font_sans": "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        "font_serif": "Georgia, 'Times New Roman', serif",
    },
}

VALID_MODES = {"pitch-deck", "live-keynote", "executive-report", "editorial-story"}
VALID_PAGE_TYPES = {"cover", "section", "content", "end"}
LAYOUT_CARD_MIN = {
    "cover": 0,
    "section": 0,
    "single-focus": 1,
    "symmetric-2col": 2,
    "asymmetric-split": 2,
    "hero-top": 3,
    "three-column": 3,
    "comparison": 2,
    "timeline": 3,
    "end": 1,
}
VALID_CARD_TYPES = {"metric", "chart", "insight", "quote", "comparison", "timeline", "list"}
GENERIC_TOPIC_LABELS = {
    "agenda",
    "background",
    "competition",
    "conclusion",
    "financials",
    "introduction",
    "market",
    "overview",
    "problem",
    "roadmap",
    "solution",
    "summary",
    "team",
    "the ask",
    "traction",
}


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def resolve_style(preset: str, style_path: Path | None) -> dict[str, str]:
    base = dict(PRESETS.get(preset, PRESETS["dark_tech"]))
    if style_path:
        custom = load_json(style_path)
        for k in base:
            if k in custom and isinstance(custom[k], str) and custom[k].strip():
                base[k] = custom[k].strip()
    return base


def count_slide_words(slide: dict[str, Any]) -> int:
    parts = [str(slide.get("headline", "")), str(slide.get("subheadline", ""))]
    for card in slide.get("cards", []):
        parts.extend(
            [
                str(card.get("title", "")),
                str(card.get("value", "")),
                str(card.get("detail", "")),
                " ".join(str(i) for i in card.get("items", [])),
            ]
        )
    return len(" ".join(parts).split())


def validate_plan(plan: dict[str, Any]) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    mode = plan.get("mode", "pitch-deck")
    if mode not in VALID_MODES:
        errors.append(f"Invalid mode '{mode}'. Expected one of {sorted(VALID_MODES)}.")

    slides = plan.get("slides")
    if not isinstance(slides, list) or len(slides) == 0:
        errors.append("Plan must include a non-empty 'slides' array.")
        return errors, warnings

    if mode == "pitch-deck" and len(slides) > 15:
        warnings.append(f"Pitch deck has {len(slides)} slides (recommended 10-15 max).")

    prev_content_layout: str | None = None
    content_slides = 0
    data_slides = 0
    max_words = 55 if mode == "live-keynote" else 95

    for idx, slide in enumerate(slides, start=1):
        sid = slide.get("id", idx)
        page_type = slide.get("page_type", "content")
        layout = slide.get("layout_hint", "single-focus")
        headline = str(slide.get("headline", "")).strip()
        cards = slide.get("cards", [])

        if page_type not in VALID_PAGE_TYPES:
            errors.append(f"Slide {sid}: invalid page_type '{page_type}'.")
        if layout not in LAYOUT_CARD_MIN:
            errors.append(f"Slide {sid}: invalid layout_hint '{layout}'.")
        if not headline:
            errors.append(f"Slide {sid}: missing headline.")
        elif page_type == "content" and headline.lower().strip(".:!") in GENERIC_TOPIC_LABELS:
            warnings.append(
                f"Slide {sid}: headline '{headline}' is a generic topic label; rewrite as an insight/metric claim."
            )

        if not isinstance(cards, list):
            errors.append(f"Slide {sid}: 'cards' must be an array.")
            continue

        min_cards = LAYOUT_CARD_MIN.get(layout, 1)
        if len(cards) < min_cards:
            errors.append(
                f"Slide {sid}: layout '{layout}' requires >= {min_cards} cards, got {len(cards)}."
            )

        for c_idx, card in enumerate(cards, start=1):
            ctype = card.get("card_type", "insight")
            if ctype not in VALID_CARD_TYPES:
                errors.append(f"Slide {sid} card {c_idx}: invalid card_type '{ctype}'.")
            if ctype == "chart":
                chart = card.get("chart")
                if not isinstance(chart, dict) or not chart.get("labels") or not chart.get("values"):
                    errors.append(f"Slide {sid} card {c_idx}: chart card needs chart.labels and chart.values.")
                elif len(chart["labels"]) != len(chart["values"]):
                    errors.append(f"Slide {sid} card {c_idx}: chart.labels and chart.values length mismatch.")

        words = count_slide_words(slide)
        if words > max_words:
            warnings.append(f"Slide {sid}: {words} words exceeds recommended {max_words}w budget for '{mode}'.")

        if page_type == "content":
            content_slides += 1
            if layout == prev_content_layout:
                warnings.append(f"Slide {sid}: repeats previous content layout '{layout}'.")
            prev_content_layout = layout
            if any(c.get("card_type") in {"metric", "chart", "comparison"} for c in cards):
                data_slides += 1

    if mode in {"pitch-deck", "executive-report"} and content_slides > 0:
        ratio = data_slides / content_slides
        if ratio < 0.6:
            warnings.append(
                f"Only {data_slides}/{content_slides} ({ratio:.0%}) content slides contain metric/chart/comparison cards; target >= 60%."
            )

    return errors, warnings


def esc(val: Any) -> str:
    return html.escape(str(val or ""), quote=True)


def render_svg_chart(chart: dict[str, Any], style: dict[str, str]) -> str:
    kind = chart.get("kind", "bar")
    labels = [str(x) for x in chart.get("labels", [])]
    values = [float(v) for v in chart.get("values", [])]
    unit = str(chart.get("unit", ""))
    if not values:
        return ""

    w, h = 440, 210
    acc1 = style["accent_1"]
    acc2 = style["accent_2"]
    txt = style["text_secondary"]
    txt_main = style["text_primary"]
    border = style["border_color"]

    if kind == "donut":
        total = sum(max(v, 0.0) for v in values) or 1.0
        cx, cy, r = 95, 105, 68
        circ = 2 * math.pi * r
        palette = [acc1, acc2, "#10B981", "#F59E0B", "#EC4899"]
        offset = 0.0
        segs = []
        legend = []
        for idx, (lbl, val) in enumerate(zip(labels, values)):
            pct = max(val, 0.0) / total
            dash = pct * circ
            color = palette[idx % len(palette)]
            segs.append(
                f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{color}" '
                f'stroke-width="24" stroke-dasharray="{dash:.2f} {circ:.2f}" '
                f'stroke-dashoffset="{-offset:.2f}" transform="rotate(-90 {cx} {cy})" />'
            )
            offset += dash
            ly = 45 + idx * 30
            legend.append(
                f'<rect x="200" y="{ly - 10}" width="12" height="12" rx="3" fill="{color}"/>'
                f'<text x="220" y="{ly}" fill="{txt_main}" font-size="13" font-weight="600">{esc(lbl)}</text>'
                f'<text x="430" y="{ly}" text-anchor="end" fill="{txt}" font-size="13">{val:g}{esc(unit)}</text>'
            )
        return (
            f'<svg viewBox="0 0 {w} {h}" class="chart-svg" role="img" aria-label="Donut chart">'
            f'{"".join(segs)}{"".join(legend)}</svg>'
        )

    max_val = max(max(values), 1.0)
    pad_l, pad_r, pad_t, pad_b = 20, 20, 24, 34
    plot_w = w - pad_l - pad_r
    plot_h = h - pad_t - pad_b

    if kind == "line":
        step = plot_w / max(len(values) - 1, 1)
        pts = []
        dots = []
        for idx, (lbl, val) in enumerate(zip(labels, values)):
            x = pad_l + idx * step
            y = pad_t + plot_h - (max(val, 0.0) / max_val) * plot_h
            pts.append(f"{x:.1f},{y:.1f}")
            dots.append(
                f'<circle cx="{x:.1f}" cy="{y:.1f}" r="5" fill="{acc1}"/>'
                f'<text x="{x:.1f}" y="{y - 10:.1f}" text-anchor="middle" fill="{txt_main}" font-size="12" font-weight="600">{val:g}{esc(unit)}</text>'
                f'<text x="{x:.1f}" y="{h - 10}" text-anchor="middle" fill="{txt}" font-size="11">{esc(lbl)}</text>'
            )
        area_pts = f"{pad_l},{pad_t + plot_h} {' '.join(pts)} {pad_l + (len(values) - 1) * step:.1f},{pad_t + plot_h}"
        return (
            f'<svg viewBox="0 0 {w} {h}" class="chart-svg" role="img" aria-label="Line chart">'
            f'<line x1="{pad_l}" y1="{pad_t + plot_h}" x2="{w - pad_r}" y2="{pad_t + plot_h}" stroke="{border}" stroke-width="1"/>'
            f'<polygon points="{area_pts}" fill="{acc1}" fill-opacity="0.14"/>'
            f'<polyline fill="none" stroke="{acc1}" stroke-width="3" points="{" ".join(pts)}"/>'
            f'{"".join(dots)}</svg>'
        )

    # Default: bar chart
    slot_w = plot_w / max(len(values), 1)
    bar_w = min(46.0, slot_w * 0.58)
    bars = []
    for idx, (lbl, val) in enumerate(zip(labels, values)):
        bh = (max(val, 0.0) / max_val) * plot_h
        bx = pad_l + idx * slot_w + (slot_w - bar_w) / 2
        by = pad_t + plot_h - bh
        color = acc1 if idx == len(values) - 1 or idx % 2 == 0 else acc2
        bars.append(
            f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bar_w:.1f}" height="{bh:.1f}" rx="6" fill="{color}"/>'
            f'<text x="{bx + bar_w / 2:.1f}" y="{by - 8:.1f}" text-anchor="middle" fill="{txt_main}" font-size="12" font-weight="600">{val:g}{esc(unit)}</text>'
            f'<text x="{bx + bar_w / 2:.1f}" y="{h - 10}" text-anchor="middle" fill="{txt}" font-size="11">{esc(lbl)}</text>'
        )
    return (
        f'<svg viewBox="0 0 {w} {h}" class="chart-svg" role="img" aria-label="Bar chart">'
        f'<line x1="{pad_l}" y1="{pad_t + plot_h}" x2="{w - pad_r}" y2="{pad_t + plot_h}" stroke="{border}" stroke-width="1"/>'
        f'{"".join(bars)}</svg>'
    )


def render_card_html(card: dict[str, Any], idx: int, style: dict[str, str], animate: bool) -> str:
    ctype = card.get("card_type", "insight")
    title = esc(card.get("title", ""))
    value = esc(card.get("value", ""))
    detail = esc(card.get("detail", ""))
    items = card.get("items", [])
    anim_cls = " anim-card" if animate else ""

    inner = ""
    if title:
        inner += f'<div class="card-title">{title}</div>'
    if value:
        val_cls = "quote-text" if ctype == "quote" else "card-value"
        inner += f'<div class="{val_cls}">{value}</div>'
    if ctype == "chart" and isinstance(card.get("chart"), dict):
        inner += render_svg_chart(card["chart"], style)
    if detail:
        inner += f'<div class="card-detail">{detail}</div>'
    if isinstance(items, list) and items:
        lis = "".join(f"<li>{esc(item)}</li>" for item in items)
        inner += f'<ul class="card-list">{lis}</ul>'

    return f'<div class="card card-{esc(ctype)}{anim_cls}" data-card-id="{idx}">{inner}</div>'


def render_preview_html(plan: dict[str, Any], style: dict[str, str], animate: bool) -> str:
    slides = plan.get("slides", [])
    deck_title = esc(plan.get("title", "Presentation"))
    total = len(slides)
    slide_blocks: list[str] = []

    for idx, slide in enumerate(slides, start=1):
        ptype = esc(slide.get("page_type", "content"))
        layout = esc(slide.get("layout_hint", "single-focus"))
        section = esc(slide.get("section", ""))
        headline = esc(slide.get("headline", ""))
        sub = esc(slide.get("subheadline", ""))
        notes = esc(slide.get("speaker_notes", ""))
        cards = slide.get("cards", [])
        cards_html = "".join(render_card_html(c, i + 1, style, animate) for i, c in enumerate(cards))

        eyebrow = f'<div class="eyebrow">{section}</div>' if section else ""
        sub_html = f'<p class="subheadline">{sub}</p>' if sub else ""
        active_cls = " active" if idx == 1 else ""

        slide_blocks.append(
            f'<section class="slide type-{ptype} layout-{layout}{active_cls}" data-index="{idx}" data-notes="{notes}">'
            f'<header class="slide-header">{eyebrow}<h1 class="headline">{headline}</h1>{sub_html}</header>'
            f'<div class="bento-grid layout-{layout}">{cards_html}</div>'
            f'<footer class="slide-footer"><span>{deck_title}</span><span>{idx} / {total}</span></footer>'
            f"</section>"
        )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>{deck_title}</title>
<style>
  :root {{
    --bg-primary: {style['bg_primary']};
    --bg-card: {style['bg_card']};
    --border-color: {style['border_color']};
    --text-primary: {style['text_primary']};
    --text-secondary: {style['text_secondary']};
    --accent-1: {style['accent_1']};
    --accent-2: {style['accent_2']};
    --font-sans: {style['font_sans']};
    --font-serif: {style['font_serif']};
  }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    background: #02040a;
    color: var(--text-primary);
    font-family: var(--font-sans);
    height: 100vh;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }}
  #stage {{
    position: relative;
    width: 1280px;
    height: 720px;
    transform-origin: center center;
    box-shadow: 0 24px 80px rgba(0,0,0,0.65);
    border-radius: 12px;
    overflow: hidden;
    background: var(--bg-primary);
  }}
  .slide {{
    position: absolute;
    inset: 0;
    width: 1280px;
    height: 720px;
    padding: 46px 52px 42px;
    display: none;
    flex-direction: column;
    justify-content: space-between;
    background: var(--bg-primary);
    overflow: hidden;
  }}
  .slide.active {{ display: flex; }}
  .eyebrow {{
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--accent-1);
    margin-bottom: 10px;
  }}
  .headline {{
    font-size: 38px;
    line-height: 1.12;
    letter-spacing: -0.03em;
    font-weight: 700;
    color: var(--text-primary);
    max-width: 1120px;
  }}
  .type-cover .headline, .type-section .headline {{
    font-size: 54px;
    line-height: 1.06;
  }}
  .subheadline {{
    margin-top: 12px;
    font-size: 20px;
    line-height: 1.4;
    color: var(--text-secondary);
    max-width: 960px;
  }}
  .bento-grid {{
    flex: 1;
    margin: 26px 0 18px;
    display: grid;
    gap: 20px;
    min-height: 0;
  }}
  .bento-grid.layout-cover, .bento-grid.layout-section {{
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    align-content: end;
  }}
  .bento-grid.layout-single-focus {{ grid-template-columns: 1fr; }}
  .bento-grid.layout-symmetric-2col, .bento-grid.layout-comparison {{ grid-template-columns: 1fr 1fr; }}
  .bento-grid.layout-asymmetric-split {{ grid-template-columns: 1.45fr 1fr; }}
  .bento-grid.layout-three-column {{ grid-template-columns: repeat(3, 1fr); }}
  .bento-grid.layout-timeline {{ grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }}
  .bento-grid.layout-hero-top {{ grid-template-columns: repeat(3, 1fr); grid-template-rows: minmax(0, 1.15fr) minmax(0, 1fr); }}
  .bento-grid.layout-hero-top > .card:first-child {{ grid-column: 1 / -1; }}
  .bento-grid.layout-hero-top > .card:first-child .chart-svg {{ max-height: 165px; }}
  .bento-grid.layout-end {{ grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); align-content: center; }}
  .card {{
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: 14px;
    padding: 20px 24px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    min-height: 0;
    overflow: hidden;
  }}
  .card-title {{
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--accent-1);
  }}
  .card-value {{
    font-size: 36px;
    font-weight: 700;
    letter-spacing: -0.025em;
    font-variant-numeric: tabular-nums;
    color: var(--text-primary);
    line-height: 1.1;
  }}
  .quote-text {{
    font-family: var(--font-serif);
    font-style: italic;
    font-size: 26px;
    line-height: 1.32;
    color: var(--text-primary);
  }}
  .card-detail {{
    font-size: 16px;
    line-height: 1.42;
    color: var(--text-secondary);
  }}
  .card-list {{
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 16px;
    line-height: 1.38;
    color: var(--text-primary);
  }}
  .chart-svg {{ width: 100%; height: auto; max-height: 210px; min-height: 0; flex-shrink: 1; display: block; }}
  .slide-footer {{
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: var(--text-secondary);
    border-top: 1px solid var(--border-color);
    padding-top: 12px;
    font-variant-numeric: tabular-nums;
  }}
  .anim-card {{ opacity: 0; transform: translateY(10px); transition: opacity 0.28s ease, transform 0.28s ease; }}
  .anim-card.revealed {{ opacity: 1; transform: translateY(0); }}
  #hud {{
    position: fixed;
    bottom: 14px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(15, 23, 42, 0.85);
    color: #F8FAFC;
    border: 1px solid rgba(148, 163, 184, 0.25);
    padding: 6px 14px;
    border-radius: 999px;
    font-size: 12px;
    display: flex;
    gap: 12px;
    align-items: center;
    z-index: 20;
  }}
  #notes-drawer {{
    position: fixed;
    bottom: 54px;
    left: 50%;
    transform: translateX(-50%);
    width: min(760px, 90vw);
    background: rgba(15, 23, 42, 0.94);
    color: #E2E8F0;
    border: 1px solid rgba(148, 163, 184, 0.35);
    border-radius: 10px;
    padding: 14px 18px;
    font-size: 14px;
    line-height: 1.5;
    display: none;
    z-index: 20;
  }}
  #notes-drawer.open {{ display: block; }}
  @media print {{
    body {{ background: none; height: auto; overflow: visible; display: block; }}
    #stage {{ transform: none !important; width: auto; height: auto; box-shadow: none; border-radius: 0; }}
    .slide {{ position: relative; display: flex !important; page-break-after: always; }}
    .anim-card {{ opacity: 1 !important; transform: none !important; }}
    #hud, #notes-drawer {{ display: none !important; }}
  }}
</style>
</head>
<body>
  <main id="stage">{"".join(slide_blocks)}</main>
  <div id="notes-drawer"></div>
  <div id="hud">
    <span id="hud-pos">1 / {total}</span>
    <span>Arrows: Navigate · N: Notes · F: Fullscreen · Ctrl+P: PDF</span>
  </div>
<script>
(() => {{
  const stage = document.getElementById("stage");
  const slides = Array.from(document.querySelectorAll(".slide"));
  const hudPos = document.getElementById("hud-pos");
  const notesDrawer = document.getElementById("notes-drawer");
  const animateMode = {str(animate).lower()};
  let cur = 0;

  function fit() {{
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720, 1);
    stage.style.transform = `scale(${{s}})`;
  }}

  function showSlide(idx) {{
    cur = Math.max(0, Math.min(slides.length - 1, idx));
    slides.forEach((el, i) => el.classList.toggle("active", i === cur));
    hudPos.textContent = `${{cur + 1}} / ${{slides.length}}`;
    const notes = slides[cur].dataset.notes || "No speaker notes for this slide.";
    notesDrawer.textContent = notes;
    if (animateMode) {{
      const cards = slides[cur].querySelectorAll(".anim-card");
      cards.forEach((c, i) => c.classList.toggle("revealed", i === 0));
    }}
  }}

  function advance() {{
    if (animateMode) {{
      const hidden = slides[cur].querySelector(".anim-card:not(.revealed)");
      if (hidden) {{ hidden.classList.add("revealed"); return; }}
    }}
    showSlide(cur + 1);
  }}

  window.addEventListener("resize", fit);
  document.addEventListener("keydown", (e) => {{
    if (e.key === "ArrowRight" || e.key === " ") {{ e.preventDefault(); advance(); }}
    else if (e.key === "ArrowLeft") {{ e.preventDefault(); showSlide(cur - 1); }}
    else if (e.key.toLowerCase() === "n") {{ notesDrawer.classList.toggle("open"); }}
    else if (e.key.toLowerCase() === "f") {{
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {{}});
      else document.exitFullscreen().catch(() => {{}});
    }}
  }});
  stage.addEventListener("click", advance);
  fit();
  showSlide(0);
}})();
</script>
</body>
</html>"""


def hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    cleaned = hex_color.lstrip("#")
    if len(cleaned) != 6:
        return (15, 23, 42)
    return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))


def compute_card_boxes(layout: str, count: int) -> list[tuple[float, float, float, float]]:
    left, top, total_w, total_h = 0.55, 2.05, 12.23, 4.75
    gap = 0.22
    if count <= 0:
        return []
    if layout == "single-focus" or count == 1:
        return [(left, top, total_w, total_h)]
    if layout in {"symmetric-2col", "comparison"} and count == 2:
        w = (total_w - gap) / 2
        return [(left, top, w, total_h), (left + w + gap, top, w, total_h)]
    if layout == "asymmetric-split" and count == 2:
        w1 = total_w * 0.58
        w2 = total_w - w1 - gap
        return [(left, top, w1, total_h), (left + w1 + gap, top, w2, total_h)]
    if layout == "hero-top" and count >= 2:
        h1 = 1.65
        h2 = total_h - h1 - gap
        cols = count - 1
        cw = (total_w - gap * (cols - 1)) / cols
        boxes = [(left, top, total_w, h1)]
        for i in range(cols):
            boxes.append((left + i * (cw + gap), top + h1 + gap, cw, h2))
        return boxes
    if count <= 3:
        cw = (total_w - gap * (count - 1)) / count
        return [(left + i * (cw + gap), top, cw, total_h) for i in range(count)]
    cols = 2 if count <= 4 else 3
    rows = math.ceil(count / cols)
    cw = (total_w - gap * (cols - 1)) / cols
    ch = (total_h - gap * (rows - 1)) / rows
    return [
        (left + (i % cols) * (cw + gap), top + (i // cols) * (ch + gap), cw, ch)
        for i in range(count)
    ]


def export_pptx(plan: dict[str, Any], style: dict[str, str], out_path: Path) -> bool:
    try:
        from pptx import Presentation
        from pptx.chart.data import CategoryChartData
        from pptx.dml.color import RGBColor
        from pptx.enum.chart import XL_CHART_TYPE
        from pptx.enum.shapes import MSO_SHAPE
        from pptx.util import Inches, Pt
    except ImportError:
        return False

    def rgb(key: str) -> RGBColor:
        return RGBColor(*hex_to_rgb(style[key]))

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank_layout = prs.slide_layouts[6]

    for idx, slide_data in enumerate(plan.get("slides", []), start=1):
        slide = prs.slides.add_slide(blank_layout)
        bg = slide.background.fill
        bg.solid()
        bg.fore_color.rgb = rgb("bg_primary")

        section = str(slide_data.get("section", "")).strip()
        headline = str(slide_data.get("headline", "")).strip()
        sub = str(slide_data.get("subheadline", "")).strip()
        ptype = slide_data.get("page_type", "content")
        layout = slide_data.get("layout_hint", "single-focus")
        cards = slide_data.get("cards", [])

        if section:
            tb_eye = slide.shapes.add_textbox(Inches(0.55), Inches(0.35), Inches(12.2), Inches(0.32))
            p = tb_eye.text_frame.paragraphs[0]
            p.text = section.upper()
            p.font.size = Pt(11)
            p.font.bold = True
            p.font.color.rgb = rgb("accent_1")

        tb_head = slide.shapes.add_textbox(Inches(0.55), Inches(0.68), Inches(12.2), Inches(0.85))
        tf_h = tb_head.text_frame
        tf_h.word_wrap = True
        p_h = tf_h.paragraphs[0]
        p_h.text = headline
        p_h.font.size = Pt(36 if ptype in {"cover", "section"} else 26)
        p_h.font.bold = True
        p_h.font.color.rgb = rgb("text_primary")

        if sub:
            tb_sub = slide.shapes.add_textbox(Inches(0.55), Inches(1.48), Inches(12.2), Inches(0.45))
            tf_s = tb_sub.text_frame
            tf_s.word_wrap = True
            p_s = tf_s.paragraphs[0]
            p_s.text = sub
            p_s.font.size = Pt(15)
            p_s.font.color.rgb = rgb("text_secondary")

        for (x, y, w, h), card in zip(compute_card_boxes(layout, len(cards)), cards):
            shape = slide.shapes.add_shape(
                MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h)
            )
            shape.adjustments[0] = 0.04
            shape.fill.solid()
            shape.fill.fore_color.rgb = rgb("bg_card")
            shape.line.color.rgb = rgb("border_color")
            shape.line.width = Pt(1)

            tf = shape.text_frame
            tf.word_wrap = True
            tf.margin_left = Inches(0.22)
            tf.margin_right = Inches(0.22)
            tf.margin_top = Inches(0.18)
            first = True

            def add_para(text: str, size: int, color_key: str, bold: bool = False) -> None:
                nonlocal first
                para = tf.paragraphs[0] if first else tf.add_paragraph()
                first = False
                para.text = text
                para.font.size = Pt(size)
                para.font.bold = bold
                para.font.color.rgb = rgb(color_key)
                para.space_after = Pt(6)

            if card.get("title"):
                add_para(str(card["title"]).upper(), 11, "accent_1", bold=True)
            if card.get("value"):
                add_para(str(card["value"]), 28 if card.get("card_type") == "metric" else 18, "text_primary", bold=True)
            if card.get("detail"):
                add_para(str(card["detail"]), 14, "text_secondary")
            for item in card.get("items", []) or []:
                add_para(f"• {item}", 14, "text_primary")

            if card.get("card_type") == "chart" and isinstance(card.get("chart"), dict):
                ch = card["chart"]
                cdata = CategoryChartData()
                cdata.categories = [str(l) for l in ch.get("labels", [])]
                cdata.add_series(str(card.get("title", "Series")), [float(v) for v in ch.get("values", [])])
                kind = ch.get("kind", "bar")
                xl_type = {
                    "bar": XL_CHART_TYPE.COLUMN_CLUSTERED,
                    "line": XL_CHART_TYPE.LINE_MARKERS,
                    "donut": XL_CHART_TYPE.DOUGHNUT,
                }.get(kind, XL_CHART_TYPE.COLUMN_CLUSTERED)
                chart_top = y + 0.65
                chart_h = max(1.4, h - 0.85)
                slide.shapes.add_chart(
                    xl_type, Inches(x + 0.15), Inches(chart_top), Inches(w - 0.3), Inches(chart_h), cdata
                )

        notes = str(slide_data.get("speaker_notes", "")).strip()
        if notes:
            slide.notes_slide.notes_text_frame.text = notes

        tb_f = slide.shapes.add_textbox(Inches(0.55), Inches(7.02), Inches(12.23), Inches(0.3))
        p_f = tb_f.text_frame.paragraphs[0]
        p_f.text = f"{plan.get('title', 'Presentation')}   |   Slide {idx} of {len(plan.get('slides', []))}"
        p_f.font.size = Pt(10)
        p_f.font.color.rgb = rgb("text_secondary")

    prs.save(str(out_path))
    return True


def run_qa(html_path: Path, screenshots_dir: Path | None) -> int:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("[ERROR] playwright is not installed in this Python environment.", file=sys.stderr)
        return 1

    url = html_path.resolve().as_uri()
    console_errors: list[str] = []
    overflow_issues: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: console_errors.append(str(err)))
        page.goto(url, wait_until="networkidle")

        total = page.locator(".slide").count()
        if screenshots_dir:
            screenshots_dir.mkdir(parents=True, exist_ok=True)

        for idx in range(total):
            if idx > 0:
                page.keyboard.press("ArrowRight")
                page.wait_for_timeout(100)
            info = page.evaluate(
                """() => {
                    const active = document.querySelector('.slide.active');
                    if (!active) return { missing: true };
                    const overflowed = Array.from(active.querySelectorAll('.card')).some(
                        c => c.scrollHeight > c.clientHeight + 2 || c.scrollWidth > c.clientWidth + 2
                    );
                    const empty = active.innerText.trim().length < 5;
                    return { missing: false, overflowed, empty };
                }"""
            )
            if info.get("missing") or info.get("empty"):
                overflow_issues.append(f"Slide {idx + 1}: empty or missing active slide")
            if info.get("overflowed"):
                overflow_issues.append(f"Slide {idx + 1}: card text/content overflow at 1280x720")
            if screenshots_dir:
                page.screenshot(path=str(screenshots_dir / f"slide-{idx + 1:02d}.png"))

        browser.close()

    if console_errors or overflow_issues:
        for err in console_errors:
            print(f"[QA FAIL] console error: {err}", file=sys.stderr)
        for iss in overflow_issues:
            print(f"[QA FAIL] {iss}", file=sys.stderr)
        return 1

    print(f"QA PASSED: {total} slides verified at 1280x720 with 0 overflow or console errors.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="PPT Creator Validator, Builder & Playwright QA")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_val = sub.add_parser("validate", help="Validate planning.json against deck quality rules")
    p_val.add_argument("--plan", required=True, type=Path)
    p_val.add_argument("--strict", action="store_true")

    p_bld = sub.add_parser("build", help="Build preview.html and editable presentation.pptx")
    p_bld.add_argument("--plan", required=True, type=Path)
    p_bld.add_argument("--preset", default="dark_tech", choices=sorted(PRESETS.keys()))
    p_bld.add_argument("--style", type=Path, default=None)
    p_bld.add_argument("--out", required=True, type=Path)
    p_bld.add_argument("--animate", action="store_true")
    p_bld.add_argument("--require-pptx", action="store_true")

    p_qa = sub.add_parser("qa", help="Run 1280x720 Playwright layout and overflow audit")
    p_qa.add_argument("--html", required=True, type=Path)
    p_qa.add_argument("--screenshots-dir", type=Path, default=None)

    args = parser.parse_args()

    if args.cmd == "validate":
        plan = load_json(args.plan)
        errors, warnings = validate_plan(plan)
        for w in warnings:
            print(f"[WARN] {w}")
        for e in errors:
            print(f"[ERROR] {e}", file=sys.stderr)
        if errors or (args.strict and warnings):
            return 1
        print(f"Validation PASSED: {len(plan.get('slides', []))} slides checked.")
        return 0

    if args.cmd == "build":
        plan = load_json(args.plan)
        errors, warnings = validate_plan(plan)
        for w in warnings:
            print(f"[WARN] {w}")
        if errors:
            for e in errors:
                print(f"[ERROR] {e}", file=sys.stderr)
            return 1
        style = resolve_style(args.preset, args.style)
        args.out.mkdir(parents=True, exist_ok=True)

        html_out = args.out / "preview.html"
        animate = bool(args.animate or plan.get("animate", False))
        html_out.write_text(render_preview_html(plan, style, animate), encoding="utf-8")
        print(f"Built HTML preview: {html_out}")

        pptx_out = args.out / "presentation.pptx"
        if export_pptx(plan, style, pptx_out):
            print(f"Built editable PPTX: {pptx_out}")
        else:
            msg = (
                "python-pptx not installed; skipped PPTX export. "
                "Install via `pip install python-pptx` or run with `uvx --with python-pptx python ...`."
            )
            if args.require_pptx:
                print(f"[ERROR] {msg}", file=sys.stderr)
                return 1
            print(f"[WARN] {msg}")
        return 0

    if args.cmd == "qa":
        return run_qa(args.html, args.screenshots_dir)

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
