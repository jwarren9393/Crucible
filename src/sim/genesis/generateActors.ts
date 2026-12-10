import {
  asActorId,
  asFactionId,
  asNodeId,
  asTieId,
  asVenueId,
  makeActorId,
  makeTieId,
} from '../ids';
import type { Rng } from '../rng';
import type {
  Actor,
  Faction,
  Node,
  Personality,
  Tie,
  TieKind,
  WorldScale,
} from '../types';
import type { WorldPack } from '../pack/packTypes';

export interface ActorResult {
  actors: Record<string, Actor>;
  ties: Record<string, Tie>;
  actorIds: string[];
}

function rollStat(rng: Rng, range: [number, number]): number {
  return rng.int(range[0], range[1]);
}

function makePersonality(pack: WorldPack, rng: Rng): Personality {
  const tagCount = rng.int(1, 2);
  const tags = rng.shuffle(pack.behaviorTags).slice(0, tagCount);
  return {
    ambition: rollStat(rng, pack.personalityDefaults.ambition),
    loyalty: rollStat(rng, pack.personalityDefaults.loyalty),
    ruthlessness: rollStat(rng, pack.personalityDefaults.ruthlessness),
    caution: rollStat(rng, pack.personalityDefaults.caution),
    tags,
  };
}

const ROLES = [
  'lieutenant',
  'fixer',
  'operator',
  'captain',
  'aide',
  'broker',
  'enforcer',
  'analyst',
  'ward boss',
  'courier',
] as const;

export function generateActors(
  pack: WorldPack,
  scale: WorldScale,
  nodes: Record<string, Node>,
  factions: Record<string, Faction>,
  factionIds: string[],
  rng: Rng,
): ActorResult {
  const [minA, maxA] = pack.actorCountRange[scale];
  const count = rng.int(minA, maxA);
  const actors: Record<string, Actor> = {};
  const ties: Record<string, Tie> = {};
  const actorIds: string[] = [];
  const nodeIds = Object.keys(nodes);
  const usedNames = new Set<string>();

  const nameOf = (): string => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const first = rng.pick(pack.namePools.actorFirst);
      const last = rng.pick(pack.namePools.actorLast);
      const name = `${first} ${last}`;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
    }
    const fallback = `${rng.pick(pack.namePools.actorFirst)} ${rng.pick(pack.namePools.actorLast)} ${actorIds.length}`;
    usedNames.add(fallback);
    return fallback;
  };

  const byFaction = new Map<string, string[]>();
  for (const fid of factionIds) byFaction.set(fid, []);

  for (let i = 0; i < count; i += 1) {
    const id = makeActorId(`${i}`);
    actorIds.push(id);

    const affiliated = rng.next() < 0.88;
    const factionId = affiliated ? rng.pick(factionIds) : null;
    if (factionId) byFaction.get(factionId)!.push(id);

    let nodeId: string;
    if (factionId && factions[factionId]!.controlledNodeIds.length > 0) {
      nodeId = rng.pick(factions[factionId]!.controlledNodeIds as string[]);
    } else {
      nodeId = rng.pick(nodeIds);
    }
    const node = nodes[nodeId]!;
    const venueId = rng.pick(node.venueIds as string[]);

    actors[id] = {
      id: asActorId(id),
      name: nameOf(),
      factionId: factionId ? asFactionId(factionId) : null,
      role: rng.pick(ROLES),
      personality: makePersonality(pack, rng),
      location: {
        kind: 'at',
        nodeId: asNodeId(nodeId),
        venueId: asVenueId(venueId),
      },
      knowledgeEventIds: [],
      knowledgeRumorIds: [],
      status: 'active',
    };
  }

  const addTie = (
    from: string,
    to: string,
    kind: TieKind,
    strength: number,
    stamp: string,
  ) => {
    const tid = makeTieId(`${from}_${to}_${kind}`);
    if (ties[tid]) return;
    ties[tid] = {
      id: asTieId(tid),
      fromActorId: asActorId(from),
      toActorId: asActorId(to),
      kind,
      strength,
      stamp,
    };
  };

  // Intra-faction trust / alliance
  for (const fid of factionIds) {
    const members = byFaction.get(fid) ?? [];
    for (let i = 0; i < members.length; i += 1) {
      const links = rng.int(1, Math.min(3, Math.max(1, members.length - 1)));
      for (let L = 0; L < links; L += 1) {
        const other = rng.pick(members);
        if (other === members[i]) continue;
        const kind: TieKind = rng.next() < 0.55 ? 'trust' : 'alliance';
        addTie(
          members[i]!,
          other,
          kind,
          rng.int(35, 85),
          `Shared roster under ${factions[fid]!.name}`,
        );
      }
    }
  }

  // Cross-faction friction & debts
  const crossCount = Math.min(actorIds.length, Math.floor(actorIds.length * 0.35));
  for (let i = 0; i < crossCount; i += 1) {
    const a = rng.pick(actorIds);
    const b = rng.pick(actorIds);
    if (a === b) continue;
    if (actors[a]!.factionId && actors[a]!.factionId === actors[b]!.factionId) {
      continue;
    }
    const roll = rng.next();
    let kind: TieKind;
    if (roll < 0.3) kind = 'fear';
    else if (roll < 0.55) kind = 'grudge';
    else if (roll < 0.8) kind = 'debt';
    else kind = 'trust';
    const stamps: Record<TieKind, string> = {
      fear: 'Saw what they did on the waterfront',
      grudge: 'Old slight from the last council fight',
      debt: 'Owes a quiet favor from Year 0',
      trust: 'Uneasy understanding across the aisle',
      alliance: 'Provisional working arrangement',
    };
    addTie(a, b, kind, rng.int(25, 80), stamps[kind]);
  }

  return { actors, ties, actorIds };
}
