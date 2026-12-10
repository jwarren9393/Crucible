# Crucible

Personal, **local-first**, deterministic living-world simulation and ground-level interactive roleplay. A seeded TypeScript engine owns canonical truth; **NanoGPT** paints prose only on demand.

> **Golden Rule:** The simulation never hallucinates. The LLM never silently writes world state.

**Status:** Phase 4 complete — split-pane desktop Command Deck, Companion Mode, and optional Cloudflare R2 sync (live deploy). See [`docs/ROADMAP.md`](./docs/ROADMAP.md) and [`docs/cloudflare-setup.md`](./docs/cloudflare-setup.md).

---

## What it is

Crucible aims for *Dwarf Fortress*-style emergent history and Adventure/Legends spirit, plus character-driven RP—without LLM canon drift and without micro-logistics overkill.

- **Deterministic Web Worker sim** (`src/sim/`) — factions, agendas, NPCs, rumors, pressure dials, Chronicle
- **World Packs** — setting-agnostic engine; v1 ships **Modern Metro / Noir**
- **Desktop-first PWA** with responsive **Companion Mode** (same URL, no second app)
- **Optional** Cloudflare R2 manual sync; **on-demand** NanoGPT scenes with review-before-apply commits

---

## Docs (start here)

| Document | Purpose |
| :---- | :---- |
| [`CONCEPT_BRIEF.md`](./CONCEPT_BRIEF.md) | Canonical vision & architectural blueprint |
| [`AGENTS.md`](./AGENTS.md) | Conventions for AI agents & contributors |
| [`PROJECT_REFERENCE.md`](./PROJECT_REFERENCE.md) | Living technical encyclopedia |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | Phased milestones & exit gates |
| [`docs/cloudflare-setup.md`](./docs/cloudflare-setup.md) | PWA + R2 sync deploy / redeploy |

---

## Stack

React 19 · TypeScript (strict) · Vite · Tailwind CSS 4 · Dexie 4 · react-router-dom · Web Workers · Vitest · Cloudflare Workers + R2 (optional) · NanoGPT (user API key, local IndexedDB only)

---

## Development

```bash
npm install
npm run dev
npm run test
npm run typecheck
npm run build
npm run deploy       # Cloudflare PWA Worker (manual; or auto-deploy on push to main)
npm run deploy:sync  # crucible-sync R2 Worker
```

See [`docs/cloudflare-setup.md`](./docs/cloudflare-setup.md) for Cloudflare Workers Builds (`main` auto-deploy) and R2 sync setup.

---

## Phase snapshot

0. **Headless clockwork** — seeded sim + Modern Metro + Vitest ✅  
1. **World Genesis Studio** + Dexie persistence ✅  
2. **Command Deck**, atlas, action time, The Loom ✅  
3. **NanoGPT** voice box, dice, world commit loop ✅  
4. **Companion Mode** + optional R2 sync ✅  
5+. Extra packs, Theme Studio, Director's Cut (post-v1)

See [`docs/ROADMAP.md`](./docs/ROADMAP.md) for exit gates.

---

## Security

- NanoGPT keys live only in IndexedDB `kv` (`nanogpt_api_key`)
- Backups and cloud sync **never** include API keys, sync tokens, or passphrases
- Do not commit `.env` files or secrets

---

## License

TBD
