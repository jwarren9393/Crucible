import { MAX_ACTIVE_RUMORS } from '../constants';
import { asNodeId, asRumorId, stableId } from '../ids';
import type { Rng } from '../rng';
import type { Actor, ChronicleEvent, Route, Rumor, WorldState } from '../types';
import type { WorldPack } from '../pack/packTypes';

export function spawnRumorFromEvent(
  state: WorldState,
  event: ChronicleEvent,
  rng: Rng,
): Rumor | null {
  if (event.visibility === 'public') return null;
  if (!event.nodeId) return null;

  const id = stableId('rumor', String(event.id));
  const rumor: Rumor = {
    id: asRumorId(id),
    originEventId: event.id,
    summary: event.summary,
    biasFactionId: event.factionIds[0] ?? null,
    currentNodeId: event.nodeId,
    strength: event.visibility === 'secret' ? 55 : 75,
    createdTick: state.time.tick,
  };
  state.rumors[id] = rumor;
  pruneRumors(state);

  // Actors present at origin learn it immediately
  grantRumorAtNode(state, rumor, event.nodeId, rng);
  return rumor;
}

function pruneRumors(state: WorldState): void {
  const all = Object.values(state.rumors) as Rumor[];
  if (all.length <= MAX_ACTIVE_RUMORS) return;
  all.sort((a, b) => a.strength - b.strength);
  const drop = all.length - MAX_ACTIVE_RUMORS;
  for (let i = 0; i < drop; i += 1) {
    delete state.rumors[all[i]!.id];
  }
}

function neighbors(state: WorldState, nodeId: string): string[] {
  const out: string[] = [];
  for (const route of Object.values(state.routes) as Route[]) {
    if (route.fromNodeId === nodeId) out.push(route.toNodeId);
  }
  return out;
}

function grantRumorAtNode(
  state: WorldState,
  rumor: Rumor,
  nodeId: string,
  rng: Rng,
  pack?: WorldPack,
): void {
  for (const actor of Object.values(state.actors) as Actor[]) {
    if (actor.status !== 'active') continue;
    if (actor.location.kind !== 'at') continue;
    if (actor.location.nodeId !== nodeId) continue;
    if (actor.knowledgeRumorIds.includes(rumor.id)) continue;

    let summary = rumor.summary;
    if (
      pack &&
      rumor.biasFactionId &&
      actor.factionId &&
      actor.factionId !== rumor.biasFactionId &&
      rng.next() < pack.rumor.distortAcrossFactionChance
    ) {
      summary = `${rumor.summary} (distorted: blamed on rivals)`;
    }

    actor.knowledgeRumorIds.push(rumor.id);
    // Keep epistemic store bounded
    if (actor.knowledgeRumorIds.length > 40) {
      actor.knowledgeRumorIds.shift();
    }
    void summary;
  }
}

/**
 * Decay, hop along routes, and grant to local actors.
 * Velocity scaled by world pressure weights.
 */
export function stepRumors(state: WorldState, pack: WorldPack, rng: Rng): void {
  const velocity = state.config.pressures.rumorVelocity / 100;
  const decay = pack.rumor.baseDecayPerSegment;

  for (const rumor of Object.values(state.rumors) as Rumor[]) {
    rumor.strength -= decay * 100 * (0.5 + rng.next());
    if (rumor.strength <= 5) {
      delete state.rumors[rumor.id];
      continue;
    }

    // Grant only on hop (spawn already grants) — keeps multi-year bake fast.
    const hopChance = 0.15 * velocity * (rumor.strength / 100);
    if (rng.next() < hopChance) {
      const opts = neighbors(state, rumor.currentNodeId);
      if (opts.length > 0) {
        rumor.currentNodeId = asNodeId(rng.pick(opts));
        rumor.strength *= 0.92;
        grantRumorAtNode(state, rumor, rumor.currentNodeId, rng, pack);
      }
    }
  }
}
