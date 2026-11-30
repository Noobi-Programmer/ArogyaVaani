# Presentation Frameworks, Modes & Failure Modes

## A. 10-Slide Investor Pitch Deck (Sequoia / YC)

Ideal length: **10 slides** (15 max; put deep dives in clearly separated Appendix slides).

1. **Title:** Company name, one-line value proposition, contact info, optional traction hook.
2. **Problem:** Who feels the pain, why it is urgent today, quantified cost or customer quote.
3. **Solution:** Product in 30 seconds. Show transformation (`Before -> After`), not a feature list.
4. **Traction:** Charts over prose (ARR, active users, growth rate, retention, logos). Move before Market if numbers are strong.
5. **Market Size:** Bottom-up `TAM / SAM / SOM` math + "Why now?" inflection point.
6. **Business Model:** Pricing structure, unit economics (`CAC`, `LTV`, payback), margin/path to profitability.
7. **Competition:** 2x2 matrix or capability comparison. State true differentiation; never claim "no competition."
8. **Team:** Roles, relevant domain wins, why this team has an unfair advantage.
9. **Financials & Roadmap:** Realistic 18–36 month milestones, revenue/burn trajectory, next round readiness.
10. **The Ask:** Exact raise amount, use-of-funds % split, milestones unlocked, clear CTA.

### Pitch Deck Checks
- **Forwardable Test:** If an associate forwards the PDF/PPTX to a partner with zero email context, does every slide make sense?
- **AI Screening Readiness:** Put key numbers in selectable text/titles (not baked into raster-only images) and use recognizable slide categories.

## B. Live Keynote & Executive Writing Rules

- **Headlines That Land:** Write assertions (`"Passive context beats manual prompting"`), questions (`"What breaks at 10x scale?"`), or metric leads (`"62% lower latency in 30 days"`).
- **Scale Over Weight:** Emphasize key numbers and hero statements with dramatic size contrast (`56px–72px` display vs `16px–20px` body) and tight display letter-spacing (`-0.03em`).
- **Speaker Notes:** Keep slides clean for the audience; put verbal transitions, anecdotes, and Q&A backup stats in `speaker_notes`.
- **Density Alternation:** Never place 3 dense multi-card data slides back-to-back. Alternate `3-card / chart` slides with `single-focus` or `quote` breathing slides.

## C. Eight Failure Modes & Repair Order

Always repair in strict priority: **Content -> Layout -> Polish**.

| Failure Mode | Symptom | Fix |
|--------------|---------|-----|
| `topic_label_headline` | Title is `"Market"` or `"Overview"` | Rewrite as an insight or metric claim |
| `underfill` | Grid slot left empty or `< 2` cards on multi-col layout | Add real supporting evidence or switch to `single-focus` |
| `overcrowding` | `> 85` words or text clipped at `1280x720` | Split into 2 slides or move detail into `speaker_notes` |
| `layout_repetition` | Same `layout_hint` on adjacent content slides | Swap to `asymmetric-split`, `hero-top`, or `comparison` |
| `screenshot_only_charts` | Metrics trapped in uneditable flat images | Use native SVG/PPTX charts and selectable text metrics |
| `decorative_substitution` | Gradients/icons used to mask missing substance | Replace fluff with concrete numbers, quotes, or `Before -> After` |
| `contrast_failure` | Low-contrast text or `< 14px` body copy | Enforce `>= 4.5:1` contrast and `>= 16px` slide body text |
| `ungrounded_metrics` | Placeholder or guessed `$1T` stats | Ground via source files or `google-ai-search` (`udm=50`) |
