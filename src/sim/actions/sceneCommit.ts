/**
 * Atomic application of player-approved scene commit deltas.
 * The worker applies ONLY checked deltas — never silent AI writes.
 */
import {
  asActorId,
  asFactionId,
  asNodeId,
  asRumorId,
  asTieId,
  asVenueId,
  stableId,
} from '../ids';
import type {
  ActorStatus,
  NodeId,
  PressureDials,
  Rumor,
  Tie,
  TieKind,
  Visibility,
  WorldState,
} from '../types';
import { appendChronicle } from '../systems/chronicle';
import { adjustPressure } from '../systems/pressure';

export type SceneDeltaKind =
  | 'tie'
  | 'rumor'
  | 'actor_status'
  | 'actor_location'
  | 'pressure'
  | 'chronicle';

export interface SceneDeltaBase {
  /** Stable id for Review Sheet checkboxes. */
  id: string;
  kind: SceneDeltaKind;
  /** Human-readable row label (may be edited by player). */
  summary: string;
  /** Whether the player checked this row (default true when applying approved set). */
  accepted?: boolean;
}

export interface TieDelta extends SceneDeltaBase {
  kind: 'tie';
  fromActorId: string;
  toActorId: string;
  tieKind: TieKind;
  strength: number;
  stamp: string;
  /** If set, update existing tie; otherwise create. */
  existingTieId?: string | null;
}

export interface RumorDelta extends SceneDeltaBase {
  kind: 'rumor';
  rumorSummary: string;
  nodeId: string;
  /** Actors who learn this rumor (player and/or NPCs). */
  learnerActorIds: string[];
  biasFactionId?: string | null;
  strength?: number;
  /** Existing rumor id to grant knowledge of, instead of creating. */
  existingRumorId?: string | null;
}

export interface ActorStatusDelta extends SceneDeltaBase {
  kind: 'actor_status';
  actorId: string;
  status: ActorStatus;
}

export interface ActorLocationDelta extends SceneDeltaBase {
  kind: 'actor_location';
  actorId: string;
  nodeId: string;
  venueId: string;
}

export interface PressureDelta extends SceneDeltaBase {
  kind: 'pressure';
  nodeId: string;
  dialDelta: Partial<PressureDials>;
}

export interface ChronicleDelta extends SceneDeltaBase {
  kind: 'chronicle';
  eventType?: string;
  visibility?: Visibility;
  nodeId?: string | null;
  actorIds?: string[];
  factionIds?: string[];
}

export type SceneCommitDelta =
  | TieDelta
  | RumorDelta
  | ActorStatusDelta
  | ActorLocationDelta
  | PressureDelta
  | ChronicleDelta;

export interface SceneCommitRequest {
  /** Approved deltas only (or mix with accepted flags). */
  deltas: SceneCommitDelta[];
  /** Optional scene venue for default chronicle location. */
  venueId?: string | null;
  /** Default chronicle summary if no chronicle delta provided. */
  defaultChronicleSummary?: string | null;
}

export interface SceneCommitResult {
  eventId: string;
  appliedDeltaIds: string[];
}

/**
 * Apply approved deltas atomically to WorldState (mutates in place).
 * Skips rows with `accepted === false`.
 */
export function applySceneCommit(
  state: WorldState,
  request: SceneCommitRequest,
): SceneCommitResult {
  const appliedDeltaIds: string[] = [];
  const actorIdsForChronicle = new Set<string>();
  let chronicleEventId: string | null = null;

  const approved = request.deltas.filter((d) => d.accepted !== false);
  if (approved.length === 0 && !request.defaultChronicleSummary?.trim()) {
    throw new Error('No approved deltas to apply');
  }

  for (const delta of approved) {
    switch (delta.kind) {
      case 'tie':
        applyTieDelta(state, delta);
        actorIdsForChronicle.add(delta.fromActorId);
        actorIdsForChronicle.add(delta.toActorId);
        break;
      case 'rumor':
        applyRumorDelta(state, delta);
        for (const id of delta.learnerActorIds) actorIdsForChronicle.add(id);
        break;
      case 'actor_status':
        applyActorStatusDelta(state, delta);
        actorIdsForChronicle.add(delta.actorId);
        break;
      case 'actor_location':
        applyActorLocationDelta(state, delta);
        actorIdsForChronicle.add(delta.actorId);
        break;
      case 'pressure':
        applyPressureDelta(state, delta);
        break;
      case 'chronicle': {
        const event = appendChronicle(state, {
          eventType: delta.eventType ?? 'scene_commit',
          summary: delta.summary,
          visibility: delta.visibility ?? 'street',
          nodeId: delta.nodeId ? asNodeId(delta.nodeId) : defaultNodeId(state, request.venueId),
          actorIds: (delta.actorIds ?? [...actorIdsForChronicle]).map(asActorId),
          factionIds: (delta.factionIds ?? []).map(asFactionId),
        });
        chronicleEventId = String(event.id);
        break;
      }
      default: {
        const _exhaustive: never = delta;
        throw new Error(`Unknown delta: ${JSON.stringify(_exhaustive)}`);
      }
    }
    appliedDeltaIds.push(delta.id);
  }

  if (!chronicleEventId) {
    const summary =
      request.defaultChronicleSummary?.trim() ||
      approved.map((d) => d.summary).filter(Boolean).join('; ') ||
      'A scene concluded.';
    const event = appendChronicle(state, {
      eventType: 'scene_commit',
      summary,
      visibility: 'street',
      nodeId: defaultNodeId(state, request.venueId),
      actorIds: [...actorIdsForChronicle].map(asActorId),
    });
    chronicleEventId = String(event.id);
  }

  return { eventId: chronicleEventId, appliedDeltaIds };
}

function defaultNodeId(
  state: WorldState,
  venueId?: string | null,
): NodeId | null {
  if (venueId) {
    const venue = state.venues[String(venueId)];
    if (venue) return venue.nodeId;
  }
  return null;
}

function applyTieDelta(state: WorldState, delta: TieDelta): void {
  const from = asActorId(delta.fromActorId);
  const to = asActorId(delta.toActorId);
  if (!state.actors[String(from)] || !state.actors[String(to)]) {
    throw new Error(`Tie delta references unknown actor(s)`);
  }
  const strength = Math.max(0, Math.min(100, Math.round(delta.strength)));
  const stamp = delta.stamp.trim() || delta.summary;

  if (delta.existingTieId && state.ties[String(delta.existingTieId)]) {
    const existing = state.ties[String(delta.existingTieId)]!;
    existing.kind = delta.tieKind;
    existing.strength = strength;
    existing.stamp = stamp;
    return;
  }

  // Prefer updating a matching directed tie of same kind.
  const match = Object.values(state.ties).find(
    (t) =>
      String(t.fromActorId) === String(from) &&
      String(t.toActorId) === String(to) &&
      t.kind === delta.tieKind,
  );
  if (match) {
    match.strength = strength;
    match.stamp = stamp;
    return;
  }

  const id = asTieId(
    stableId(
      'tie',
      `scene_${state.time.tick}_${from}_${to}_${delta.tieKind}_${delta.id}`,
    ),
  );
  const tie: Tie = {
    id,
    fromActorId: from,
    toActorId: to,
    kind: delta.tieKind,
    strength,
    stamp,
  };
  state.ties[String(id)] = tie;
}

function applyRumorDelta(state: WorldState, delta: RumorDelta): void {
  const nodeId = asNodeId(delta.nodeId);
  if (!state.nodes[String(nodeId)]) {
    throw new Error(`Rumor delta unknown node: ${delta.nodeId}`);
  }

  let rumorId = delta.existingRumorId ? String(delta.existingRumorId) : null;
  if (rumorId && !state.rumors[rumorId]) {
    throw new Error(`Unknown rumor: ${rumorId}`);
  }

  if (!rumorId) {
    const id = asRumorId(
      stableId('rumor', `scene_${state.time.tick}_${delta.id}`),
    );
    const rumor: Rumor = {
      id,
      originEventId: null,
      summary: delta.rumorSummary.trim() || delta.summary,
      biasFactionId: delta.biasFactionId
        ? asFactionId(delta.biasFactionId)
        : null,
      currentNodeId: nodeId,
      strength: Math.max(1, Math.min(100, delta.strength ?? 70)),
      createdTick: state.time.tick,
    };
    state.rumors[String(id)] = rumor;
    rumorId = String(id);
  }

  for (const actorId of delta.learnerActorIds) {
    const actor = state.actors[String(actorId)];
    if (!actor) continue;
    const rid = asRumorId(rumorId);
    if (!actor.knowledgeRumorIds.some((x) => String(x) === rumorId)) {
      actor.knowledgeRumorIds.push(rid);
      if (actor.knowledgeRumorIds.length > 40) {
        actor.knowledgeRumorIds.shift();
      }
    }
  }
}

function applyActorStatusDelta(state: WorldState, delta: ActorStatusDelta): void {
  const actor = state.actors[String(delta.actorId)];
  if (!actor) throw new Error(`Unknown actor: ${delta.actorId}`);
  actor.status = delta.status;
}

function applyActorLocationDelta(
  state: WorldState,
  delta: ActorLocationDelta,
): void {
  const actor = state.actors[String(delta.actorId)];
  if (!actor) throw new Error(`Unknown actor: ${delta.actorId}`);
  const nodeId = asNodeId(delta.nodeId);
  const venueId = asVenueId(delta.venueId);
  if (!state.nodes[String(nodeId)]) {
    throw new Error(`Unknown node: ${delta.nodeId}`);
  }
  if (!state.venues[String(venueId)]) {
    throw new Error(`Unknown venue: ${delta.venueId}`);
  }
  actor.location = { kind: 'at', nodeId, venueId };
}

function applyPressureDelta(state: WorldState, delta: PressureDelta): void {
  adjustPressure(state, delta.nodeId, delta.dialDelta);
}
