import type { Persona, WorldState } from './types';
import {
  canSeeActor,
  canSeeChronicleEvent,
  canSeeNode,
  filterRumors,
  lastKnownActorLocation,
  type PerspectiveMode,
  type VisibilityContext,
} from './visibility';

export type SearchEntityKind =
  | 'node'
  | 'venue'
  | 'actor'
  | 'faction'
  | 'rumor'
  | 'chronicle'
  | 'route';

export interface SearchHit {
  kind: SearchEntityKind;
  id: string;
  title: string;
  subtitle: string;
  score: number;
}

function normalize(q: string): string {
  return q.trim().toLowerCase();
}

function scoreMatch(query: string, ...fields: string[]): number {
  if (!query) return 0;
  let best = 0;
  for (const field of fields) {
    const f = field.toLowerCase();
    if (f === query) best = Math.max(best, 100);
    else if (f.startsWith(query)) best = Math.max(best, 80);
    else if (f.includes(query)) best = Math.max(best, 50);
  }
  return best;
}

/**
 * Dual-mode Ctrl+K index.
 * Eye Level → persona notebook (current district, known rumors, last-known).
 * The Loom → omniscient live index.
 */
export function searchWorld(
  state: WorldState,
  mode: PerspectiveMode,
  persona: Persona | null,
  query: string,
  limit = 24,
): SearchHit[] {
  const ctx: VisibilityContext = { mode, persona };
  const q = normalize(query);
  const hits: SearchHit[] = [];

  for (const node of Object.values(state.nodes)) {
    if (!canSeeNode(state, ctx, node.id)) continue;
    const score = q
      ? scoreMatch(q, node.name, ...node.tags)
      : mode === 'eye_level'
        ? 40
        : 20;
    if (score > 0 || !q) {
      hits.push({
        kind: 'node',
        id: String(node.id),
        title: node.name,
        subtitle: node.tags.join(', ') || 'District',
        score: score || 10,
      });
    }
  }

  for (const venue of Object.values(state.venues)) {
    if (!canSeeNode(state, ctx, venue.nodeId)) continue;
    const node = state.nodes[venue.nodeId];
    const score = q
      ? scoreMatch(q, venue.name, venue.archetypeId, node?.name ?? '')
      : 0;
    if (score > 0) {
      hits.push({
        kind: 'venue',
        id: String(venue.id),
        title: venue.name,
        subtitle: node?.name ?? String(venue.nodeId),
        score,
      });
    }
  }

  for (const actor of Object.values(state.actors)) {
    if (actor.role === 'persona') continue;
    if (!canSeeActor(state, ctx, actor.id) && mode === 'loom') {
      // loom can see all — canSeeActor already true
    }
    if (mode === 'eye_level' && !canSeeActor(state, ctx, actor.id)) {
      // Still allow notebook hits via last-known rumor mentions when querying
      if (!q) continue;
      const rumorHint = lastKnownActorLocation(state, ctx, actor.id);
      if (!rumorHint || rumorHint === 'Unknown') continue;
      const score = scoreMatch(q, actor.name, actor.role);
      if (score <= 0) continue;
      hits.push({
        kind: 'actor',
        id: String(actor.id),
        title: actor.name,
        subtitle: rumorHint,
        score: score * 0.6,
      });
      continue;
    }
    if (!canSeeActor(state, ctx, actor.id)) continue;

    const score = q
      ? scoreMatch(q, actor.name, actor.role, ...(actor.personality.tags ?? []))
      : mode === 'loom'
        ? 15
        : 25;
    if (score > 0 || (!q && mode === 'eye_level')) {
      hits.push({
        kind: 'actor',
        id: String(actor.id),
        title: actor.name,
        subtitle:
          lastKnownActorLocation(state, ctx, actor.id) ?? actor.role,
        score: score || 12,
      });
    }
  }

  if (mode === 'loom') {
    for (const faction of Object.values(state.factions)) {
      const score = q
        ? scoreMatch(q, faction.name, faction.templateId)
        : 18;
      if (score > 0 || !q) {
        hits.push({
          kind: 'faction',
          id: String(faction.id),
          title: faction.name,
          subtitle: `${faction.controlledNodeIds.length} districts`,
          score: score || 10,
        });
      }
    }

    for (const route of Object.values(state.routes)) {
      const from = state.nodes[route.fromNodeId]?.name ?? route.fromNodeId;
      const to = state.nodes[route.toNodeId]?.name ?? route.toNodeId;
      const label = `${from} → ${to}`;
      const score = q
        ? scoreMatch(q, label, route.status, String(route.id))
        : 0;
      if (score > 0) {
        hits.push({
          kind: 'route',
          id: String(route.id),
          title: label,
          subtitle: `${route.status} · ${route.travelSegments} seg`,
          score,
        });
      }
    }
  }

  for (const rumor of filterRumors(state, ctx)) {
    const score = q ? scoreMatch(q, rumor.summary) : mode === 'eye_level' ? 30 : 10;
    if (score > 0 || (!q && mode === 'eye_level')) {
      hits.push({
        kind: 'rumor',
        id: String(rumor.id),
        title: rumor.summary.slice(0, 72),
        subtitle: `Strength ${Math.round(rumor.strength)}`,
        score: score || 8,
      });
    }
  }

  if (mode === 'loom' || q) {
    const events = state.chronicle.slice(-200);
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const e = events[i]!;
      if (!canSeeChronicleEvent(state, ctx, e)) continue;
      const score = q
        ? scoreMatch(q, e.summary, e.eventType)
        : 5;
      if (score > 0) {
        hits.push({
          kind: 'chronicle',
          id: String(e.id),
          title: e.summary.slice(0, 72),
          subtitle: `Day ${e.timestamp.day} · ${e.eventType}`,
          score,
        });
      }
    }
  }

  hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return hits.slice(0, limit);
}
