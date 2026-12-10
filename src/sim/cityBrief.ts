import type { Faction, Node, WorldState } from './types';

export interface CityBrief {
  worldName: string;
  day: number;
  segment: number;
  dominantFactionNames: string[];
  hotNodeNames: string[];
  activeFeudSummaries: string[];
  notableActorNames: string[];
}

function factionScore(f: Faction): number {
  return (
    f.resources.influence * 1.2 +
    f.resources.capital +
    f.resources.muscle * 0.8 +
    f.controlledNodeIds.length * 10
  );
}

function nodeHeat(n: Node): number {
  return n.dials.d0 * 0.4 + n.dials.d2 * 0.6 + (100 - n.dials.d3) * 0.3;
}

/** State of the City summary for Genesis Studio / Loom. */
export function buildCityBrief(state: WorldState): CityBrief {
  const factions = Object.values(state.factions) as Faction[];
  factions.sort((a, b) => factionScore(b) - factionScore(a));

  const nodes = Object.values(state.nodes) as Node[];
  nodes.sort((a, b) => nodeHeat(b) - nodeHeat(a));

  const feuds = state.chronicle
    .filter((e) => e.eventType === 'faction_clash' || e.eventType === 'betrayal')
    .slice()
    .sort((a, b) => b.timestamp.tick - a.timestamp.tick)
    .slice(0, 5)
    .map((e) => e.summary);

  const chronicleMentions = new Map<string, number>();
  for (const e of state.chronicle) {
    for (const aid of e.actorIds ?? []) {
      const k = String(aid);
      chronicleMentions.set(k, (chronicleMentions.get(k) ?? 0) + 1);
    }
  }

  const notable = Object.values(state.actors)
    .filter((a) => a.status === 'active')
    .sort((a, b) => {
      const scoreB =
        b.personality.ambition +
        b.personality.ruthlessness +
        (chronicleMentions.get(String(b.id)) ?? 0) * 25 +
        b.knowledgeEventIds.length * 2;
      const scoreA =
        a.personality.ambition +
        a.personality.ruthlessness +
        (chronicleMentions.get(String(a.id)) ?? 0) * 25 +
        a.knowledgeEventIds.length * 2;
      return scoreB - scoreA;
    })
    .slice(0, 5)
    .map((a) => a.name);

  return {
    worldName: state.config.name,
    day: state.time.day,
    segment: state.time.segment,
    dominantFactionNames: factions.slice(0, 3).map((f) => f.name),
    hotNodeNames: nodes.slice(0, 3).map((n) => n.name),
    activeFeudSummaries: feuds,
    notableActorNames: notable,
  };
}
