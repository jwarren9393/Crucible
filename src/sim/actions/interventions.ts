import { asActorId, asFactionId, asNodeId, asRumorId, stableId } from '../ids';
import { createRng } from '../rng';
import type { WorldPack } from '../pack/packTypes';
import type {
  ActorId,
  FactionId,
  NodeId,
  PressureDials,
  Rumor,
  WorldState,
} from '../types';
import { appendChronicle } from '../systems/chronicle';
import { adjustPressure } from '../systems/pressure';
import { publishWireFromEvent } from '../systems/publicWire';

export type WhisperKind = 'rumor' | 'impulse';

export interface WhisperRequest {
  kind: WhisperKind;
  summary: string;
  /** District where the seed lands (required for rumor). */
  nodeId?: NodeId | string | null;
  /** Optional faction bias / impulse target. */
  factionId?: FactionId | string | null;
  /** Optional character who “hears” the impulse first. */
  actorId?: ActorId | string | null;
  visibility?: 'street' | 'secret';
}

export interface WhisperResult {
  eventId: string;
  rumorId: string | null;
}

/**
 * Loom God Power — Whisper / Plant a Seed.
 * Injects a rumor or character/faction impulse; subsequent ticks play it out.
 */
export function plantWhisper(
  state: WorldState,
  pack: WorldPack,
  request: WhisperRequest,
): WhisperResult {
  const summary = request.summary.trim();
  if (!summary) throw new Error('Whisper summary is required');

  const visibility = request.visibility ?? 'street';
  const nodeId = request.nodeId ? asNodeId(String(request.nodeId)) : null;
  const factionId = request.factionId
    ? asFactionId(String(request.factionId))
    : null;
  const actorId = request.actorId ? String(request.actorId) : null;

  if (request.kind === 'rumor' && !nodeId) {
    throw new Error('Rumor whisper requires a district nodeId');
  }

  const event = appendChronicle(state, {
    eventType: request.kind === 'rumor' ? 'loom_whisper' : 'loom_impulse',
    summary:
      request.kind === 'rumor'
        ? `A planted rumor stirs: ${summary}`
        : `An impulse takes root: ${summary}`,
    visibility,
    nodeId,
    actorIds: actorId ? [asActorId(actorId)] : [],
    factionIds: factionId ? [factionId] : [],
  });

  let rumorId: string | null = null;

  if (request.kind === 'rumor' && nodeId) {
    const id = stableId('rumor', `whisper_${event.id}`);
    const rumor: Rumor = {
      id: asRumorId(id),
      originEventId: event.id,
      summary,
      biasFactionId: factionId,
      currentNodeId: nodeId,
      strength: visibility === 'secret' ? 60 : 80,
      createdTick: state.time.tick,
    };
    state.rumors[id] = rumor;
    rumorId = id;

    // Grant to actors present at the node (and optional target actor).
    for (const actor of Object.values(state.actors)) {
      if (actor.status !== 'active') continue;
      const atNode =
        actor.location.kind === 'at' &&
        String(actor.location.nodeId) === String(nodeId);
      const isTarget = actorId && String(actor.id) === actorId;
      if (!atNode && !isTarget) continue;
      if (!actor.knowledgeRumorIds.includes(rumor.id)) {
        actor.knowledgeRumorIds.push(rumor.id);
        if (actor.knowledgeRumorIds.length > 40) {
          actor.knowledgeRumorIds.shift();
        }
      }
      if (!actor.knowledgeEventIds.includes(event.id)) {
        actor.knowledgeEventIds.push(event.id);
      }
    }
  }

  if (request.kind === 'impulse') {
    // Soft pressure nudge / resource spark so ticks have something to amplify.
    if (nodeId) {
      adjustPressure(state, nodeId, { d2: 4, d3: -2 });
    }
    if (factionId && state.factions[String(factionId)]) {
      const faction = state.factions[String(factionId)]!;
      faction.resources = {
        ...faction.resources,
        influence: Math.min(100, faction.resources.influence + 3),
      };
    }
    if (actorId && state.actors[actorId]) {
      const actor = state.actors[actorId]!;
      if (!actor.knowledgeEventIds.includes(event.id)) {
        actor.knowledgeEventIds.push(event.id);
      }
    }
  }

  void pack;
  return { eventId: String(event.id), rumorId };
}

export type CatalystKind =
  | 'raid'
  | 'scandal'
  | 'hit'
  | 'outage'
  | 'custom';

export interface CatalystRequest {
  kind: CatalystKind;
  summary: string;
  nodeId?: NodeId | string | null;
  factionId?: FactionId | string | null;
  /** Optional dial overrides; defaults depend on kind. */
  pressureDelta?: Partial<PressureDials>;
  /** Optionally spike a route to high_risk / checkpoint. */
  affectRouteId?: string | null;
}

export interface CatalystResult {
  eventId: string;
}

function defaultPressureForKind(kind: CatalystKind): Partial<PressureDials> {
  switch (kind) {
    case 'raid':
      return { d0: 18, d2: 10, d3: -8, d1: -4 };
    case 'scandal':
      return { d0: 6, d3: -12, d2: 4 };
    case 'hit':
      return { d2: 20, d0: 12, d3: -10, d1: -6 };
    case 'outage':
      return { d1: -15, d2: 8, d3: -5 };
    case 'custom':
      return { d2: 8 };
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

/**
 * Loom God Power — Drop a Catalyst.
 * Systemic shock; subsequent ticks play out ripple effects.
 */
export function dropCatalyst(
  state: WorldState,
  pack: WorldPack,
  request: CatalystRequest,
): CatalystResult {
  const summary = request.summary.trim();
  if (!summary) throw new Error('Catalyst summary is required');

  const nodeId = request.nodeId ? asNodeId(String(request.nodeId)) : null;
  const factionId = request.factionId
    ? asFactionId(String(request.factionId))
    : null;

  const event = appendChronicle(state, {
    eventType: `catalyst_${request.kind}`,
    summary: `Catalyst drops: ${summary}`,
    visibility: 'public',
    nodeId,
    factionIds: factionId ? [factionId] : [],
  });
  publishWireFromEvent(state, event, pack);

  const delta = {
    ...defaultPressureForKind(request.kind),
    ...request.pressureDelta,
  };

  if (nodeId) {
    adjustPressure(state, nodeId, delta);
  } else {
    // Citywide soft shock across all nodes.
    for (const id of Object.keys(state.nodes)) {
      adjustPressure(state, id, {
        d0: Math.round((delta.d0 ?? 0) * 0.4),
        d1: Math.round((delta.d1 ?? 0) * 0.4),
        d2: Math.round((delta.d2 ?? 0) * 0.4),
        d3: Math.round((delta.d3 ?? 0) * 0.4),
      });
    }
  }

  if (factionId && state.factions[String(factionId)]) {
    const faction = state.factions[String(factionId)]!;
    const hit =
      request.kind === 'scandal' || request.kind === 'hit' ? 12 : 6;
    faction.resources = {
      influence: Math.max(0, faction.resources.influence - hit),
      muscle: Math.max(0, faction.resources.muscle - Math.floor(hit / 2)),
      capital: Math.max(0, faction.resources.capital - Math.floor(hit / 2)),
    };
  }

  if (request.affectRouteId && state.routes[request.affectRouteId]) {
    const route = state.routes[request.affectRouteId]!;
    if (request.kind === 'raid' || request.kind === 'hit') {
      route.status = 'high_risk';
    } else if (request.kind === 'outage') {
      route.status = 'checkpoint';
    }
  }

  // Deterministic secondary rumor seed from the catalyst (street buzz).
  if (nodeId) {
    const rng = createRng(state.config.seed).fork(
      `catalyst:${state.time.tick}:${event.id}`,
    );
    if (rng.next() < 0.85) {
      const rumorId = stableId('rumor', `catalyst_${event.id}`);
      state.rumors[rumorId] = {
        id: asRumorId(rumorId),
        originEventId: event.id,
        summary: `Word on the street: ${summary}`,
        biasFactionId: factionId,
        currentNodeId: nodeId,
        strength: 70,
        createdTick: state.time.tick,
      };
    }
  }

  return { eventId: String(event.id) };
}
