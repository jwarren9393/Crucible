import type { Persona, WorldState } from '../../sim/types';
import {
  filterChronicle,
  filterRumors,
  type PerspectiveMode,
} from '../../sim/visibility';

export type DigestKind = 'wire' | 'rumor' | 'chronicle';

export interface DigestItem {
  id: string;
  kind: DigestKind;
  tick: number;
  title: string;
  body: string;
  meta: string;
}

/**
 * Build the Companion City Digest feed from live WorldState.
 * Respects Eye Level vs Loom visibility for rumors and chronicle entries.
 * Public Wire headlines are always included (they are public by definition).
 */
export function buildCityDigest(
  state: WorldState,
  mode: PerspectiveMode,
  persona: Persona | null,
  limit = 40,
): DigestItem[] {
  const ctx = { mode, persona };
  const items: DigestItem[] = [];

  for (const wire of state.publicWire) {
    items.push({
      id: `wire:${wire.id}`,
      kind: 'wire',
      tick: wire.publishedTick,
      title: wire.headline,
      body: '',
      meta: 'Public Wire',
    });
  }

  for (const rumor of filterRumors(state, ctx)) {
    const node = state.nodes[String(rumor.currentNodeId)];
    items.push({
      id: `rumor:${rumor.id}`,
      kind: 'rumor',
      tick: rumor.createdTick,
      title: rumor.summary,
      body: '',
      meta: `Street · ${node?.name ?? rumor.currentNodeId}`,
    });
  }

  for (const event of filterChronicle(state, ctx)) {
    items.push({
      id: `chronicle:${event.id}`,
      kind: 'chronicle',
      tick: event.timestamp.tick,
      title: event.summary,
      body: '',
      meta: `${event.eventType} · ${event.visibility}`,
    });
  }

  items.sort((a, b) => b.tick - a.tick || a.id.localeCompare(b.id));
  return items.slice(0, limit);
}
