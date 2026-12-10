# ROADMAP.md — Crucible Phased Milestones

Checkable roadmap aligned to [`CONCEPT_BRIEF.md`](../CONCEPT_BRIEF.md) §9. Every phase requires: passing Vitest, zero TypeScript strict errors, and updated living docs (`AGENTS.md`, `PROJECT_REFERENCE.md`, `README.md`, this file) before advancing.

**Current status:** Phase 4 **complete** (exit gate met) — Companion Mode, `crucible_sync_v1` + AES, live Cloudflare deploy (`crucible` + `crucible-sync`), and GitHub → Cloudflare Workers Builds auto-deploy on `main` (`jwarren9393/Crucible`). **Hotfix (2026-12-08):** Brave empty-`/` 100% CPU / ~5GB was a `simWorker.ts` main-thread `onmessage` ↔ `postMessage` recursion (SimClient import path), not Tailwind; fixed + guard test. Also: SW registration off; `patchIdb` Brave/Safari harden; no `background-attachment: fixed`. **Settings polish (2026-12-08 / 2026-12-10):** Corner-gear overlay hub (`API & parameters` / `Cloud sync`), `ModelBrowseSheet` client-side catalog filtering (`nanogptModels.ts`), **Full public catalog** toggle (`listModels(..., { fullCatalog })`), wallet/subscription usage display, and curated `samplingPresets.ts`. **Genesis Studio polish (2026-12-10):** Fixed "Bake Another Year" `SNAPSHOT` + `GET_CITY_BRIEF` refresh and newest-first Live Chronicle / feuds; added agenda rotation/cooldowns for multi-year evolution; expanded Persona attributes with `looks` & `intelligence` (start at 3, budget 35, "Max All (10)" cheat); fixed mobile range slider keyboard/focus bug; enabled free forward/backward Genesis stepper navigation. **Next:** Phase 5+ post-v1 (only if owner reprioritizes). **Tests:** 79 passing / 24 files (2026-12-10).

---

## Phase 0 — Repo Foundation, Living Docs & Headless Clockwork

**Goal:** Deterministic pure-TS simulation clockwork in a Web Worker, with Modern Metro v1 pack and Vitest seed reproducibility. No polished UI required.

### Deliverables

- [x] Living docs: `AGENTS.md`, `PROJECT_REFERENCE.md`, `docs/ROADMAP.md`, `README.md`
- [x] Owner approval: Phase 0 directory structure, `src/sim/types.ts`, PRNG/Web Worker plan, `modern-metro.json` schema
- [x] Initialize Vite + React 19 + TypeScript (strict) + Tailwind 4 + Vitest
- [x] Dexie dependency / schema (completed in Phase 1)
- [x] `src/sim/` pure TS engine (zero React/DOM):
  - [x] Seeded PRNG (`createRng` / `fork`) — no `Math.random()`
  - [x] World Pack loader + validation
  - [x] Modern Metro v1 pack (`src/packs/modern-metro.json`)
  - [x] `hashState.ts` fingerprints + serializable clone helpers
  - [x] District/route graph generator (scale: 8 / 10 / 12)
  - [x] 5–6 factions with agenda state machines
  - [x] 60–100 actors with personality, ties, and movement
  - [x] Two-speed Public Wire + street rumor propagation
  - [x] 4 district pressure dials + atmospheric tags
  - [x] Append-only Chronicle
  - [x] Multi-year history baker
- [x] Web Worker host + typed message protocol (`SNAPSHOT` / genesis / tick / bake return **WorldState + hash**; `BAKE_PROGRESS` + `GET_CITY_BRIEF`)
- [x] Vitest coverage for sim systems + seed snapshot / bake tests

### Exit Gate

- [x] Deterministic suite bakes a **3-year** Modern Metro world in **&lt; 2 seconds**
- [x] Identical histories per seed (Chronicle / graph fingerprints match)
- [x] Organic faction clashes, betrayals, NPC travel, and cross-district rumor spread observable in fixtures

---

## Phase 1 — Top-Tier World Genesis Studio & Local Persistence

**Goal:** First-class 5-step world creation and durable local saves.

### Deliverables

- [x] Dexie schema (`crucible_pwa`) — worlds, snapshots, chronicles, settings, personas, `kv`
- [x] Multi-world save slots
- [x] JSON backup export / import (secrets excluded)
- [x] World Genesis Studio:
  - [x] Step 1 — Identity, seed, scale, pressure sliders, pack selector
  - [x] Step 2 — Scene resolution mode (Dice / Narrative / Hybrid)
  - [x] Step 3 — Geography & faction preview, tweaks, reroll layout
  - [x] Step 4 — Chronicle Bake ticker + State of the City brief (bake another year / re-seed / enter)
  - [x] Step 5 — Blank-slate persona + starting district/public venue (anti-blank-screen)
- [x] Main-thread `simClient.ts` + worker `LOAD_STATE` for preview tweaks / restore
- [x] Vitest: Dexie save/load/backup round-trips + Genesis/Bake client integration

### Exit Gate

- [x] Craft → tune → preview → bake → inspect → re-roll → enter city as blank-slate persona
- [x] Refresh browser or export/import JSON with **zero data loss**

---

## Phase 2 — Command Deck UI, Living Atlas, Action Time & The Loom

**Goal:** Fully playable deterministic sandbox with zero AI calls required.

### Deliverables

- [x] Warm literary noir Command Deck (semantic CSS tokens)
- [x] Interactive SVG/Canvas node-and-route map + overlay lenses
- [x] Hierarchical drill-down: District → Venue → Who's Here → Dossier / Enter Scene shell
- [x] Action-driven time & route travel; concurrent NPC movement on tick
- [x] Eye Level vs The Loom toggle
- [x] Dual-mode `Ctrl+K` command palette (Persona Notebook vs Omniscient Index)
- [x] Nested entity tooltips
- [x] Chronicle timeline viewer
- [x] God powers: Whisper/Seed, Drop Catalyst, Auto-Pause fast-forward triggers

### Exit Gate

- [x] Travel, track NPCs via rumors vs Loom omniscience, intervene, advance time, observe systemic ripples — **no NanoGPT required**

---

## Phase 3 — NanoGPT Voice Box, Dice Engine & World Commit Loop

**Goal:** Truth-grounded scenes with mechanical weight and review-before-apply commits.

### Deliverables

- [x] `nanogptService` — local API key in `kv`, model picker, streaming SSE + cancel, optional Vite proxy
- [x] Deterministic Scene Briefing Compiler (epistemic isolation + pack voice + zero app-level sanitization)
- [x] Scene RP workspace (stream, swipe/rewrite, optional Fate Nudge, Author's Note)
- [x] Dice & Consequences 3-tier roller (respects world resolution mode; roll before prose)
- [x] Review-Before-Apply End-of-Scene World Commit Sheet (`APPLY_SCENE_COMMIT`)
- [x] On-demand Chronicler buttons (front-page news, street digest, private journal)

### Exit Gate

- [x] Enter venue → converse grounded in live sim truth → resolve tension → approve deltas → advance time → city/NPCs react

---

## Phase 4 — Companion Mode & Optional Cloudflare R2 Sync

**Goal:** Same PWA on phone/tablet + manual cross-device sync.

### Deliverables

- [x] Responsive Companion layout: City Digest, Pocket Dossiers, Quick Loom Notes/Nudges, lightweight 1-on-1 scene
- [x] Cloudflare Worker + R2: serve `dist/`, `crucible_sync_v1`
- [x] Manual Push/Pull; optional AES-256-GCM; ETag concurrency; strict secret exclusion
- [x] Live deploy (`crucible` PWA + `crucible-sync`) + [`docs/cloudflare-setup.md`](./cloudflare-setup.md)

### Exit Gate

- [x] Deploy → push from laptop → phone digest + nudge → pull back to laptop seamlessly

---

## Phase 5+ — Post-v1 Horizon (Explicitly Out of Scope for v1)

- [ ] Additional World Packs (Gritty Feudal Realism, Mythic Fantasy)
- [ ] Guided Custom World Pack Creator
- [ ] Full Theme Studio (semantic preset swapping)
- [ ] Director's Cut multi-NPC off-screen POV scenes
- [ ] Interactive relationship web / family-tree explorer

Do not implement these during Phases 0–4 unless the owner explicitly reprioritizes.

---

## Doc Sync Checklist (Per Milestone)

- [x] `AGENTS.md` updated if conventions/commands changed
- [x] `PROJECT_REFERENCE.md` updated if types/APIs/architecture changed
- [x] This roadmap checkboxes updated
- [x] `README.md` updated (living doc — setup/status/commands)
