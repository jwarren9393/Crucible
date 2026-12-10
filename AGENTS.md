# AGENTS.md — Crucible Agent Conventions

Canonical vision lives in [`CONCEPT_BRIEF.md`](./CONCEPT_BRIEF.md). This file is the day-to-day contract for AI coding agents and human contributors. Update it when workflow rules change.

**Status:** Phase 4 exit gate met (Companion Mode + optional Cloudflare R2 sync + live deploy) · **Stack:** React 19, TypeScript (strict), Vite + `vite-plugin-pwa`, Tailwind CSS 4, Dexie 4, Web Workers, Vitest, Cloudflare Workers + R2 (optional), NanoGPT (on-demand)

---

## 1. Golden Rules (Non-Negotiable)

1. **Strict Separation of Truth and Voice**
   - `src/sim/` owns **100%** of canonical world truth.
   - NanoGPT is **only** the voice box / prose painter, invoked on **explicit user demand**. Never tick the world via LLM; never let LLM mutate state silently.
2. **`src/sim/` is pure TypeScript**
   - Zero React, DOM, IndexedDB, fetch, or NanoGPT imports inside `src/sim/`.
   - Never use `Math.random()` in the simulation. Always inject a seeded PRNG.
3. **World Pack decoupling**
   - Do **not** hardcode modern metro / noir labels inside `src/sim/`.
   - Engine primitives are generic (`Node`, `Route`, `Venue`, `Faction`, `Actor`, …). Display labels, name pools, and voice profiles live in World Pack JSON (`src/packs/`).
4. **Review-before-apply for AI commits**
   - Scene-derived state deltas are proposed only; the player must approve via a Commit Sheet before the Web Worker applies them.
5. **No secrets in Git**
   - Never commit API keys, sync tokens, encryption passphrases, `.env` files, local machine paths, or personal hostnames.
   - NanoGPT key lives only in IndexedDB `kv` (`nanogpt_api_key`). Backups and cloud sync snapshots **exclude** secrets.
6. **Zero App-Level Sanitization (permanent house rule)**
   - Crucible is a private, local-first fiction sandbox.
   - App code must **never** filter, censor, euphemize, moralize, or scrub user input, model output, Author's Notes, Fate Nudges, or extracted world-state deltas.
   - Content limits belong **strictly** to the user's chosen NanoGPT model — never to Crucible.
   - Scene Briefing Compiler always bakes grounded / anti-cliché prose defaults + pack `voiceProfile`; optional per-scene Author's Note is a tone override only (passed through verbatim).

---

## 2. Architecture Boundaries

| Layer | Location | May import | Must not |
| :---- | :---- | :---- | :---- |
| Simulation | `src/sim/` | Pure TS only; seeded RNG | React, DOM, Dexie, fetch, NanoGPT |
| Worker bridge | `src/worker/` | `src/sim/`, structured message types | UI components |
| Persistence | `src/db/` | Dexie, domain types | Simulation tick logic |
| UI | `src/ui/`, `src/app/` | React, Tailwind, router, db + worker clients | Direct mutation of sim internals |
| Voice / NanoGPT | `src/services/` | HTTPS NanoGPT client, commit parser | Silent world writes; content filtering |
| Briefing / dice | `src/sim/briefing.ts`, `src/sim/dice.ts` | Pure TS from WorldState | fetch / sanitization / React |
| Packs | `src/packs/*.json` | Consumed by sim loaders | Engine hardcoding of pack labels |
| Sync | `src/sync/` | Dexie, HTTPS to sync Worker | Silent auto-sync; secret inclusion |
| Companion UI | `src/ui/companion/` | Live `WorldState` + `simClient` | Duplicate sim rules / second app |
| Cloudflare | `wrangler.toml`, `worker/` | Serve `dist/` + R2 sync API | Secrets / personal hostnames in git |

**Three-layer plumbing:** Browser UI + Dexie · Simulation Web Worker · Cloudflare (hosting + optional manual sync) · NanoGPT (on-demand only).

---

## 3. Commands

```bash
npm run dev          # Vite HMR
npm run build        # production bundle
npm run test         # Vitest (unit + seed snapshot tests)
npm run test:watch   # Vitest watch
npm run typecheck    # tsc -b --pretty false (strict)
npm run deploy       # build + deploy crucible PWA Worker
npm run deploy:sync  # deploy crucible-sync (CORS from allowed-origins.local)
```

**Definition of done for any milestone:** passing Vitest, zero TypeScript strict errors, living docs updated (see End-of-Session Handoff Rule).

---

## 4. Engineering Discipline

### TypeScript

- `strict: true`, `noImplicitAny`, prefer discriminated unions over loose unions / `any`.
- Prefer explicit branded IDs (`ActorId`, `NodeId`, …) for entity references.
- Keep public sim APIs pure and serializable (structured-clone / JSON-safe for worker messages).

### Determinism

- World genesis and every tick must be reproducible from `(worldPackId, seed, config)`.
- Snapshot / golden tests: same seed → identical Chronicle hashes and key entity graphs.
- Time advances **only** on player intent (action-driven). No background mutating timers while the player reads menus or types in a scene.

### Testing (Vitest from Day 1)

- Unit-test every sim system: PRNG, graph generation, factions/agendas, actors/ties/movement, rumor/news routing, pressure dials, Chronicle, history baker.
- Prefer fast headless tests in `src/sim/**/*.test.ts` (and `src/db`, `src/ui/simClient`, parsers, AI briefing compilers).
- Dexie tests use `fake-indexeddb/auto` + `openTestDb()` / `closeTestDb()` — never the live `crucible_pwa` singleton in Vitest.
- Phase 0 exit gate target: 3-year Modern Metro bake **&lt; 2s**, identical per seed.
- Phase 2: cover route travel + concurrent NPC movement, Loom whisper/catalyst/auto-pause, and Eye Level vs Loom visibility/search.
- Phase 3: briefing epistemic isolation + zero-sanitization leakage, deterministic 3-tier dice, commit-delta parser/validation, atomic worker `APPLY_SCENE_COMMIT`.
- Phase 4: sync envelope + `SECRET_KV_KEYS` stripping, AES-256-GCM round-trip, Companion digest Eye/Loom filtering.

### Documentation hygiene

When a milestone meaningfully changes architecture, APIs, phases, or conventions, update **in the same change set**:

- `AGENTS.md` — workflow / rules
- `PROJECT_REFERENCE.md` — technical encyclopedia
- `docs/ROADMAP.md` — checkable milestones
- `README.md` — always kept current as a living doc (overview, stack, commands, phase snapshot)

`CONCEPT_BRIEF.md` is the locked vision; do not silently diverge. If implementation must change the brief, call it out explicitly for owner approval.

### End-of-Session Documentation & Handoff Rule (Mandatory)

Work spans **Cursor and Antigravity**. Chat history is not a durable handoff. **Before wrapping up any working session or milestone**, update living docs so the next agent can continue cold:

1. **`docs/ROADMAP.md`** — check/uncheck deliverables; set **Current status** to the real phase and blockers.
2. **`PROJECT_REFERENCE.md`** — architecture, schemas, commands, test counts, and **Updated** date must match the repo.
3. **`AGENTS.md`** — any new conventions, scripts, gotchas, or boundary rules discovered this session.
4. **`README.md`** — user-facing overview, setup, commands, and phase snapshot (counts as a living doc).

Do not leave “we decided X in chat” undocumented. If a session only partially finishes a checkbox, leave it unchecked and note partial progress in ROADMAP status.

---

## 5. Repo Hygiene

- Prefer small, phase-aligned diffs. Do not scaffold later phases early.
- Phase 0 directory tree, `types.ts`, `rng.ts` / worker design, and `modern-metro.json` schema are **owner-approved** — implement against that contract.
- No drive-by refactors unrelated to the active milestone.
- Keep Companion Mode as the **same PWA** responsive layout—no second mobile codebase.
- Theme Studio, extra World Packs, Director's Cut, and relationship-web explorer are **post-v1** (Phase 5+). Do not build them in v1 phases.
- **Gotcha:** `src/sim/` must stay import-clean — Vitest can import it directly; the UI must never pull React into the sim graph. Worker messages carry JSON-serializable `WorldState` snapshots plus `hashState` fingerprints (never non-cloneable objects).
- **Gotcha (IDs):** Use `makeId` / `resetIdCounters` only during **genesis**. During tick/bake use `stableId(prefix, salt)` (and chronicle ordinals) so two worlds baked in one process do not share a module-level counter and break hash reproducibility. Persona placement also uses `stableId('actor', 'persona')`.
- **Gotcha (RNG):** Tick streams are `createRng(config.seed).fork(\`tick:${tick}\`)` then subsystem forks (`movement`, `agendas`, `rumors`). Never `Math.random()` in `src/sim/`.
- **Gotcha (persistence):** `src/db/backup.ts` export/import format is `crucible_backup_v1`. Secrets in `kv` (`nanogpt_api_key`, `sync_token`, `sync_passphrase`) are never written into backups. Use `SimClient` (`src/ui/simClient.ts`) for all worker traffic from the UI; Vitest uses `SimClient.createInline()`.
- **Gotcha (worker restore):** Preview tweaks and Dexie reloads push state via `LOAD_STATE` so the worker owns the live world before `BAKE` / `TICK` / travel / Loom interventions.
- **Gotcha (Phase 2 play loop):** Command Deck hydrates with `loadPack` + `loadState`, mutates via `MOVE_VENUE` / `TRAVEL` / `PASS_TIME` / `WHISPER` / `CATALYST` / `FAST_FORWARD`, then persists with `saveWorld` (autosave after actions). Desktop uses a viewport-fitted 2-column split-pane cockpit (`HereAndNow` left column + tabbed right workspace: `Atlas`, `Chronicle & Wire`, `Factions & People`, and auto-focused `The Loom` when in Loom mode). Visibility/search stay on the main thread (`src/sim/visibility.ts`, `src/sim/search.ts`) over snapshot state — never filter inside the worker.
- **Gotcha (sim signal-to-noise):** Routine NPC movement (`src/sim/systems/movement.ts`) must NOT write `ChronicleEvent` entries; only meaningful events belong in `chronicle`. Factions in `src/sim/systems/agendas.ts` maintain up to 2 active agendas (cycling fresh targets/rivals via collision-free `stableId`) so multi-year bakes stay active without stalling.
- **Gotcha (perspective):** Eye Level fog uses persona location + epistemic stores; The Loom is omniscient. God Powers UI only mounts when mode === `loom`. Ctrl+K dual palette shares `searchWorld`.
- **Gotcha (Phase 3 voice):** `src/services/nanogptService.ts` talks to `https://nano-gpt.com/api/v1` (Vite dev proxy `/nano-gpt` → site root, so API is `/nano-gpt/api/v1` and wallet is `/nano-gpt/api/check-balance`). Key via `getKv`/`setKv('nanogpt_api_key')` only. Settings is a corner-gear overlay hub (`API & parameters` / `Cloud sync`) with live client-side model filtering after catalog load (`src/services/nanogptModels.ts`, `ModelBrowseSheet.tsx`), curated presets (`src/ui/settings/samplingPresets.ts`), and a **Full public catalog** toggle (`listModels(..., { fullCatalog: true })` omits `Authorization` so all public models load even when the key is subscription-scoped). Briefing is `compileSceneBriefing` on the main thread (like visibility/search) — never filter in the worker. Dice rolls use `createRng(seed).fork(\`tick:${tick}\`).fork('dice:…')` **before** streaming prose. Commits go `parseCommitProposal` → Commit Sheet → `SimClient.applySceneCommit` → Dexie autosave.
- **Gotcha (sanitization):** Do not add content filters, safety wrappers, euphemism layers, or OOC refusal helpers anywhere in app code. Grounded prose rules live in `GROUNDED_PROSE_RULES` / pack `voiceProfile` only.
- **Gotcha (Companion):** Same PWA / same Dexie / same `simClient` — `src/ui/companion/` is layout only. Auto-narrow at ≤820px; header **Companion** toggle forces preview on desktop (`localStorage crucible_companion_force`).
- **Gotcha (sync):** Format `crucible_sync_v1`; envelope `crucible-sync-encrypted`. Token/passphrase live in `SECRET_KV_KEYS`; worker URL / enabled meta in `cloud_sync_config`. Manual Push/Pull only — never auto-sync. CORS origins stay in gitignored `worker/allowed-origins.local`. See [`docs/cloudflare-setup.md`](./docs/cloudflare-setup.md).
- **Gotcha (PWA):** Never use `registerType: 'autoUpdate'`. Never `injectRegister` a `selfDestroying` SW either — that re-registers the killer on every load (`activate→navigate→register` forever, 100% CPU / multi-GB RAM on `/`). Recovery: keep `selfDestroying: true` + `injectRegister: false` so only already-registered clients fetch the killer `sw.js` once; wipe via the inline rescue in `index.html`. Re-enable a prompt-only PWA later without auto-reload.
- **Gotcha (Brave / Dexie IDB):** Dexie ships Safari's `indexedDB.databases()` 100ms poll when `!navigator.userAgentData` looks like Safari. Brave Shields can strip `userAgentData`. Always import `src/db/patchIdb.ts` before Dexie (`main.tsx` + `database.ts`); it restores a minimal `userAgentData` and races `databases()` with a short timeout.
- **Gotcha (simWorker main-thread import):** `simClient.ts` imports `handleSimWorkerMessage` from `simWorker.ts` for inline Vitest transport. Never gate the worker message loop on `typeof postMessage === 'function'` — that is true on `window` too, so the handler re-`postMessage`s into itself (100% CPU / multi-GB on `/` once Genesis/WorldHub pull SimClient into the graph). Gate on Dedicated Worker only (`importScripts` present). Covered by `src/worker/simWorker.guard.test.ts`.
- **Gotcha (CSS):** Avoid `background-attachment: fixed` with large gradients — Chromium/Brave can thrash GPU memory. Prefer a normal scrolling background.
- **Gotcha (Genesis & mobile sliders):** Never wrap `<input type="range">` inside `<label>` (can focus adjacent text inputs on mobile touch); use `aria-labelledby`, `touch-action: pan-y` in `src/index.css`, and blur `document.activeElement` on `onPointerDown` / `onTouchStart`. `StepPersona` uses 7 attributes (`nerve`, `streetwise`, `leverage`, `presence`, `grit`, `looks`, `intelligence`) starting at `3` (budget `35`) with a **Max All (10)** cheat button; `PersonaAttributes` keeps `looks?` and `intelligence?` optional for backward compatibility.
- **Gotcha (HTML cache):** Workers static assets may CF-HIT `index.html`; keep `public/_headers` no-store for `/` and `/index.html`. When diagnosing live, use a fresh private window + `?v=` bust and confirm the eyebrow/build stamp.

---

## 6. Phase Awareness

Work only within the active phase exit gate.

**Phase 4 complete** — Companion Mode, `crucible_sync_v1` + AES, live `crucible` / `crucible-sync` Workers. **Next: Phase 5+** (post-v1) — extra World Packs, Theme Studio, Director's Cut, relationship-web explorer — only if the owner reprioritizes.

See [`docs/ROADMAP.md`](./docs/ROADMAP.md) for checkable deliverables and exit gates.

---

## 7. Security Checklist (Every Persistence / Sync Touch)

- [x] Secrets stay in local `kv` only
- [x] Export / backup / R2 payloads strip keys and tokens
- [x] Cloud sync is **manual** Push/Pull only (no silent auto-sync)
- [x] Optional AES-256-GCM for sync; ETag concurrency respected

---

## 8. When Unsure

1. Re-read the relevant section of `CONCEPT_BRIEF.md` (§1 Golden Rule, §2 plumbing, §8 World Pack, §9 phase gates).
2. Prefer the lean drama pillars over micro-simulation (no hunger, inventory weight, fluids, sock wear).
3. Ask the owner before expanding scope past the current phase exit gate.
