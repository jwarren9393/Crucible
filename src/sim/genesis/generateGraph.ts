import {
  asNodeId,
  asRouteId,
  asVenueId,
  makeNodeId,
  makeRouteId,
  makeVenueId,
} from '../ids';
import type { Rng } from '../rng';
import { derivePressureTags } from '../systems/pressure';
import type { Node, Route, Venue, WorldScale } from '../types';
import type { WorldPack } from '../pack/packTypes';

export interface GraphResult {
  nodes: Record<string, Node>;
  routes: Record<string, Route>;
  venues: Record<string, Venue>;
  nodeIds: string[];
}

function uniquePick(rng: Rng, pool: string[], count: number): string[] {
  const shuffled = rng.shuffle(pool);
  if (shuffled.length >= count) return shuffled.slice(0, count);
  const out = shuffled.slice();
  let i = 0;
  while (out.length < count) {
    out.push(`${shuffled[i % shuffled.length]}_${out.length}`);
    i += 1;
  }
  return out;
}

/**
 * Build a connected bidirectional district graph with venues.
 */
export function generateGraph(
  pack: WorldPack,
  scale: WorldScale,
  rng: Rng,
): GraphResult {
  const nodeCount = pack.scales[scale].nodeCount;
  const names = uniquePick(rng, pack.namePools.node, nodeCount);
  const nodes: Record<string, Node> = {};
  const venues: Record<string, Venue> = {};
  const nodeIds: string[] = [];

  for (let i = 0; i < nodeCount; i += 1) {
    const id = makeNodeId(`${i}`);
    nodeIds.push(id);
    const dials = {
      d0: rng.int(20, 55),
      d1: rng.int(30, 70),
      d2: rng.int(15, 50),
      d3: rng.int(40, 75),
    };
    const venueCount = rng.int(2, 4);
    const venueIds: string[] = [];
    for (let v = 0; v < venueCount; v += 1) {
      const arch = rng.pick(pack.venueArchetypes);
      const venueId = makeVenueId(`${i}_${v}`);
      const venueName =
        pack.namePools.venue[(i * 3 + v) % pack.namePools.venue.length] ??
        `${arch.label} ${i}`;
      venues[venueId] = {
        id: asVenueId(venueId),
        nodeId: asNodeId(id),
        name: `${venueName}`,
        archetypeId: arch.id,
        publicAccess: arch.publicAccess,
      };
      venueIds.push(venueId);
    }
    nodes[id] = {
      id: asNodeId(id),
      name: names[i]!,
      dials,
      tags: derivePressureTags(dials),
      venueIds: venueIds as Node['venueIds'],
    };
  }

  const routes: Record<string, Route> = {};
  const adj = new Map<string, Set<string>>();
  for (const id of nodeIds) adj.set(id, new Set());

  const addRoute = (a: string, b: string, travelSegments: number) => {
    if (a === b) return;
    const setA = adj.get(a)!;
    const setB = adj.get(b)!;
    if (setA.has(b)) return;
    if (setA.size >= pack.graph.maxDegree || setB.size >= pack.graph.maxDegree) {
      return;
    }
    setA.add(b);
    setB.add(a);
    const forwardId = makeRouteId(`${a}_${b}`);
    routes[forwardId] = {
      id: asRouteId(forwardId),
      fromNodeId: asNodeId(a),
      toNodeId: asNodeId(b),
      travelSegments,
      status: 'clear',
    };
    if (pack.graph.bidirectionalRoutes) {
      const backId = makeRouteId(`${b}_${a}`);
      routes[backId] = {
        id: asRouteId(backId),
        fromNodeId: asNodeId(b),
        toNodeId: asNodeId(a),
        travelSegments,
        status: 'clear',
      };
    }
  };

  // Ring backbone → connected
  for (let i = 0; i < nodeIds.length; i += 1) {
    const a = nodeIds[i]!;
    const b = nodeIds[(i + 1) % nodeIds.length]!;
    addRoute(a, b, rng.int(1, 2));
  }

  // Extra edges up toward min/max degree
  const attempts = nodeIds.length * 6;
  for (let t = 0; t < attempts; t += 1) {
    const a = rng.pick(nodeIds);
    const b = rng.pick(nodeIds);
    if (a === b) continue;
    if ((adj.get(a)?.size ?? 0) < pack.graph.minDegree) {
      addRoute(a, b, rng.int(1, 3));
    } else if (rng.next() < 0.35) {
      addRoute(a, b, rng.int(1, 3));
    }
  }

  return { nodes, routes, venues, nodeIds };
}
