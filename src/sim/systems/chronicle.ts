import { asChronicleEventId, stableId } from '../ids';
import type {
  ActorId,
  ChronicleEvent,
  FactionId,
  NodeId,
  Visibility,
  WorldState,
} from '../types';

export interface ChronicleInput {
  eventType: string;
  summary: string;
  visibility: Visibility;
  nodeId?: NodeId | null;
  actorIds?: ActorId[];
  factionIds?: FactionId[];
  causedByEventId?: ChronicleEvent['causedByEventId'];
}

/** Append an immutable Chronicle receipt; returns the new event. */
export function appendChronicle(
  state: WorldState,
  input: ChronicleInput,
): ChronicleEvent {
  const ordinal = state.chronicle.filter(
    (e) => e.timestamp.tick === state.time.tick,
  ).length;
  const event: ChronicleEvent = {
    id: asChronicleEventId(
      stableId('evt', `t${state.time.tick}_${ordinal}_${input.eventType}`),
    ),
    timestamp: { ...state.time },
    nodeId: input.nodeId ?? null,
    actorIds: input.actorIds ?? [],
    factionIds: input.factionIds ?? [],
    eventType: input.eventType,
    visibility: input.visibility,
    summary: input.summary,
    causedByEventId: input.causedByEventId ?? null,
  };
  state.chronicle.push(event);
  return event;
}
