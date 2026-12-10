import type {
  ActorId,
  AgendaId,
  ChronicleEventId,
  FactionId,
  NodeId,
  PackId,
  RouteId,
  RumorId,
  TieId,
  VenueId,
  WorldId,
} from './types';

let seq = 0;

/** Reset counters — tests only. */
export function resetIdCounters(next = 0): void {
  seq = next;
}

function nextSeq(): number {
  seq += 1;
  return seq;
}

export function asWorldId(value: string): WorldId {
  return value as WorldId;
}

export function asPackId(value: string): PackId {
  return value as PackId;
}

export function asNodeId(value: string): NodeId {
  return value as NodeId;
}

export function asRouteId(value: string): RouteId {
  return value as RouteId;
}

export function asVenueId(value: string): VenueId {
  return value as VenueId;
}

export function asFactionId(value: string): FactionId {
  return value as FactionId;
}

export function asActorId(value: string): ActorId {
  return value as ActorId;
}

export function asAgendaId(value: string): AgendaId {
  return value as AgendaId;
}

export function asTieId(value: string): TieId {
  return value as TieId;
}

export function asRumorId(value: string): RumorId {
  return value as RumorId;
}

export function asChronicleEventId(value: string): ChronicleEventId {
  return value as ChronicleEventId;
}

/** Sequential id maker for genesis (reset via resetIdCounters). */
export function makeId(prefix: string, salt = ''): string {
  const n = nextSeq();
  return salt ? `${prefix}_${salt}_${n}` : `${prefix}_${n}`;
}

/**
 * Stable id with no global counter — required during tick/bake so parallel
 * worlds (and hash reproducibility) do not share module sequence state.
 */
export function stableId(prefix: string, salt: string): string {
  return `${prefix}_${salt}`;
}

export function makeWorldId(salt = ''): WorldId {
  return asWorldId(makeId('world', salt));
}

export function makeNodeId(salt = ''): NodeId {
  return asNodeId(makeId('node', salt));
}

export function makeRouteId(salt = ''): RouteId {
  return asRouteId(makeId('route', salt));
}

export function makeVenueId(salt = ''): VenueId {
  return asVenueId(makeId('venue', salt));
}

export function makeFactionId(salt = ''): FactionId {
  return asFactionId(makeId('faction', salt));
}

export function makeActorId(salt = ''): ActorId {
  return asActorId(makeId('actor', salt));
}

export function makeAgendaId(salt = ''): AgendaId {
  return asAgendaId(makeId('agenda', salt));
}

export function makeTieId(salt = ''): TieId {
  return asTieId(makeId('tie', salt));
}

export function makeRumorId(salt = ''): RumorId {
  return asRumorId(makeId('rumor', salt));
}

export function makeChronicleEventId(salt = ''): ChronicleEventId {
  return asChronicleEventId(makeId('evt', salt));
}
