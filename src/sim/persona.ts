import { asActorId, asNodeId, asVenueId, stableId } from './ids';
import type { Actor, NodeId, Persona, VenueId, WorldState } from './types';

export interface PersonaDraft {
  name: string;
  appearance: string;
  privateNotes: string;
  attributes?: Persona['attributes'];
  startingNodeId: NodeId;
  startingVenueId: VenueId;
}

/**
 * Insert a blank-slate persona as an Actor in the world graph.
 * No faction ties, no debts, no backstory — only presence at a public venue.
 */
export function placePersona(
  state: WorldState,
  draft: PersonaDraft,
): { state: WorldState; persona: Persona } {
  const node = state.nodes[String(draft.startingNodeId)];
  if (!node) {
    throw new Error(`Unknown starting node: ${draft.startingNodeId}`);
  }
  const venue = state.venues[String(draft.startingVenueId)];
  if (!venue) {
    throw new Error(`Unknown starting venue: ${draft.startingVenueId}`);
  }
  if (String(venue.nodeId) !== String(draft.startingNodeId)) {
    throw new Error('Starting venue is not in the selected district');
  }
  if (!venue.publicAccess) {
    throw new Error('Starting venue must be publicly accessible');
  }

  const actorId = asActorId(stableId('actor', 'persona'));
  const actor: Actor = {
    id: actorId,
    name: draft.name.trim() || 'Nameless',
    factionId: null,
    role: 'persona',
    personality: {
      ambition: 50,
      loyalty: 50,
      ruthlessness: 40,
      caution: 50,
      tags: ['newcomer'],
    },
    location: {
      kind: 'at',
      nodeId: asNodeId(String(draft.startingNodeId)),
      venueId: asVenueId(String(draft.startingVenueId)),
    },
    knowledgeEventIds: [],
    knowledgeRumorIds: [],
    status: 'active',
  };

  const persona: Persona = {
    name: actor.name,
    appearance: draft.appearance.trim(),
    privateNotes: draft.privateNotes.trim(),
    attributes: draft.attributes,
    actorId,
    startingNodeId: asNodeId(String(draft.startingNodeId)),
    startingVenueId: asVenueId(String(draft.startingVenueId)),
  };

  const next: WorldState = {
    ...state,
    actors: {
      ...state.actors,
      [String(actorId)]: actor,
    },
  };

  return { state: next, persona };
}

/** Actors currently present at a venue (for anti-blank-screen NPC listing). */
export function actorsAtVenue(
  state: WorldState,
  venueId: VenueId | string,
): Actor[] {
  return Object.values(state.actors).filter(
    (a) =>
      a.status === 'active' &&
      a.location.kind === 'at' &&
      String(a.location.venueId) === String(venueId) &&
      a.role !== 'persona',
  );
}

export function publicVenuesInNode(
  state: WorldState,
  nodeId: NodeId | string,
): Array<WorldState['venues'][string]> {
  return Object.values(state.venues).filter(
    (v) => v.publicAccess && String(v.nodeId) === String(nodeId),
  );
}
