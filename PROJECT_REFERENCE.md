# PROJECT_REFERENCE.md — Crucible Technical Encyclopedia

Living technical reference aligned to [`CONCEPT_BRIEF.md`](./CONCEPT_BRIEF.md). Update alongside milestones.

**Status:** Phase 4 complete (exit gate met) · **Product:** Local-first deterministic living-world sim + ground-level RP · **PWA:** Desktop-first, responsive Companion Mode  
**Updated:** 2026-12-10 · **Tests:** 81 passing / 25 files (§14)  
**Design lock:** Phase 0 directory tree, `types.ts`, `rng.ts` / worker protocol, and `modern-metro.json` schema are **owner-approved**. Phase 1 adds Dexie `crucible_pwa`, `simClient`, Genesis Studio. Phase 2 adds Command Deck, Living Atlas, action/travel, Loom interventions. Phase 3 adds NanoGPT voice box, briefing/dice, scene RP, review-before-apply commits. Phase 4 adds Companion Mode, `crucible_sync_v1`, and live Cloudflare Workers.

### End-of-Session Documentation & Handoff Rule

Before ending a session or milestone (Cursor ↔ Antigravity handoff), update:

1. `docs/ROADMAP.md` — checkboxes + current phase status  
2. This file — architecture, schemas, commands, test counts, **Updated** date  
3. `AGENTS.md` — new conventions, scripts, gotchas  
4. `README.md` — user-facing overview, setup, commands, phase snapshot (counts as a living doc)

Do not leave decisions only in chat history.

---

## 1. Product Summary

Crucible blends emergent systemic depth (Dwarf Fortress *Adventure/Legends* spirit) with character-driven roleplay while avoiding:

- **Pure-LLM trap** — context drift, hallucinated canon, yes-man compliance.
- **DF overkill trap** — micro-logistics overhead with stiff template prose.

**Golden Rule:** Deterministic engine = truth; NanoGPT = on-demand voice only.

**v1 World Pack:** Modern Metro / Noir (grounded city drama). Engine remains setting-agnostic via World Pack JSON.

---

## 2. Stack

| Concern | Choice |
| :---- | :---- |
| UI | React 19 + TypeScript (strict) |
| Bundler / PWA | Vite + `vite-plugin-pwa` (recovery: `selfDestroying` SW, **no** page registration) |
| Styles | Tailwind CSS 4 (`@tailwindcss/vite`) + semantic CSS variables |
| Routing | `react-router-dom` 7 |
| Icons | `lucide-react` |
| Persistence | Dexie 4 — DB name `crucible_pwa` |
| Maps | Interactive SVG / HTML5 Canvas (node-and-route; no 3D) |
| Sim runtime | Dedicated Web Worker (`src/sim/` pure TS) |
| Tests | Vitest (unit + deterministic seed snapshots) |
| Hosting / sync | Cloudflare Workers + R2 (optional manual `crucible_sync_v1`) |
| AI | NanoGPT `https://nano-gpt.com/api/v1` (user key; optional Vite proxy) |

**Target hardware:** Windows 11 laptop (e.g. i7-8665U, 32 GB) — Chrome/Edge primary; Android phone/tablet Companion Mode on same URL.

---

## 3. Layer Map

```
┌─────────────────────────────────────────────────────────────┐
│  UI (main thread)  React 19 · maps · dossiers · scenes      │
│  Dexie IndexedDB   worlds · snapshots · chronicle · kv      │
└─────────────┬───────────────────────────────┬───────────────┘
              │ postMessage                    │ HTTPS (user-initiated)
              ▼                                ▼
┌──────────────────────────┐     ┌────────────────────────────┐
│  Web Worker              │     │  NanoGPT (voice only)      │
│  src/sim/*  pure TS      │     │  briefing → prose → review │
│  seed · tick · bake      │     └────────────────────────────┘
└──────────────────────────┘
              │ optional manual Push/Pull
              ▼
┌──────────────────────────┐
│  Cloudflare Workers + R2 │  static PWA + crucible_sync_v1
└──────────────────────────┘
```

---

## 4. Simulation Pillars (Lean Drama)

1. **Factions & Agendas** — 5–6 blocs; Influence / Muscle / Capital; 1–2 multi-step agendas; conflicts when agendas collide.
2. **Characters & Social Web** — ~60–120 named actors; personality vectors; physical presence or in-transit; directed ties (Trust, Fear, Debt, Grudge, Alliance) + causal stamps.
3. **Two-Speed Information** — Public Wire (fast, spun) vs Street Rumors (route-traveling, decaying, distorting); **per-NPC epistemic isolation**.
4. **District Pressure Dials** — Police Heat, Prosperity, Street Tension, Control Stability (0–100) → atmospheric tags.
5. **Chronicle** — append-only receipts powering timeline, search, Companion digest, tooltips, and AI briefings.

**Explicitly out of sim scope:** hunger/thirst, inventory weight, clothing wear, fluid mechanics, tile pathfinding bloat.

---

## 5. Engine Primitives vs World Pack

### Engine (`src/sim/`) — generic

`World`, `Node`, `Route`, `Venue`, `Faction`, `Actor`, `Agenda`, `Tie`, `Rumor`, `PressureDial`, `ChronicleEvent`, day-segment clock, seeded RNG.

### World Pack JSON (`src/packs/modern-metro.json`) — flavor

Display labels, name pools, venue archetypes, faction templates, agenda templates, time-unit labels, pressure dial names, narrator voice profile, bake-length presets.

---

## 6. Core Types — Approved (Phase 0)

Target file: `src/sim/types.ts`. Branded string IDs; JSON-serializable for worker messaging.

```ts
/** Branded IDs */
export type WorldId = string & { readonly __brand: 'WorldId' };
export type NodeId = string & { readonly __brand: 'NodeId' };
export type RouteId = string & { readonly __brand: 'RouteId' };
export type VenueId = string & { readonly __brand: 'VenueId' };
export type FactionId = string & { readonly __brand: 'FactionId' };
export type ActorId = string & { readonly __brand: 'ActorId' };
export type AgendaId = string & { readonly __brand: 'AgendaId' };
export type TieId = string & { readonly __brand: 'TieId' };
export type RumorId = string & { readonly __brand: 'RumorId' };
export type ChronicleEventId = string & { readonly __brand: 'ChronicleEventId' };
export type PackId = string & { readonly __brand: 'PackId' };

/** Day-segment clock (action-driven; pack supplies labels) */
export type DaySegment = 0 | 1 | 2 | 3; // e.g. Morning…Late Night

export interface SimTime {
  day: number;       // 0-based from world start
  segment: DaySegment;
  /** Absolute tick index for ordering / PRNG streams */
  tick: number;
}

export type Visibility = 'public' | 'street' | 'secret';

export type RouteStatus = 'clear' | 'checkpoint' | 'blockaded' | 'high_risk';

export type WorldScale = 'compact' | 'standard' | 'sprawling'; // 8 / 10 / 12 nodes

export type SceneResolutionMode = 'dice' | 'narrative' | 'hybrid';

/** Pressure dials — indices map via World Pack labels */
export interface PressureDials {
  /** 0–100; pack label e.g. Police Heat */
  d0: number;
  d1: number; // Prosperity
  d2: number; // Street Tension
  d3: number; // Control Stability
}

export interface Personality {
  ambition: number;    // 0–100
  loyalty: number;
  ruthlessness: number;
  caution: number;
  /** Short tags for NanoGPT speech color only */
  tags: string[];
}

export type TieKind = 'trust' | 'fear' | 'debt' | 'grudge' | 'alliance';

export interface Tie {
  id: TieId;
  fromActorId: ActorId;
  toActorId: ActorId;
  kind: TieKind;
  strength: number; // 0–100
  stamp: string;    // causal memory, e.g. "Refused bailout during Year 2 Dock Strike"
}

export type ActorLocation =
  | { kind: 'at'; nodeId: NodeId; venueId: VenueId }
  | {
      kind: 'transit';
      routeId: RouteId;
      fromNodeId: NodeId;
      toNodeId: NodeId;
      arriveTick: number;
    };

export interface Actor {
  id: ActorId;
  name: string;
  factionId: FactionId | null;
  role: string;
  personality: Personality;
  location: ActorLocation;
  /** Known chronicle event ids + rumor ids (epistemic store) */
  knowledgeEventIds: ChronicleEventId[];
  knowledgeRumorIds: RumorId[];
  status: 'active' | 'injured' | 'missing' | 'dead';
}

export interface FactionResources {
  influence: number;
  muscle: number;
  capital: number;
}

export type AgendaStatus = 'active' | 'completed' | 'failed' | 'abandoned';

export interface Agenda {
  id: AgendaId;
  factionId: FactionId;
  templateId: string; // pack template key
  title: string;
  targetNodeId: NodeId | null;
  targetFactionId: FactionId | null;
  step: number;
  status: AgendaStatus;
}

export interface Faction {
  id: FactionId;
  name: string;
  templateId: string;
  resources: FactionResources;
  controlledNodeIds: NodeId[];
  agendaIds: AgendaId[];
}

export interface Venue {
  id: VenueId;
  nodeId: NodeId;
  name: string;
  archetypeId: string; // pack archetype
  publicAccess: boolean;
}

export interface Node {
  id: NodeId;
  name: string;
  dials: PressureDials;
  tags: string[]; // derived atmospheric tags
  venueIds: VenueId[];
}

export interface Route {
  id: RouteId;
  fromNodeId: NodeId;
  toNodeId: NodeId;
  /** Segment cost baseline; modifiers apply at tick */
  travelSegments: number;
  status: RouteStatus;
}

export interface Rumor {
  id: RumorId;
  originEventId: ChronicleEventId | null;
  summary: string;
  biasFactionId: FactionId | null;
  currentNodeId: NodeId;
  strength: number; // decays over time
  createdTick: number;
}

export interface PublicWireItem {
  id: string;
  eventId: ChronicleEventId;
  headline: string;
  spinFactionId: FactionId | null;
  publishedTick: number;
}

export interface ChronicleEvent {
  id: ChronicleEventId;
  timestamp: SimTime;
  nodeId: NodeId | null;
  actorIds: ActorId[];
  factionIds: FactionId[];
  eventType: string;
  visibility: Visibility;
  summary: string;
  causedByEventId: ChronicleEventId | null;
}

export interface WorldPressureWeights {
  institutionalCorruption: number;
  factionVolatility: number;
  violenceCeiling: number;
  rumorVelocity: number;
}

export interface WorldConfig {
  packId: PackId;
  seed: number;
  name: string;
  scale: WorldScale;
  pressures: WorldPressureWeights;
  resolutionMode: SceneResolutionMode;
  bakeYears: number;
}

export interface WorldState {
  id: WorldId;
  config: WorldConfig;
  time: SimTime;
  nodes: Record<NodeId, Node>;
  routes: Record<RouteId, Route>;
  venues: Record<VenueId, Venue>;
  factions: Record<FactionId, Faction>;
  agendas: Record<AgendaId, Agenda>;
  actors: Record<ActorId, Actor>;
  ties: Record<TieId, Tie>;
  rumors: Record<RumorId, Rumor>;
  publicWire: PublicWireItem[];
  chronicle: ChronicleEvent[];
}

/** Player persona — blank slate; stored with save, not flavor-hardcoded */
export interface Persona {
  name: string;
  appearance: string;
  privateNotes: string;
  attributes?: {
    nerve: number;
    streetwise: number;
    leverage: number;
    presence: number;
    grit: number;
  };
  actorId: ActorId; // persona is also an Actor in the graph
  startingNodeId: NodeId;
  startingVenueId: VenueId;
}
```

Dice resolution (Phase 3): deterministic 3-tier outcomes — `clean_success` | `success_at_cost` | `hard_failure` — rolled **before** NanoGPT narrates.

---

## 7. Seeded PRNG & Web Worker — Approved (Phase 0)

### PRNG

- Module: `src/sim/rng.ts`
- Algorithm: **mulberry32** (fast 32-bit) wrapping a `Rng` interface; `hashSeed(string | number) → u32` for world seed normalization.
- API:

```ts
export interface Rng {
  /** [0, 1) */
  next(): number;
  int(minInclusive: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  /** Derive a child stream (genesis, factions, movement, rumors, …) */
  fork(streamId: string): Rng;
}

export function createRng(seed: number): Rng;
export function hashSeed(seed: string | number): number;
```

- Every system takes `rng: Rng` as an argument (or reads from a tick context that holds the active stream). **No module-level RNG singleton that reads wall-clock time.**

### State fingerprints (`src/sim/hashState.ts`)

- `hashWorldState(state: WorldState): string` — stable hex fingerprint over canonical JSON (sorted keys).
- Used by Vitest seed snapshot tests and by the worker `SNAPSHOT` response.
- Persistence (Phase 1) stores the serializable `WorldState` blob; hashes detect drift / verify round-trips.

### Worker architecture

```
src/worker/simWorker.ts     # worker entry; message loop
src/worker/protocol.ts      # request/response discriminated unions
src/ui/simClient.ts         # main-thread proxy (Worker + inline test transport)
```

**Message kinds:**

| Request | Purpose |
| :---- | :---- |
| `LOAD_PACK` | Validate & cache World Pack JSON |
| `GENESIS` | Build graph, factions, actors from seed + config |
| `LOAD_STATE` | Replace live worker world (preview tweaks, Dexie restore) |
| `BAKE` | Run N years / ticks; stream Chronicle ticker progress |
| `TICK` | Advance one or more segments (used by baker & UI) |
| `SNAPSHOT` | Return **both** a JSON-serializable `WorldState` **and** `hashState` fingerprint |
| `GET_CITY_BRIEF` | State of the City summary for Genesis / Loom |
| `TRAVEL` | Persona/actor route travel; ticks city for route cost |
| `PASS_TIME` | Action-driven rest / wait / lay-low segment advances |
| `WHISPER` | Loom: plant rumor or character/faction impulse |
| `CATALYST` | Loom: systemic district/faction shock |
| `FAST_FORWARD` | Loom macro FF with optional Auto-Pause watch triggers |
| `APPLY_SCENE_COMMIT` | Apply player-approved scene deltas atomically + Chronicle |

**`SNAPSHOT` contract (required):**

```ts
// Request
{ type: 'SNAPSHOT'; id: string }

// Response — always includes full cloneable state + fingerprint
{
  type: 'SNAPSHOT_RESULT';
  id: string;
  state: WorldState;      // structured-clone / JSON-serializable
  hash: string;           // from hashWorldState(state)
}
```

Do not ship hash-only snapshots as the sole persistence path—Dexie/export need the full `WorldState`. Hashes are for tests, ETag-style checks, and quick equality.

Progress events: `BAKE_PROGRESS` with latest major Chronicle lines for the ticker UI (Phase 1 consumes; Phase 0 tests can assert event stream).

Worker owns the live `WorldState` in memory; main thread persists via Dexie in Phase 1+.

---

## 8. World Pack Schema — Approved (Phase 0)

File: `src/packs/modern-metro.json` (and later packs). Validated by `src/sim/pack/schema.ts` + Vitest.

Top-level shape:

```json
{
  "id": "modern-metro",
  "version": 1,
  "displayName": "Modern Metro",
  "labels": {
    "node": "District",
    "route": "Transit Route",
    "venue": "Venue",
    "faction": "Faction",
    "actor": "Person",
    "agenda": "Agenda",
    "rumor": "Street Rumor",
    "publicWire": "Public Wire",
    "chronicle": "Chronicle",
    "daySegments": ["Morning", "Afternoon", "Evening", "Late Night"],
    "pressureDials": ["Police Heat", "Prosperity", "Street Tension", "Control Stability"],
    "resources": ["Influence", "Muscle", "Capital"]
  },
  "scales": {
    "compact": { "nodeCount": 8 },
    "standard": { "nodeCount": 10 },
    "sprawling": { "nodeCount": 12 }
  },
  "bakePresetsYears": [1, 3, 5],
  "namePools": {
    "city": ["…"],
    "node": ["…"],
    "venue": ["…"],
    "actorFirst": ["…"],
    "actorLast": ["…"],
    "faction": ["…"]
  },
  "venueArchetypes": [
    {
      "id": "dive_bar",
      "label": "Neighborhood Dive Bar",
      "publicAccess": true,
      "tags": ["nightlife", "rumor_hub"]
    }
  ],
  "factionTemplates": [
    {
      "id": "city_hall",
      "namePoolKey": "faction",
      "defaultName": "City Hall",
      "startingResources": { "influence": 70, "muscle": 20, "capital": 55 },
      "agendaTemplateIds": ["capture_logistics", "discredit_rival"]
    }
  ],
  "agendaTemplates": [
    {
      "id": "capture_logistics",
      "title": "Capture Dockside Logistics",
      "steps": 3,
      "incompatibleWith": ["crack_down_distribution"]
    }
  ],
  "personalityDefaults": {
    "ambition": [30, 80],
    "loyalty": [20, 90],
    "ruthlessness": [10, 85],
    "caution": [15, 80]
  },
  "behaviorTags": ["soft-spoken", "volatile", "methodical", "theatrical"],
  "actorCountRange": { "compact": [60, 80], "standard": [80, 100], "sprawling": [100, 120] },
  "graph": {
    "minDegree": 2,
    "maxDegree": 4,
    "bidirectionalRoutes": true
  },
  "rumor": {
    "baseDecayPerSegment": 0.02,
    "distortAcrossFactionChance": 0.15
  },
  "voiceProfile": {
    "genre": "grounded_modern_noir",
    "rules": [
      "No cheesy melodrama",
      "Concrete sensory detail over purple prose",
      "Respect outcome locks and epistemic limits"
    ]
  }
}
```

Modern Metro v1 default blocs (from brief): City Hall, Metro PD / Task Force, Port & Transit Union, two rival crime syndicates, Corporate / Media Developer Bloc.

---

## 9. Time & Perspective (Gameplay Contract)

- **Segments:** Morning → Afternoon → Evening → Late Night; advance only on player actions / Pass Time / travel.
- **Travel:** Route cost in segments (`routeTravelCost`); worker `TRAVEL` ticks whole city concurrently via `tickSegments` (NPC arrivals resolve mid-travel).
- **Pass Time:** `PASS_TIME` kinds — `segments`, `until_segment`, `rest_until_morning`, `pass_days`, `lay_low`.
- **Eye Level vs The Loom:** fog of war vs omniscience (`src/sim/visibility.ts`); dual `Ctrl+K` via `searchWorld` (Persona Notebook vs Omniscient Index); Loom unlocks macro FF + Architect powers.
- **God Powers (pure sim, no AI):** `plantWhisper` / `dropCatalyst` / `fastForward` + Auto-Pause triggers (`faction_collapse`, `major_conflict`, `heat_threshold`, `tension_threshold`, `chronicle_event`).

---

## 10. AI Bridge (Phase 3 — complete)

### Zero App-Level Sanitization (house rule)

Crucible is a private, local-first fiction sandbox. App code **never** filters, censors, euphemizes, moralizes, or scrubs user input, model output, Author's Notes, Fate Nudges, or commit deltas. Content limits belong strictly to the user's chosen NanoGPT model.

### Pipeline

1. **Briefing compiler** (`src/sim/briefing.ts`, local, 0 tokens) — pack `voiceProfile` + always-on `GROUNDED_PROSE_RULES`, location/pressure tags, per-NPC packets (strict `knowledgeEventIds` / `knowledgeRumorIds` isolation), optional Outcome Lock + Author's Note / Fate Nudge (verbatim).
2. **Dice** (`src/sim/dice.ts`) — seeded 3-tier `clean_success` | `success_at_cost` | `hard_failure`; respects `resolutionMode`; roll **before** prose; inject Outcome Lock.
3. **Streaming scene** (`src/services/nanogptService.ts` + `src/ui/scene/`) — SSE with cancel (partial text preserved), swipe/rewrite, multi-NPC speaker select, narrator / time-jump beats.
4. **End-of-scene commit** — `commitParser` JSON extraction → **Commit Sheet** → worker `APPLY_SCENE_COMMIT` → Dexie autosave.
5. **On-demand Chronicler** — front-page news, street digest, private journal; user-initiated only.

API: `https://nano-gpt.com/api/v1` (optional Vite proxy `/nano-gpt`). Key: Dexie `kv.nanogpt_api_key` only.

---

## 11. Persistence & Sync (Phase 1 / 4)

### Dexie (`src/db/`) — Phase 1 complete

- DB name: `crucible_pwa`
- Tables: `worlds` (meta), `snapshots` (`WorldState` + hash), `chronicles`, `settings`, `personas`, `kv`
- API: `saveWorld` / `listWorlds` / `loadWorldState` / `loadPersona` / `deleteWorld` / `updateResolutionMode`
- KV helpers: `getKv` / `setKv` — secrets via `SECRET_KV_KEYS` (`nanogpt_api_key`, `sync_token`, `sync_passphrase`)
- Backup format: `crucible_backup_v1` (`exportBackup` / `parseBackupJson` / `importBackup`) — **never** includes secret kv
- Tests: `fake-indexeddb` + `openTestDb()` / `closeTestDb()`

### Sync — Phase 4 complete

- Protocol id: `crucible_sync_v1` (plain) or envelope `crucible-sync-encrypted` (AES-256-GCM, PBKDF2-SHA-256)
- Client: `src/sync/` — `readSyncPayload` / `applySyncPayload` / `encodeRemote` / `decodeRemote` / `syncPush` / `syncPull`
- Secrets: `SECRET_KV_KEYS` never in payload; token/passphrase stored separately from `cloud_sync_config`
- Workers: `wrangler.toml` → `crucible` (static `dist/`; supports Cloudflare Workers Builds auto-deploy on `main`); `worker/wrangler.toml` → `crucible-sync` (R2 `BUCKET`)
- Deploy: `npm run deploy` · `npm run deploy:sync` · setup notes in [`docs/cloudflare-setup.md`](./docs/cloudflare-setup.md)
- Manual Push/Pull only (no auto-sync); Pull confirms overwrite; ETag `If-Match` / first upload `If-None-Match: *`

### Companion Mode — Phase 4 complete

- `src/ui/companion/` — City Digest, Pocket Dossiers, Quick Loom Notes/Nudges, Pocket Scene
- Layout switch via `useCompanionLayout` (≤820px auto + header toggle); still same `/world/:worldId` + Dexie + `simClient`
- Digest builder `buildCityDigest` respects Eye Level vs Loom visibility filters

---

## 12. Visual Identity (v1 Default)

Warm literary noir: espresso/charcoal surfaces, bone/parchment type, muted amber/brass accents, hairline borders, generous reading line-height. All via semantic CSS variables for a future Theme Studio (post-v1).

---

## 13. Related Docs

| Doc | Role |
| :---- | :---- |
| [`CONCEPT_BRIEF.md`](./CONCEPT_BRIEF.md) | Locked vision & kickoff contract |
| [`AGENTS.md`](./AGENTS.md) | Agent/contributor conventions |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | Phase milestones & exit gates |
| [`README.md`](./README.md) | Human entry point |

---

## 14. Commands, Layout & Test Status (Phase 4 complete)

### Commands

```bash
npm run dev          # Vite HMR
npm run build        # tsc -b && vite build
npm run test         # vitest run
npm run test:watch   # vitest
npm run typecheck    # tsc -b
npm run deploy       # build + wrangler deploy (crucible PWA)
npm run deploy:sync  # deploy crucible-sync with local CORS allow-list
```

### Sim, worker, persistence & UI map

| Path | Role |
| :---- | :---- |
| `src/sim/types.ts` | Core branded types + `WorldState` + `Persona` |
| `src/sim/rng.ts` | mulberry32 + `fork` / `hashSeed` |
| `src/sim/ids.ts` | `makeId` (genesis) + `stableId` (tick/bake/persona) |
| `src/sim/hashState.ts` | `hashWorldState` + `cloneWorldState` |
| `src/sim/pack/*` | `packTypes`, `validatePack`, `loadPack` |
| `src/packs/modern-metro.json` | Modern Metro v1 pack |
| `src/sim/genesis/*` | Graph, factions/agendas, actors/ties, `runGenesis` |
| `src/sim/systems/*` | Chronicle, pressure, movement, agendas/conflicts, rumors, publicWire |
| `src/sim/tick.ts` | Action-driven segment stepping |
| `src/sim/bake.ts` | Multi-year history bake + progress callback |
| `src/sim/cityBrief.ts` | State of the City summary |
| `src/sim/persona.ts` | `placePersona`, venue occupancy helpers |
| `src/sim/actions/*` | Travel, pass-time, whisper/catalyst, fast-forward + auto-pause |
| `src/sim/visibility.ts` | Eye Level fog vs Loom omniscience filters |
| `src/sim/search.ts` | Dual-mode Ctrl+K index (`searchWorld`) |
| `src/sim/dice.ts` | Seeded 3-tier dice + Outcome Lock text |
| `src/sim/briefing.ts` | Scene / Chronicler briefing compiler (0 tokens) |
| `src/sim/actions/sceneCommit.ts` | Atomic apply of approved scene deltas |
| `src/services/nanogptService.ts` | NanoGPT HTTPS + SSE stream/cancel + model catalog (`fullCatalog` option) + credit/subscription check |
| `src/services/nanogptModels.ts` | Pure NanoGPT model catalog types, capability/provider/category filters, and usage formatters |
| `src/services/commitParser.ts` | Structured commit JSON parse/validate (no sanitization) |
| `src/worker/protocol.ts` | Request/response unions; snapshots = state + hash |
| `src/worker/simWorker.ts` | Phase 0–3 messages including `APPLY_SCENE_COMMIT`; message loop only inside Dedicated Worker (`importScripts` guard) |
| `src/ui/simClient.ts` | Main-thread worker proxy (`createDefault` / `createInline`) |
| `src/db/*` | Dexie `crucible_pwa`, save slots, backup v1, kv; `patchIdb.ts` before Dexie (Brave `userAgentData` + `databases()` timeout) |
| `src/ui/genesis/*` | 5-step World Genesis Studio |
| `src/ui/home/Home.tsx` | Save-slot list + backup import/export |
| `src/ui/settings/*` | Corner-gear Settings overlay hub (`SettingsPanel`, `ApiSettingsSection`, `ModelBrowseSheet`, `SyncSettingsSection`, `samplingPresets.ts`) |
| `src/ui/scene/*` | SceneWorkspace, CommitSheet, ChroniclerPanel |
| `src/ui/world/*` | Command Deck split-pane cockpit: TopBar, HereAndNow, LivingAtlas, ChroniclePanel, FactionsPeoplePanel, LoomPanel, EntityStack, CommandPalette |
| `src/ui/companion/*` | Companion shell + Digest / Dossiers / Notes / Pocket Scene |
| `src/sync/*` | `crucible_sync_v1` client, AES envelope, manual Push/Pull |
| `wrangler.toml` / `worker/` | Cloudflare PWA host + R2 sync Worker |

### Routes

| Path | Screen |
| :---- | :---- |
| `/` | Home — worlds + backup |
| `/genesis` | World Genesis Studio |
| `/world/:worldId` | Command Deck (playable sandbox) |

### Clock & bake constants

- `SEGMENTS_PER_DAY = 4`, `DAYS_PER_YEAR = 365` (`src/sim/constants.ts`)
- Bake runs `years * 365 * 4` segment ticks; emits `BAKE_PROGRESS` once per completed year

### Worker message results

| Request | Result |
| :---- | :---- |
| `GENESIS` / `LOAD_STATE` / `TICK` / `BAKE` / `SNAPSHOT` | Always include serializable `WorldState` + `hash` (except progress events) |
| `BAKE` | Zero+ `BAKE_PROGRESS` then `BAKE_RESULT` |
| `GET_CITY_BRIEF` | `CITY_BRIEF_RESULT` with `CityBrief` |
| `TRAVEL` | `TRAVEL_RESULT` — state + hash + `segmentsAdvanced` / arrival ids |
| `MOVE_VENUE` | `MOVE_VENUE_RESULT` — state + hash + `nodeId` / `venueId` |
| `PASS_TIME` | `PASS_TIME_RESULT` — state + hash + `segmentsAdvanced` |
| `WHISPER` | `WHISPER_RESULT` — state + hash + `eventId` / `rumorId` |
| `CATALYST` | `CATALYST_RESULT` — state + hash + `eventId` |
| `FAST_FORWARD` | `FAST_FORWARD_RESULT` — state + hash + pause metadata |
| `APPLY_SCENE_COMMIT` | `APPLY_SCENE_COMMIT_RESULT` — state + hash + `eventId` / `appliedDeltaIds` |

### Test counts

**Updated:** 2026-12-10 — **81 tests / 25 files passing** (`npm run test`), zero TypeScript strict errors (`npm run typecheck`). Root-cause fix for Brave Home leak: `simWorker.ts` must not bind `onmessage` on `window` (guard via `importScripts`); see `simWorker.guard.test.ts`.  
Includes Phase 0–4 suite plus Home `/` desktop render-stability, `nanogptModels.test.ts` (5 tests), `samplingPresets.test.ts` (3 tests), `GenesisStudio.test.tsx` (2 tests), `systems.test.ts` (4 tests including no `actor_transit` chronicle spam and multi-year agenda cycling), and `WorldHub.render.test.tsx` (split-pane cockpit & Loom auto-focus).
