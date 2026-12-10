import { MAX_PUBLIC_WIRE } from '../constants';
import type { ChronicleEvent, WorldState } from '../types';
import type { WorldPack } from '../pack/packTypes';

/**
 * Publish a Public Wire item from a public chronicle event.
 * Spun by the faction with highest influence (media/political grip).
 */
export function publishWireFromEvent(
  state: WorldState,
  event: ChronicleEvent,
  _pack: WorldPack,
): void {
  if (event.visibility !== 'public') return;

  let spinFactionId: string | null = null;
  let best = -1;
  for (const faction of Object.values(state.factions)) {
    const score = faction.resources.influence + faction.resources.capital * 0.25;
    if (score > best) {
      best = score;
      spinFactionId = faction.id;
    }
  }

  const spinName = spinFactionId
    ? state.factions[spinFactionId]?.name
    : null;
  const headline = spinName
    ? `${event.summary} — per ${spinName} briefing`
    : event.summary;

  state.publicWire.push({
    id: `wire_${event.id}`,
    eventId: event.id,
    headline,
    spinFactionId: spinFactionId as WorldState['publicWire'][number]['spinFactionId'],
    publishedTick: state.time.tick,
  });

  if (state.publicWire.length > MAX_PUBLIC_WIRE) {
    state.publicWire.splice(0, state.publicWire.length - MAX_PUBLIC_WIRE);
  }

  // City-wide: every active actor learns the public event id
  for (const actor of Object.values(state.actors)) {
    if (actor.status === 'dead') continue;
    if (!actor.knowledgeEventIds.includes(event.id)) {
      actor.knowledgeEventIds.push(event.id);
    }
  }
}
