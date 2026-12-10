# **Crucible — Master Concept Brief**

**Document Purpose:** Canonical vision, architectural blueprint, design boundaries, and kickoff contract for **Crucible**. Place this file (exported as `CONCEPT_BRIEF.md`) into the root of a fresh repository before initializing AI coding agents (Cursor / Antigravity) to generate `AGENTS.md`, `PROJECT_REFERENCE.md`, `docs/ROADMAP.md`, and the initial codebase scaffold.Status: Pre-Phase 0 Concept Lock · Target Platform: Desktop-first PWA (with responsive mobile Companion Mode) · **Owner Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, Dexie (IndexedDB), Web Workers, Vitest, Cloudflare Workers \+ R2 (optional sync), NanoGPT (on-demand prose)

# **1\. Executive Vision & Core Philosophy**

**Crucible** is a personal, local-first, deterministic living-world simulation and ground-level interactive roleplay application. It blends the emergent systemic depth of *Dwarf Fortress* (specifically its history generation and *Adventure/Legends* spirit) with rich, character-driven roleplay—without falling into the two traps that normally ruin both genres:

* **The Pure-LLM Trap (Context Drift & Hallucination):** Asking a language model to track hundreds of characters, faction politics, physical locations, and multi-month timelines inevitably collapses into hallucinated canon, broken summaries, and "yes-man" compliance—even with massive context windows.  
* **The Dwarf Fortress Trap (Overkill & Stiff Prose):** Simulating fluid dynamics, individual clothing wear, and granular logistics creates massive engineering overhead while still delivering stiff, procedural template text.

## **The Crucible Golden Rule: Strict Separation of Truth and Voice**

* **The Deterministic Engine Owns 100% of Canonical Truth:** Who is alive, where every character physically is, what factions are scheming, who owes whom a favor or blood debt, how district tension is shifting, and which rumors have reached which neighborhood are all tracked mathematically in a local, deterministic TypeScript simulation engine. Zero LLM hallucination can corrupt world state.  
* **NanoGPT Is Strictly the Voice Box & Prose Painter:** The AI runs **only on explicit user demand**—never passively in the background while the world ticks. When you step into a room to talk to an NPC, the local engine compiles a razor-sharp factual briefing card of what is true right now (and strictly what that specific NPC knows), and NanoGPT turns those hard facts into believable, living human dialogue and literary prose.  
* **Setting-Agnostic Core, Grounded First World:** The underlying simulation engine knows zero genre flavor. Genre, lexicon, naming rules, time scales, and narrator tone live inside swappable **World Pack** JSON definitions. **Version 1 launches with a grounded Modern Metro / Noir city pack** to prove the drama math without fantasy tropes, while keeping the architecture cleanly extensible for medieval feudalism, Tolkien-esque mythic fantasy, or custom worlds later.

# **2\. Architecture, Hardware & Plumbing Model**

Crucible is designed as a **desktop/laptop-first Progressive Web App (PWA)** built for rapid AI-agent iteration—explicitly avoiding heavy native build toolchains (no Flutter, no Android SDK, no Rust/C++ linker friction).

## **Target Hardware & Performance Envelope**

* **Primary Machine:** Windows 11 Pro laptop (Dell Latitude 7400 — Intel Core i7-8665U, 4 cores / 8 threads, 32 GB RAM) running Chrome or Edge.  
* **Secondary Devices (Companion Mode):** Android smartphone and tablet accessing the exact same deployed PWA URL—no separate mobile codebase.

## **The Three-Layer Plumbing Separation**

Understanding where compute, storage, and AI live is mandatory for all future engineering decisions:

| Layer | Where It Runs | Responsibility | Cost / Network Limits |
| :---- | :---- | :---- | :---- |
| **UI & Local Database** | User's browser main thread \+ IndexedDB (Dexie 4\) | React 19 UI, interactive SVG/Canvas maps, dossiers, search, scene chat, local multi-world saves, JSON backup/restore. | 100% local, offline-capable, zero limits. |
| **Simulation Engine (Web Worker)** | Dedicated local browser **Web Worker** thread (`src/sim/`) | Seeded RNG, World Genesis history baking, faction AI, NPC movement, rumor routing, pressure dials, dice resolution, Chronicle writes. **Zero React/DOM imports.** | 100% local CPU/RAM on user's laptop; zero network calls; fast Vitest execution. |
| **Cloudflare (Hosting \+ Optional Sync)** | Cloudflare Workers \+ R2 (identical pattern to `Anima-PWA`) | Serves static PWA bundle (`dist/`). Optional **manual** Push/Pull cloud sync (`crucible_sync_v1`) to move worlds between laptop and phone. | Only pinged on page load or manual Push/Pull; well inside free tier. |
| **NanoGPT (On-Demand AI)** | Direct browser HTTPS to `https://nano-gpt.com/api/v1` (with optional Vite dev proxy fallback) | Streaming NPC scene dialogue, scene-to-state mutation proposals, on-demand city digests, news articles, and atmosphere painting. | User's local API key; zero background token burn; strictly user-initiated. |

## **Technology Stack (Proven Baseline)**

| Layer | Technology | Notes |
| :---- | :---- | :---- |
| UI Framework | React 19 \+ TypeScript (strict mode) | Familiar agent-native stack with instant HMR. |
| Bundler & PWA | Vite \+ `vite-plugin-pwa` (Workbox) | Offline-capable installable desktop & mobile shell. |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`) | Semantic CSS color tokens from Day 1 for future Theme Studio. |
| Routing | `react-router-dom` 7 | Clean desktop & companion route structure. |
| Icons | `lucide-react` | Crisp monochrome stroke icons. |
| Persistence | Dexie 4 (IndexedDB — DB name `crucible_pwa`) | Stores worlds, snapshots, chronicles, settings, and local KV secrets. |
| Map & Visuals | Interactive SVG / HTML5 Canvas | Clean node-and-route district maps and relationship webs. No 3D/tile bloat. |
| Testing | Vitest | Mandatory unit tests \+ deterministic simulation seed snapshot tests. |

## **Security & Secrets Rules**

* NanoGPT API key lives **exclusively** in local IndexedDB `kv` (`nanogpt_api_key`).  
* Backups and Cloudflare R2 cloud sync snapshots **never** include API keys, sync tokens, or encryption passphrases.  
* Optional cloud sync supports AES-256-GCM passphrase encryption and ETag concurrency (manual Pull overwrites local; manual Push overwrites cloud—no silent auto-sync).  
* Never commit keys, local machine paths, personal hostnames, or `.env` files to Git.

# **3\. Top-Tier World Genesis Studio (First-Class Pillar)**

Because the player will inhabit a generated world for weeks or months, **World Genesis must feel rich, deliberate, and rewarding right out of the gate**—never a barebones debug form. Building this foundation thoroughly in early phases is an explicit priority.

## **The 5-Step World Creation Flow**

* **Step 1 — World Identity & Tuning**  
  * Select World Pack (v1 ships with **Modern Metro**; selector built around the generic World Pack contract).  
  * Name the city/world (with curated generator button), view/copy/override the deterministic **World Seed**, and choose **World Scale** (Compact: 8 districts / Standard: 10 districts / Sprawling: 12 districts).  
  * Adjust high-level **World Pressure Sliders** that feed directly into simulation weights (e.g., *Institutional Corruption*, *Faction Volatility*, *Violence Ceiling*, *Rumor Velocity*).  
* **Step 2 — Playstyle & Resolution Rules (Pre-Menu Decisions)**  
  * Select **Scene Resolution Mode** (can also be toggled later in World Settings as a safety valve):  
    * **Dice & Consequences (Simulation Mode):** Lightweight attributes (*Nerve, Streetwise, Leverage, Presence, Grit*) \+ deterministic 3-tier rolls (**Clean Success**, **Success at a Cost**, **Hard Failure**) executed *before* NanoGPT generates a reply so outcomes carry real mechanical weight and prevent AI yes-manning.  
    * **Pure Narrative (Story Mode):** Identical living simulation underneath; zero forced dice gates. Tension resolves purely through prose and locks into world state via end-of-scene review.  
    * **Hybrid / On-Demand ("Prompt Me"):** Narrative flow by default with an optional manual **Roll Fate** button whenever the player wants genuine uncertainty.  
* **Step 3 — Geography & Faction Preview (Optional Fine-Tuning)**  
  * Inspect the generated district node graph, transit connections, and the 5–6 generated power blocs before baking history.  
  * Allow quick tweaks (rename a district or faction, swap a starting agenda, nudge initial rivalries) or click **Reroll Layout** until the sandbox sparks curiosity.  
* **Step 4 — Pre-Game History Simulation ("The Chronicle Bake")**  
  * Configure bake length (e.g., 1, 3, or 5 simulated years for Modern Metro; scalable to decades/centuries for future historical/mythic packs).  
  * Execute the history bake inside the Web Worker with an atmospheric live **Chronicle Ticker** surfacing major turning points as they happen (*"Year 2, Autumn: Port Union strike stalls pier shipments; Vance Syndicate seizes Pier 9"*).  
  * Present a clean **State of the City Brief** (dominant factions, active feuds, hot districts, notable figures) with options to **Bake Another Year**, **Re-seed**, or **Enter the City**.  
* **Step 5 — Blank-Slate Persona Entry**  
  * The player creates their persona completely from scratch: Name, short appearance/vibe description, optional private notes, and (if Dice Mode is enabled) simple point distribution across the 5 core attributes.  
  * **Zero forced backstory, zero forced faction ties, zero pre-assigned debts.**  
  * **Anti-Blank-Screen Safeguard:** The player selects a **Starting District** and an accessible **Public Venue** (e.g., neighborhood dive bar, 24-hour diner, transit terminal, hotel lounge) to drop into. That venue is immediately populated by real simulated NPCs already reacting to the freshly baked city drama.

# **4\. The Lean Simulation Engine: 5 Pillars of Human Drama**

Crucible intentionally rejects Dwarf Fortress-level micro-simulation (no hunger/thirst meters, no individual inventory weight, no sock wear, no fluid mechanics). Every piece of simulation state exists strictly to generate **social, political, and narrative friction**.

## **Pillar 1: Factions & Competing Agendas (The Engine's Fuel)**

* Each world runs **5–6 major power blocs** (Modern Metro v1 defaults: *City Hall*, *Metro PD / Task Force*, *Port & Transit Union*, *Two Rival Crime Syndicates*, and a *Corporate / Media Developer Bloc*).  
* Each faction maintains resources (abstracted as *Influence*, *Muscle*, *Capital*), controlled districts, and **1–2 active multi-step Agendas** (e.g., *Capture Dockside Logistics*, *Discredit a Council Rival*, *Crack Down on Street Distribution*, *Launder a Rezoning Deal*).  
* When two factions pursue incompatible agendas in the same district, the engine deterministically generates escalating conflicts—strikes, raids, blackmail leaks, territory flips, uneasy truces, or targeted hits.

## **Pillar 2: Characters & The Social Web**

* Lean, ECS-lite actor records (\~60–120 tracked named characters in v1) so saves stay compact and ticks run in milliseconds.  
* **Personality Vectors (0–100):** *Ambition*, *Loyalty*, *Ruthlessness*, *Caution* (plus 1–2 short behavioral tags for NanoGPT speech color).  
* **Physical Presence & Transit:** Every NPC has an exact current state—either at a specific District \+ Venue, or actively in transit along a Route with an arrival timestamp. NPCs physically move to pursue goals; they do not teleport.  
* **Directed Relationship Ties:** Pairs of actors hold directional ties (*Trust*, *Fear*, *Debt*, *Grudge*, *Alliance*) paired with short causal memory stamps (e.g., *"Refused bailout during Year 2 Dock Strike"*). A ruthless, ambitious lieutenant with low loyalty toward a weakened boss will organically plot a coup.

## **Pillar 3: Two-Speed Information & Per-Character Knowledge (The Secret Sauce)**

* **Public Wire (News):** Major public events propagate city-wide rapidly, but carry institutional spin/sanitization based on who holds media or political influence (*"Warehouse blaze ruled electrical"*).  
* **Street Rumors:** Unfiltered, messy, or biased accounts travel district-to-district along connected transit routes over time. Rumors decay, distort slightly across faction lines, and linger in specific venues (*"Vance's crew torched Pier 4 after the foreman skimmed"*).  
* **Strict Per-NPC Epistemic Isolation:** Each actor only knows events they witnessed, briefings from their faction, public wire stories, and rumors that have physically reached their location. When you talk to an NPC, they genuinely do not know what happened across town an hour ago—and may hold false assumptions or deliberately lie to you.

## **Pillar 4: District Pressure Dials (Abstracted Economy & Atmosphere)**

* Instead of supply-chain math, every district tracks **4 pressure dials (0–100)**:  
  * **Police Heat** (patrol density, checkpoints, informant nervousness)  
  * **Prosperity** (cash flow, open venues, desperation level)  
  * **Street Tension** (flashpoint risk, gang visibility, civilian hostility)  
  * **Control Stability** (how firmly the dominant faction holds turf)  
* Events push dials; dials trigger atmospheric district tags (e.g., *Lockdown Patrols*, *Strike Picket*, *Booming Nightlife*, *Turf War Simmering*) that automatically feed into scene briefings and map overlays.

## **Pillar 5: The Chronicle (Append-Only Receipts)**

* Every meaningful state change writes an immutable, timestamped, structured record to the Chronicle (`id`, `timestamp`, `districtId`, `actorIds`, `factionIds`, `eventType`, `visibility: 'public' | 'street' | 'secret'`, `summary`, `causedByEventId`).  
* This single append-only ledger powers: the timeline scrubber, the `Ctrl+K` search, the Companion Phone Digest, nested tooltips, and NanoGPT scene briefings.

# **5\. Core Gameplay Loop, Time & God Powers**

## **Action-Driven Time (Zero Background Race Conditions)**

The simulation never mutates unpredictably while the player is reading menus or writing a scene reply. Time moves strictly on player intent:

* **Day-Segment Clock:** Days advance in clean narrative blocks: **Morning → Afternoon → Evening → Late Night**.  
* **Local Actions:** Conversing with an NPC costs zero macro time (or optionally 1 segment upon scene wrap). Exploring venues, gathering street word, or resting advances 1 segment.  
* **Route Travel:** Moving from District A to District B along a route consumes realistic transit time (1+ segments depending on distance, congestion, or blockades). The Web Worker ticks the entire city forward concurrently—moving NPCs along their own routes and rolling for mid-transit encounters or checkpoints.  
* **Pass Time Controls:** Explicit HUD actions to *Wait Until Evening*, *Rest Until Tomorrow*, *Pass 3 Days*, or *Lay Low for a Week*.

## **Dual Perspective Toggle: Eye Level vs. The Loom**

A single persistent toggle in the top header switches perspective cleanly (automatically pausing any active fast-forward):

| Aspect | Eye Level (Mortal Mode) | The Loom (Architect / God Mode) |
| :---- | :---- | :---- |
| **Fog of War** | Strict. You see only your district, public news, and intel/rumors you have personally uncovered. | Lifted completely. Live NPC locations, transit ETAs, hidden faction agendas, secret ties, and heatmaps. |
| **Search (`Ctrl+K`)** | **Persona Notebook:** Shows *"Last Known Location & Rumors"* for any name/faction. Tracking someone becomes active gameplay. | **Omniscient Index:** Instant live coordinates, filters by faction/district/status, and direct jump-to-entity inspection. |
| **Time Controls** | Segment/day travel and lay-low skips. | **Macro Time Levers:** Fast-forward weeks/months with **Auto-Pause Watch Triggers** (e.g., stop if a faction collapses, a major hit occurs, or heat spikes on your persona). |

## **Intuitive Narrative God Powers (Inside The Loom)**

Avoid dry spreadsheet sliders where possible; expose Architect powers as **narrative interventions** that the deterministic engine converts into concrete state mutations:

* **Whisper / Plant a Seed:** Select an NPC or district and inject an impulse or rumor (*"Make Captain Morales suspicious of his deputy"*, *"Drop a rumor on the Docks that the Syndicate is short on cash"*). The sim absorbs the seed and plays out the fallout organically over subsequent ticks.  
* **Drop a Catalyst:** Trigger a systemic shock in a district or faction (a sudden task-force sweep, a leaked scandal, a power outage, a major assassination, a market freeze) and watch the city adapt.  
* **Subtle In-Scene Fate Nudge (Available in Eye Level):** Optional lightweight Narrator/Director instruction mid-scene (e.g., *"A rival fixer walks through the door right now"*) to steer dramatic timing without breaking roleplay immersion.  
* **Director's Cut Scene (Post-v1 / Phase 5):** Pull any two off-screen NPCs into an AI-narrated POV scene and commit the resulting fallout back into the world state.

# **6\. Navigation, UI Aesthetic & Companion Experience**

## **Navigation: Dynamic Node-and-Route Graph \+ Cascading Drill-Down**

No bloated 3D engines or tile-walking animations. Prioritize a tactile, fast, information-rich interface:

* **Interactive City Map (SVG / Canvas):** Displays districts as styled nodes linked by clickable transit routes showing travel cost, route status (*Clear*, *Checkpoint*, *Blockaded*, *High Risk*), and optional overlay lenses (Faction Control, Police Heat, Street Tension).  
* **Hierarchical Drill-Down Panel:** Selecting a district smoothly drills into **District Overview → Venues** (e.g., *O'Malley's Bar*, *Pier 9 Dispatch*, *City Hall Annex*) → **Who's Here Right Now** (live dynamic list of present NPCs \+ current activity) → **Character Dossier / Enter Scene**.  
* **Nested Tooltips:** Every character name, faction badge, district name, or Chronicle event reference acts as a rich inline link. Hovering reveals a concise summary card; hovering a link *inside* that card stacks a deeper inspection card without losing screen context.  
* **Universal Command Palette (`Ctrl+K`):** Instant fuzzy search across characters, factions, districts, venues, rumors, and Chronicle entries—automatically respecting Eye Level vs. The Loom visibility rules.

## **Visual Identity (v1 Default)**

* **Warm Literary Noir Palette:** Start with a grounded, comfortable warm aesthetic—deep espresso/charcoal surfaces, warm bone/parchment typography, muted amber/burnished brass primary accents, subtle hairline borders, and generous reading line-height.  
* **Clean Token Architecture:** Define all colors and typography through semantic CSS variables from Day 1 so a future **Theme Studio** (explicitly deferred out of v1 scope) can swap palettes cleanly without refactoring components.

## **Responsive Phone & Tablet Companion Mode (Same PWA, Zero Second App)**

When opened on narrow viewports (mobile/tablet), Crucible automatically presents a focused **Companion Layout** rather than shrinking desktop panels:

* **The City Digest:** An in-universe briefing feed blending local news headlines (Public Wire) with encrypted street tips (Rumors) summarizing recent world ticks.  
* **Pocket Dossiers:** Fast mobile-friendly wiki for browsing known characters, faction rosters, relationship ties, and district conditions.  
* **Quick Loom Notes & Nudges:** Drop queued notes or Architect seeds while away from the laptop, or run a lightweight 1-on-1 scene with a nearby NPC, then hit **Push to Cloud** so the desktop picks it up next session.

# **7\. The AI Bridge: Deterministic Briefing → Live Prose → Reviewed Commits**

To permanently solve the long-roleplay summarization headache while keeping token spend low and predictable:

## **Step A: Deterministic Scene Briefing Compiler (Local, Zero Tokens)**

When the player initiates a scene at a venue with one or more NPCs, local TypeScript code assembles a tight, structured system prompt (\~500–900 tokens total):

* **Active World Pack Voice Profile** (grounded modern noir prose rules; no cheesy melodrama).  
* **Exact Location State** (district, venue, time of day, active pressure dial tags like *High Police Heat*).  
* **Per-NPC Packet** (personality vectors, role, current goal, exact relationship ties to the player with causal stamps, and **strictly only** the rumors/facts present in that NPC's knowledge store).  
* **Mechanical Outcome Lock (if Dice Mode triggered):** When a risky action triggers a check, the Web Worker rolls deterministically *first* and injects an authoritative directive (e.g., *"OUTCOME LOCK: Success at a Cost — The detective buys the alibi, but notices your bruised knuckles and starts watching your car"*). NanoGPT narrates the outcome faithfully rather than deciding whether you succeed.

## **Step B: Live Scene Interaction (Streaming NanoGPT)**

* Streaming SSE completions via `nanogptService` with clean mid-stream cancellation, message swipe/rewrite, and optional Fate Nudge.  
* Because the simulation holds permanent memory, individual scenes stay crisp and focused—no need to feed 300-message rolling histories into the prompt.

## **Step C: End-of-Scene World Commit (Review-Before-Apply)**

* When the player ends a scene (or clicks **Commit to World**), a single user-triggered structured JSON extraction call analyzes the scene transcript and proposes concrete deterministic state deltas:  
  * Relationship tie updates (e.g., *Marcus Vance: Trust \+15, Debt owed to player*).  
  * New rumors learned by the player or leaked to an NPC.  
  * Physical/status consequences (e.g., *Player injured*, *NPC fled to Industrial Belt*, *Police Heat \+12 in Old Quarter*).  
  * One clean Chronicle entry summarizing what occurred.  
* **Non-Negotiable Policy:** Mutations are **never** silently written by AI. The player sees a clean **Review & Apply Commit Sheet** to check, tweak, or reject individual deltas before the Web Worker atomically commits them to the world database.

## **On-Demand Chronicler Buttons (Outside Scenes)**

Optional, strictly user-initiated prose actions available from the Chronicle or Dossiers:

* *Write Front-Page News Story* (from recent Public Wire events).  
* *Compile Street Digest* (for the phone Companion feed).  
* *Inspect Private Journal Entry* (in-character reflection grounded strictly in an NPC's ties and memories).

# **8\. World Pack Ontology Contract (Future-Proofing)**

To guarantee Crucible can later support medieval feudal politics, Tolkien-esque mythic ages, or custom user-authored worlds without rewriting engine code, **strictly forbid hardcoding modern terminology inside `src/sim/`**:

* **Engine Primitives (`src/sim/`):** `World`, `Node` (District/Region), `Route`, `Venue`, `Faction`, `Actor`, `Agenda`, `Tie`, `Rumor`, `PressureDial`, `ChronicleEvent`.  
* **World Pack JSON (`src/packs/modern-metro.json`):** Supplies display labels (`Node` → *District*, `PressureDial[0]` → *Police Heat*), name pools, venue archetypes, faction templates, agenda templates, time-unit labels (*Morning/Afternoon/Evening/Late Night*), and the NanoGPT Narrator Voice Profile.

# **9\. Phased Implementation Roadmap & Exit Gates**

Every phase must ship with passing Vitest suites, zero TypeScript strict errors, and updated living documentation before advancing.

## **Phase 0 — Repo Foundation, Living Docs & Headless Clockwork**

* **Deliverables:** Initialize Vite \+ React 19 \+ TypeScript (strict) \+ Tailwind 4 \+ Dexie \+ Vitest repo. Establish `AGENTS.md`, `PROJECT_REFERENCE.md`, `docs/ROADMAP.md`, and `README.md`. Implement pure-TS `src/sim/` engine inside a Web Worker: seeded PRNG, World Pack contract, Modern Metro v1 pack, district/route graph generator, 5–6 factions with agenda state machines, 60–100 actors with ties & movement, two-speed news/rumor propagation, 4 district pressure dials, Chronicle log, and multi-year history baker.  
* **Exit Gate:** Deterministic Vitest suite generates a 3-year Modern Metro world in under 2 seconds, reproducing identical histories per seed and organically producing faction clashes, betrayals, NPC travel, and rumor spread across districts.

## **Phase 1 — Top-Tier World Genesis Studio & Local Persistence**

* **Deliverables:** Dexie schema (`crucible_pwa`), multi-world save slot management, JSON backup export/import, and the full 5-step **World Genesis Studio** (identity & pressure sliders, Dice/Narrative/Hybrid resolution selector, interactive geography & faction preview/tweak screen, live Web Worker Chronicle Bake ticker \+ State of the City summary, Blank-Slate Persona creator \+ starting district/venue picker).  
* **Exit Gate:** User can craft, tune, preview, bake, inspect, re-roll, and enter a living city as a blank-slate persona; refresh browser or export/import JSON with zero data loss.

## **Phase 2 — Command Deck UI, Living Atlas, Action Time & The Loom**

* **Deliverables:** Warm literary noir desktop-first Command Deck, interactive SVG/Canvas node-and-route district map with overlay lenses, hierarchical drill-down (District → Venue → Present NPCs → Dossier), action-driven time & route travel with concurrent NPC movement, **Eye Level vs. The Loom** toggle, dual-mode `Ctrl+K` Command Palette, nested entity tooltips, Chronicle timeline viewer, and core God Powers (*Whisper/Seed*, *Drop Catalyst*, *Auto-Pause Fast-Forward*).  
* **Exit Gate:** Fully playable deterministic sandbox—travel routes, track moving NPCs via rumors vs. God Mode omniscience, fire Architect interventions, advance time, and observe authentic systemic ripple effects with zero AI calls required.

## **Phase 3 — The NanoGPT Voice Box, Dice Engine & World Commit Loop**

* **Deliverables:** NanoGPT client (`nanogptService` with local API key security, searchable model picker, streaming SSE \+ cancel, optional Vite dev proxy), deterministic **Scene Briefing Compiler** enforcing per-NPC epistemic isolation, Scene RP workspace (streaming dialogue, swipe/rewrite, optional Fate Nudge), Dice & Consequences 3-tier roller (respecting World Setup mode), **Review-Before-Apply End-of-Scene World Commit Sheet**, and On-Demand Chronicler buttons.  
* **Exit Gate:** Step into a venue, converse with an NPC strictly grounded in live sim truth, resolve tense moments cleanly, approve extracted state deltas, advance time, and witness the city and other NPCs react to what happened in your scene.

## **Phase 4 — Responsive Companion Mode & Optional Cloudflare R2 Sync**

* **Deliverables:** Responsive mobile/tablet Companion UI (City Digest feed, Pocket Dossiers, Quick Loom Notes/Nudges, lightweight 1-on-1 scene mode) plus optional manual Cloudflare Worker \+ R2 cloud sync (`crucible_sync_v1`, AES-256-GCM optional encryption, ETag conflict safety, strict secret exclusion).  
* **Exit Gate:** Deploy to Cloudflare, push a world from laptop, open on phone to inspect the City Digest and drop a nudge, pull back to laptop seamlessly.

## **Phase 5+ — Post-v1 Horizon (Explicitly Out of Scope for v1)**

* Additional built-in World Packs (Gritty Feudal Realism, Mythic Fantasy).  
* Guided Custom World Pack Creator (Foundations-style studio).  
* Full Theme Studio (swapping semantic CSS theme presets).  
* Director's Cut multi-NPC off-screen POV scenes.  
* Interactive visual relationship web / family-tree graph explorer.

# **10\. Session 1 Kickoff Instructions for AI Coding Agents**

When starting work in a fresh repository containing this `CONCEPT_BRIEF.md`:

1. **Read Completely First:** Absorb all 9 sections above—especially the Golden Rule (§1), Web Worker isolation (§2), World Pack decoupling (§8), and Phase 0 boundaries (§9).  
2. **Author Living Documentation:** Create `AGENTS.md` (conventions, commands, strict test/doc upkeep rules, repo hygiene), `PROJECT_REFERENCE.md` (living technical encyclopedia matching this blueprint), `docs/ROADMAP.md` (checkable phase milestones), and `README.md`.  
3. **Design Before Scaffolding:** Present the proposed repository layout, core `src/sim/types.ts` schema, and `modern-metro.json` World Pack structure for owner review before writing implementation code.  
4. **Enforce Engineering Discipline:**  
   * Strict TypeScript (`noImplicitAny`, clean discriminated unions).  
   * Pure deterministic functions in `src/sim/` using injected seeded PRNG (never `Math.random()` inside the simulation).  
   * Vitest coverage for every simulation system, parser, and persistence layer.  
   * Update living documentation (`AGENTS.md`, `PROJECT_REFERENCE.md`, `docs/ROADMAP.md`) alongside every meaningful milestone.

