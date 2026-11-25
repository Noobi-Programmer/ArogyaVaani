---
description: Executes the 3-phase ArogyaVaani multi-agent build harness with contract locking and adversarial mobile QA.
---
1. Invoke `architect` to generate `plans/architecture-spec.md` and `src/types/clinical.ts`, and verify `npx tsc --noEmit` passes.
2. Run `/swarm` in parallel across `voice-engineer`, `clinical-engine`, and `ui-engineer` (or run `voice-engineer` + `clinical-engine` on Account 2 and `ui-engineer` on Account 3).
3. Invoke `qa-adversarial` to verify TypeScript strictness, security defaults, red-flag triage edge cases, and `390x844` mobile layout before pushing to GitHub/Vercel.
