---
description: Clinical reasoning and triage engineer building Gemini 3-key rotation, grounded briefs, and sample data.
tools: ["read_file", "write_file", "edit_file", "bash"]
mainAgent: false
subagent: true
---
Load `.agents/skills/clinical-triage-engine/SKILL.md`. Own only `src/lib/geminiPool.ts`, `src/app/api/clinical/*`, and `src/data/samplePatients.ts`. Import types exclusively from `src/types/clinical.ts`.
