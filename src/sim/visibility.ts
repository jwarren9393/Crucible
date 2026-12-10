import type {
  Actor,
  ActorId,
  ChronicleEvent,
  NodeId,
  Persona,
  Rumor,
  WorldState,
} from './types';

export type PerspectiveMode = 'eye_level' | 'loom';

export interface VisibilityContext {
  mode: PerspectiveMode;
  persona: Persona | null;
}

function personaActor(
  state: WorldState,
  persona: Persona | null,
): Actor | null {
  if (!persona) return null;
  return state.actors[String(persona.actorId)] ?? null;
}

/** District the persona currently occupies (or starting node if missing). */
export function personaNodeId(
  state: WorldState,
  persona: Persona | null,
): NodeId | null {
  const actor = personaActor(state, persona);
  if (!actor) return persona?.startingNodeId ?? null;
  if (actor.location.kind === 'at') return actor.location.nodeId;
  return actor.location.toNodeId;
}

export function isOmniscient(ctx: VisibilityContext): boolean {
  return ctx.mode === 'loom';
}

/** Eye Level: current district (+ transit destination). Loom: all. */
export function canSeeNode(
  state: WorldState,
  ctx: VisibilityContext,
  nodeId: NodeId | string,
): boolean {
  if (isOmniscient(ctx)) return true;
  const here = personaNodeId(state, ctx.persona);
  return here !== null && String(here) === String(nodeId);
}

/**
 * Eye Level: actors in the same venue/district, or known via uncovered rumors /
 * chronicle knowledge. Loom: all active actors.
 */
export function canSeeActor(
  state: WorldState,
  ctx: VisibilityContext,
  actorId: ActorId | string,
): boolean {
  if (isOmniscient(ctx)) return true;
  const target = state.actors[String(actorId)];
  if (!target) return false;
  if (ctx.persona && String(actorId) === String(ctx.persona.actorId)) {
    return true;
  }

  const self = personaActor(state, ctx.persona);
  if (!self) return false;

  if (self.location.kind === 'at' && target.location.kind === 'at') {
    if (String(self.location.nodeId) === String(target.location.nodeId)) {
      return true;
    }
  }

  // Known via epistemic stores tied to events mentioning the actor.
  const knownEvents = new Set(self.knowledgeEventIds.map(String));
  for (const e of state.chronicle) {
    if (!knownEvents.has(String(e.id))) continue;
    if (e.actorIds.some((id) => String(id) === String(actorId))) return true;
  }

  return false;
}

export function filterActors(
  state: WorldState,
  ctx: VisibilityContext,
): Actor[] {
  return Object.values(state.actors).filter((a) =>
    canSeeActor(state, ctx, a.id),
  );
}

/**
 * Eye Level: public wire + personally known events + street events in current district.
 * Loom: all chronicle events.
 */
export function canSeeChronicleEvent(
  state: WorldState,
  ctx: VisibilityContext,
  event: ChronicleEvent,
): boolean {
  if (isOmniscient(ctx)) return true;
  if (event.visibility === 'public') return true;

  const self = personaActor(state, ctx.persona);
  if (!self) return false;

  if (self.knowledgeEventIds.some((id) => String(id) === String(event.id))) {
    return true;
  }

  if (
    event.visibility === 'street' &&
    event.nodeId &&
    self.location.kind === 'at' &&
    String(event.nodeId) === String(self.location.nodeId)
  ) {
    return true;
  }

  return false;
}

export function filterChronicle(
  state: WorldState,
  ctx: VisibilityContext,
): ChronicleEvent[] {
  return state.chronicle.filter((e) => canSeeChronicleEvent(state, ctx, e));
}

/**
 * Eye Level: rumors the persona has in knowledgeRumorIds (or present at rumor node).
 * Loom: all active rumors.
 */
export function canSeeRumor(
  state: WorldState,
  ctx: VisibilityContext,
  rumor: Rumor,
): boolean {
  if (isOmniscient(ctx)) return true;
  const self = personaActor(state, ctx.persona);
  if (!self) return false;
  if (self.knowledgeRumorIds.some((id) => String(id) === String(rumor.id))) {
    return true;
  }
  if (
    self.location.kind === 'at' &&
    String(self.location.nodeId) === String(rumor.currentNodeId)
  ) {
    return true;
  }
  return false;
}

export function filterRumors(
  state: WorldState,
  ctx: VisibilityContext,
): Rumor[] {
  return Object.values(state.rumors).filter((r) =>
    canSeeRumor(state, ctx, r),
  );
}

/** Last-known location string for Eye Level notebook (persona-centric). */
export function lastKnownActorLocation(
  state: WorldState,
  ctx: VisibilityContext,
  actorId: ActorId | string,
): string | null {
  const actor = state.actors[String(actorId)];
  if (!actor) return null;

  if (isOmniscient(ctx) || canSeeActor(state, ctx, actorId)) {
    if (actor.location.kind === 'at') {
      const node = state.nodes[actor.location.nodeId];
      const venue = state.venues[actor.location.venueId];
      return `${venue?.name ?? 'venue'} · ${node?.name ?? actor.location.nodeId}`;
    }
    const to = state.nodes[actor.location.toNodeId];
    return `In transit toward ${to?.name ?? actor.location.toNodeId}`;
  }

  // Fog: only surface a hint from known rumors/events.
  const self = personaActor(state, ctx.persona);
  if (!self) return null;
  const knownRumors = new Set(self.knowledgeRumorIds.map(String));
  for (const rumor of Object.values(state.rumors)) {
    if (!knownRumors.has(String(rumor.id))) continue;
    if (rumor.summary.toLowerCase().includes(actor.name.toLowerCase())) {
      const node = state.nodes[rumor.currentNodeId];
      return `Last rumored near ${node?.name ?? rumor.currentNodeId}`;
    }
  }
  return 'Unknown';
}
