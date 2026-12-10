import { asNodeId, asRouteId, asVenueId } from '../ids';
import type { WorldPack } from '../pack/packTypes';
import { publicVenuesInNode } from '../persona';
import { tickSegments } from '../tick';
import type { ActorId, NodeId, Route, RouteId, VenueId, WorldState } from '../types';
import { appendChronicle } from '../systems/chronicle';

export interface TravelCost {
  routeId: RouteId;
  segments: number;
  status: Route['status'];
  blockaded: boolean;
}

/** Effective segment cost for a route (checkpoint / high_risk add +1). */
export function routeTravelCost(route: Route): TravelCost {
  const blockaded = route.status === 'blockaded';
  const segments =
    blockaded
      ? Infinity
      : route.status === 'checkpoint' || route.status === 'high_risk'
        ? route.travelSegments + 1
        : route.travelSegments;
  return {
    routeId: route.id,
    segments: blockaded ? Number.POSITIVE_INFINITY : Math.max(1, segments),
    status: route.status,
    blockaded,
  };
}

/** Outbound routes from a node that are not blockaded. */
export function outboundRoutes(
  state: WorldState,
  nodeId: NodeId | string,
): Route[] {
  return (Object.values(state.routes) as Route[]).filter(
    (r) => String(r.fromNodeId) === String(nodeId) && r.status !== 'blockaded',
  );
}

export interface TravelResult {
  segmentsAdvanced: number;
  fromNodeId: NodeId;
  toNodeId: NodeId;
  arriveVenueId: VenueId;
}

/**
 * Put an actor in transit along a route, then tick the city for the travel
 * duration so NPC movement / agendas / rumors advance concurrently.
 * On arrival, place the actor at a public venue in the destination (or first venue).
 */
export function travelAlongRoute(
  state: WorldState,
  pack: WorldPack,
  actorId: ActorId | string,
  routeId: RouteId | string,
): TravelResult {
  const actor = state.actors[String(actorId)];
  if (!actor) throw new Error(`Unknown actor: ${actorId}`);
  if (actor.status !== 'active') {
    throw new Error(`Actor ${actor.name} cannot travel (${actor.status})`);
  }
  if (actor.location.kind !== 'at') {
    throw new Error(`${actor.name} is already in transit`);
  }

  const route = state.routes[String(routeId)];
  if (!route) throw new Error(`Unknown route: ${routeId}`);
  if (String(route.fromNodeId) !== String(actor.location.nodeId)) {
    throw new Error('Route does not depart from the actor’s current district');
  }

  const cost = routeTravelCost(route);
  if (cost.blockaded) {
    throw new Error('Route is blockaded');
  }

  const fromNodeId = asNodeId(String(route.fromNodeId));
  const toNodeId = asNodeId(String(route.toNodeId));
  const travelSegments = cost.segments;

  actor.location = {
    kind: 'transit',
    routeId: asRouteId(String(route.id)),
    fromNodeId,
    toNodeId,
    arriveTick: state.time.tick + travelSegments,
  };

  appendChronicle(state, {
    eventType: 'persona_travel',
    summary: `${actor.name} departs for ${state.nodes[toNodeId]?.name ?? toNodeId} via a ${route.status} route (${travelSegments} segments).`,
    visibility: 'street',
    nodeId: fromNodeId,
    actorIds: [actor.id],
    factionIds: actor.factionId ? [actor.factionId] : [],
  });

  tickSegments(state, pack, travelSegments);

  // Guaranteed arrival placement (resolveArrivals may have already landed them).
  if (actor.location.kind === 'transit') {
    const dest = state.nodes[toNodeId];
    const publicVenues = publicVenuesInNode(state, toNodeId);
    const venueId =
      publicVenues[0]?.id ??
      (dest?.venueIds[0] ? asVenueId(String(dest.venueIds[0])) : asVenueId('missing'));
    actor.location = {
      kind: 'at',
      nodeId: toNodeId,
      venueId: asVenueId(String(venueId)),
    };
  }

  const arriveVenueId =
    actor.location.kind === 'at'
      ? actor.location.venueId
      : asVenueId('missing');

  return {
    segmentsAdvanced: travelSegments,
    fromNodeId,
    toNodeId,
    arriveVenueId,
  };
}

/**
 * Move an actor between venues within their current district (instant local movement).
 */
export function moveToVenue(
  state: WorldState,
  actorId: ActorId | string,
  venueId: VenueId | string,
): { nodeId: NodeId; venueId: VenueId } {
  const actor = state.actors[String(actorId)];
  if (!actor) throw new Error(`Unknown actor: ${actorId}`);
  if (actor.status !== 'active') {
    throw new Error(`Actor ${actor.name} cannot move (${actor.status})`);
  }
  if (actor.location.kind !== 'at') {
    throw new Error(`${actor.name} is currently in transit`);
  }
  const venue = state.venues[String(venueId)];
  if (!venue) throw new Error(`Unknown venue: ${venueId}`);
  if (String(venue.nodeId) !== String(actor.location.nodeId)) {
    throw new Error('Venue is not in the actor’s current district');
  }
  actor.location = {
    kind: 'at',
    nodeId: venue.nodeId,
    venueId: venue.id,
  };
  return { nodeId: venue.nodeId, venueId: venue.id };
}
