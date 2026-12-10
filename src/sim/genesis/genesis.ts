import { resetIdCounters, makeWorldId, asPackId } from '../ids';
import { createRng } from '../rng';
import { appendChronicle } from '../systems/chronicle';
import type { WorldConfig, WorldState } from '../types';
import type { WorldPack } from '../pack/packTypes';
import { generateGraph } from './generateGraph';
import { generateFactions } from './generateFactions';
import { generateActors } from './generateActors';

/**
 * Deterministic world genesis from pack + config.
 * Resets id counters so identical seeds reproduce identical WorldState hashes.
 */
export function runGenesis(pack: WorldPack, config: WorldConfig): WorldState {
  resetIdCounters(0);
  const root = createRng(config.seed);
  const graphRng = root.fork('graph');
  const factionRng = root.fork('factions');
  const actorRng = root.fork('actors');

  const worldName =
    config.name.trim().length > 0
      ? config.name
      : root.fork('cityName').pick(pack.namePools.city);

  const graph = generateGraph(pack, config.scale, graphRng);
  const factionResult = generateFactions(pack, graph.nodeIds, factionRng);
  const actorResult = generateActors(
    pack,
    config.scale,
    graph.nodes,
    factionResult.factions,
    factionResult.factionIds,
    actorRng,
  );

  const state: WorldState = {
    id: makeWorldId(`${config.seed}`),
    config: {
      ...config,
      packId: asPackId(String(pack.id)),
      name: worldName,
    },
    time: { day: 0, segment: 0, tick: 0 },
    nodes: graph.nodes,
    routes: graph.routes,
    venues: graph.venues,
    factions: factionResult.factions,
    agendas: factionResult.agendas,
    actors: actorResult.actors,
    ties: actorResult.ties,
    rumors: {},
    publicWire: [],
    chronicle: [],
  };

  appendChronicle(state, {
    eventType: 'world_genesis',
    summary: `${worldName} comes online — ${graph.nodeIds.length} nodes, ${factionResult.factionIds.length} factions, ${actorResult.actorIds.length} actors.`,
    visibility: 'public',
    factionIds: factionResult.factionIds.map((id) => factionResult.factions[id]!.id),
  });

  return state;
}
