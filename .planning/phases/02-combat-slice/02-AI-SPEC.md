# AI-SPEC — Phase 2: 双端移动与自动战斗切片

> **Bounded result:** No applicable AI-integration workflow. Phase 2 is a deterministic, local Vanilla Canvas auto-combat slice, not an AI/ML, model-provider, agent, RAG, semantic-output, or generative system.
>
> This record preserves the framework / implementation / evaluation decision boundary without inventing a framework, provider integration, AI evaluation gate, or external research requirement. It is consumed by the Phase 2 planner as a negative applicability finding.

---

## 0. Workflow Record and Boundary

### Applicability decision

1. `gsd-framework-selector` was executed inline through the generic-agent workaround using the confirmed local phase materials and the framework decision matrix. The structured result is recorded in Section 2.
2. The selector interview was **not** run: upstream `--auto` and `questions: never` apply, and the phase materials already answer system type, provider, language, and hard constraints. This is a source-grounded decision, not a claim that an interactive interview occurred.
3. `gsd-ai-researcher`, `gsd-domain-researcher`, and `gsd-eval-planner` were **scoped out after the selector returned `None`**. Their framework-documentation, model-domain-rubric, LLM-judge, prompt/dataset, tracing, and production-model-monitoring work has no object in this phase.
4. No web search or external fetch was performed. The conclusion is a negative local finding established by the source manifest, generated page, runtime source, and phase requirements.
5. Before this write, `.planning/phases/02-combat-slice/02-AI-SPEC.md` was absent. Therefore the `--auto` rule that skips an existing AI-SPEC did not trigger.
6. Provenance note: the requested Phase 1 model `.planning/phases/01-random-city-core/01-AI-SPEC.md` is also absent in this worktree; a recursive `*AI-SPEC.md` lookup under `.planning/phases` returned no files. No statement below is attributed to an unseen Phase 1 artifact. The section order follows the installed AI-SPEC contract template and the bounded Phase 2 evidence directly.

### Hard boundary

- Keep one dependency-free classic `feicheng-shichao/game.js`; no modules, runtime package, backend, account, service, CDN, `fetch`, WebSocket, or remote asset path.
- Keep ordinary deterministic algorithms for targeting, pursuit, collision, swept projectiles, reloading, replay, and assertions. “Auto-combat” and seeded PRNG do not make this an AI system.
- Adding an AI model/provider/agent/RAG/generative subsystem is outside the current requirements and would contradict the confirmed Phase 2 boundary, not complete it.
- This file changes no code, shared planning file, prior verification record, requirement status, or git history.

---

## 1. System Classification

**System Type:** `Not AI / deterministic game loop`

**Description:** Phase 2 adds keyboard/touch canonical input parity, nearest visible living-target selection, automatic rifle fire and reload, HP/death, and swept projectile collision to an existing fixed-step Canvas game. Correctness means reproducible gameplay state and observable combat rules, not model output quality.

**Existing deterministic failure modes to verify downstream (not AI failure modes):**

1. Selecting or damaging a nearer target through an obstacle, retaining a dead/out-of-range/occluded target, or firing without a legal target (`02-CONTEXT.md` D-04–D-06, D-13).
2. Sweeping through a wall/enemy, damaging more than the earliest legal target, mismanaging range expiry/initial overlap, or deducting ammunition without a real shot event (`02-CONTEXT.md` D-06–D-08).
3. Diverging between keyboard and touch canonical replay, resetting incompletely, or advancing fire/reload while paused (`02-CONTEXT.md` D-02, D-11–D-14).

### 1b. Domain Context — AI Research Not Applicable

**Actual domain:** local single-player 2D browser game combat.

**AI output population / stakes / consequence:** not applicable; there is no generated answer, retrieved context, tool-invoking agent, or model decision on which a user downstream relies.

**Evaluation handoff:** reuse the existing combat fixtures and real desktop/touch browser playtests already required by Phase 2. No AI domain-expert rubric, labeled model-output corpus, hallucination/faithfulness dimension, or model-judge calibration role is introduced.

---

## 2. Framework Decision

```yaml
primary: "None — not an AI system"
alternative: "None — addingAI forbidden by current requirements"
system_type: "Not AI / deterministic game loop"
model_provider: "None"
eval_concerns: "Not applicable; ordinary deterministic combat assertions only"
hard_constraints: "single game.js, offline, zero external network"
existing_ecosystem: "Local feicheng-shichao game package (game.js + game.json); no AI dependency"
```

**Selected Framework:** None — not an AI system.

**Version:** Not applicable.

**Rationale:** The decision matrix classifies RAG, agent, conversational, extraction, generation, and code-automation systems. None matches a fixed-step game loop whose target selection is an explicit distance + line-of-sight + stable-ID algorithm. Introducing LangChain/LangGraph/LlamaIndex/CrewAI/provider SDKs or an eval platform would add a runtime and network/service surface that the project expressly excludes.

**Alternatives Considered:** None — adding AI is forbidden by the current requirements. There is no second AI framework to rank and no framework score to fabricate.

**Vendor Lock-In Accepted:** No; no model vendor or provider exists in this phase.

---

## 3. Framework Quick Reference — Scoped Out

**Installation / imports / entry-point pattern / key abstractions / pitfalls:** not applicable. No installation command, SDK import, model configuration, Pydantic schema, prompt template, or framework code sample is supplied because each would falsely imply an AI implementation.

The relevant existing implementation surface is instead:

- `feicheng-shichao/game.js:1-24` — one classic strict-mode IIFE and fixed-step constants; no imports.
- `feicheng-shichao/game.js:1355-1446` — `FixedStepSimulation`, seeded authoritative RNG, ordered commands, and `step(commands = [])` state transitions.
- `feicheng-shichao/game.js:1475-1525` — canonical `{tick, seq, action, a, b}` input commands.
- `feicheng-shichao/game.js:2623-2645` — validated deterministic projectile construction from explicit spawn/tick/geometry/speed/range fields.

---

## 4. Implementation Guidance

**Model Configuration:** None. No model name, temperature, token limit, API key, provider endpoint, retry policy, or inference budget exists or should be added.

**Tool Use:** None in the AI sense. Canvas, browser input, the existing geometry service, fixed-step simulation, and game-studio build/playtest/export remain ordinary local engineering tools.

**State Management:** Existing seeded simulation state, stable IDs, canonical command ordering, authoritative hash, replay, pools, and reset paths. See `game.js:1328-1348`, `game.js:1355-1446`, and `game.js:2488-2620`.

**Phase 2 contract source:** `02-CONTEXT.md:19-39` fixes reuse of the single IIFE/fixed-step/geometry interfaces, explicit nearest-visible-target and swept-projectile rules, starting combat values, finite magazine + infinite reserve, deterministic training enemies, and test seams.

### 4b. AI Systems Best Practices — Not Applicable

Structured model outputs, async inference, prompt engineering, context-window management, model routing, token cost, and LLM caching have no implementation target. Do not add placeholders for them.

---

## 5. Evaluation Strategy

**AI Evaluation:** Not applicable. No model eval, product-output eval, reference answer set, rubric scale, LLM judge, human model-output labeling, RAGAS/Promptfoo/Braintrust/Langfuse/Phoenix setup, CI model-eval command, or AI-release threshold is created.

**Ordinary deterministic assertions already owned by Phase 2:** the planner should carry forward, without reclassifying as AI evals or marking as executed here:

- Target selection: near-but-occluded versus farther-visible, equal-distance stable-ID tie, dead/out-of-range targets, and no-target ceasefire (`02-CONTEXT.md:24-27`, `02-CONTEXT.md:36-38`; `ROADMAP.md:46-54`).
- Projectile/reload: earliest wall/enemy hit, high-speed sweep, initial overlap, range expiry, exact shot ammo debit, magazine exhaustion, and reload progression without a target (`02-CONTEXT.md:26-32`, `02-CONTEXT.md:36-38`).
- Parity/regression: keyboard/touch canonical-command replay yields the same authoritative hash; real browser runs produce movement, shots, hits, and kills; Phase 1 geometry/replay/restart and current game-studio workflows remain regression-tested (`02-CONTEXT.md:35-39`).

**New AI eval gates invented:** **0**. The items above only cite existing requirements and remain unexecuted by this documentation task.

---

## 6. Guardrails

Not applicable. There is no model response to block, escalate, or flag. Existing gameplay rejection rules (illegal target, static-obstacle-first hit, invalid numeric projectile input, forbidden external runtime/backend) are deterministic implementation rules, not AI guardrails.

## 7. Production Monitoring

Not applicable. No production model tracing, smart sampling of model interactions, drift/hallucination alert, inference cost metric, or model-quality monitor is configured. Existing FPS, error, external-request, replay, and combat telemetry belong to the ordinary game verification workflow, not this AI-SPEC.

---

## 8. Exact Local Evidence

| Evidence | What it establishes |
|---|---|
| `.planning/phases/02-combat-slice/02-CONTEXT.md:9-11` | Phase 2 is a playable automatic-combat vertical slice bounded to `INPUT-02/03` and `COMBAT-01–04`. |
| `.planning/phases/02-combat-slice/02-CONTEXT.md:19-39` | Single classic `game.js`, 60 Hz fixed step, canonical input, explicit LOS/nearest/stable-tie targeting, swept projectiles, deterministic training enemies, fixed fixtures; external runtime libraries and backends are prohibited at D-15. |
| `.planning/ROADMAP.md:41-54` | Phase 2 goal/success/verification are movement, LOS, firing, reload, fixtures, and real dual-end actions; no AI/model deliverable or eval is named. |
| `.planning/REQUIREMENTS.md:16-27` | The six Phase 2 requirements are deterministic input and rifle behavior only. |
| `.planning/REQUIREMENTS.md:84-105` | Delivery is offline without backend/external requests; multiplayer/accounts/backend services are out of scope; paid AI assets are excluded rather than made an AI subsystem requirement. |
| `feicheng-shichao/game.json:1-25` | Complete source manifest contains only schema/template/title/slots/rules/orientation. It declares no dependency, AI provider, service, endpoint, or CSP key. CSP belongs to the generated page, not this manifest. |
| `feicheng-shichao/dist/index.html:4` | Built page CSP is `default-src 'none'` and `connect-src 'none'` (with only listed local inline/data/blob allowances). |
| `feicheng-shichao/dist/index.html:7-8` | `window.GAME` and embedded `data:` assets are followed by the inline game script; no external SDK/service bootstrap is present. |
| `feicheng-shichao/game.js:1-24` | Classic strict-mode IIFE with fixed-step and world constants; no module or provider import. |
| `feicheng-shichao/game.js:1328-1348` | `hashState(simulation)` hashes seed, tick, phase, hero, RNG, and entity state for deterministic comparison. |
| `feicheng-shichao/game.js:1355-1446` | `FixedStepSimulation` applies ordered canonical commands and advances the explicit gameplay state. |
| `feicheng-shichao/game.js:2488-2620` | Scripted replay and canonical/30/60/120 Hz schedules compare authoritative hashes; this is deterministic regression, not model evaluation. |
| `feicheng-shichao/game.js:2623-2645` | Projectile behavior is constructed and validated from numeric simulation fields; no semantic/generative output exists. |

### Absence scans (source-scoped; no `node_modules` traversal)

- `feicheng-shichao/game.js:1-3726` returned no matches for `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `serviceWorker`, `importScripts`, `require(`, dynamic `import(`, `http://`, `https://`, or `new Worker`. The sole hit from the broader `navigator.` search was touch capability detection at `game.js:1539`, not a service call.
- The same file returned no matches for `openai`, `anthropic`, `langchain`, `langgraph`, `llamaindex`, `llama`, `rag`, `embedding(s)`, `promptfoo`, `braintrust`, `langfuse`, `phoenix`, `modelProvider`, `completion`, `chatbot`, or `agent` under the scoped case-insensitive token scan.
- `feicheng-shichao/dist/index.html` returned no matches for external `<script src=...>`, external `<link href=...>`, `fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, or `sendBeacon`.
- The local game directory contains `game.js`, `game.json`, assets, and generated delivery artifacts; no runtime `package.json`, `pyproject.toml`, or `requirements*.txt` was found at the worktree root.

**Contradictions to the no-AI finding:** none found in the inspected phase requirements, manifest, built page, or runtime source.

---

## Checklist

- [x] System classified from actual phase/source evidence as not AI.
- [x] Framework selector result recorded with `primary: None` and `alternative: None`.
- [x] No interactive interview claimed; `--auto` question avoidance documented.
- [x] Inapplicable AI/domain/eval research steps explicitly scoped out after selection.
- [x] No framework/provider setup, fake research citations, or AI eval gates invented.
- [x] Offline CSP, source manifest, deterministic signatures, and service absence evidenced with exact paths/lines.
- [x] Existing deterministic combat assertions handed off without claiming execution.
- [x] Blockers: **0**. Warnings: **0** for workflow applicability; the absent Phase 1 reference is disclosed above and does not alter the independently verified Phase 2 result.
- [x] Output readback target: `.planning/phases/02-combat-slice/02-AI-SPEC.md` only.

## AI SPEC COMPLETE
