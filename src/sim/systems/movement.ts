import { asNodeId, asRouteId, asVenueId } from '../ids';
import type { Rng } from '../rng';
import type { Actor, Route, WorldState } from '../types';
import { appendChronicle } from './chronicle';

function routesFrom(state: WorldState, nodeId: string): Route[] {
  return (Object.values(state.routes) as Route[]).filter(
    (r) => r.fromNodeId === nodeId && r.status !== 'blockaded',
  );
}

/** Complete arrivals whose arriveTick has been reached. */
export function resolveArrivals(state: WorldState): void {
  const tick = state.time.tick;
  for (const actor of Object.values(state.actors) as Actor[]) {
    if (actor.status !== 'active') continue;
    if (actor.location.kind !== 'transit') continue;
    if (actor.location.arriveTick > tick) continue;

    const dest = state.nodes[actor.location.toNodeId];
    if (!dest || dest.venueIds.length === 0) {
      actor.location = {
        kind: 'at',
        nodeId: actor.location.toNodeId,
        venueId: asVenueId('missing'),
      };
      continue;
    }
    const venueId = dest.venueIds[0]!;
    actor.location = {
      kind: 'at',
      nodeId: actor.location.toNodeId,
      venueId: asVenueId(venueId),
    };
  }
}

/**
 * A fraction of idle actors begin transit toward a controlled/agenda node or random neighbor.
 */
export function planDepartures(state: WorldState, rng: Rng): void {
  const actors = Object.values(state.actors) as Actor[];
  // Sample ~8% of actors per segment for movement consideration
  const sampleSize = Math.max(1, Math.floor(actors.length * 0.08));
  for (let i = 0; i < sampleSize; i += 1) {
    const actor = rng.pick(actors);
    if (actor.status !== 'active') continue;
    if (actor.location.kind !== 'at') continue;
    // Cautious actors travel less
    const chance = 0.55 - actor.personality.caution / 250;
    if (rng.next() > chance) continue;

    const options = routesFrom(state, actor.location.nodeId);
    if (options.length === 0) continue;

    let route = rng.pick(options);
    if (actor.factionId) {
      const faction = state.factions[actor.factionId];
      const agenda = faction?.agendaIds
        .map((id) => state.agendas[id])
        .find((a) => a && a.status === 'active' && a.targetNodeId);
      if (agenda?.targetNodeId) {
        const toward = options.find((r) => r.toNodeId === agenda.targetNodeId);
        if (toward) route = toward;
      }
    }

    const travel =
      route.status === 'checkpoint' || route.status === 'high_risk'
        ? route.travelSegments + 1
        : route.travelSegments;

    actor.location = {
      kind: 'transit',
      routeId: asRouteId(route.id),
      fromNodeId: asNodeId(route.fromNodeId),
      toNodeId: asNodeId(route.toNodeId),
      arriveTick: state.time.tick + Math.max(1, travel),
    };

    if (rng.next() < 0.02) {
      appendChronicle(state, {
        eventType: 'actor_transit',
        summary: `${actor.name} takes the route toward ${state.nodes[route.toNodeId]?.name ?? route.toNodeId}.`,
        visibility: 'street',
        nodeId: route.fromNodeId,
        actorIds: [actor.id],
        factionIds: actor.factionId ? [actor.factionId] : [],
      });
    }
  }
}

export function stepMovement(state: WorldState, rng: Rng): void {
  resolveArrivals(state);
  planDepartures(state, rng);
}
