import type { Node, Route, WorldState } from '../../sim/types';

export interface MapPoint {
  id: string;
  x: number;
  y: number;
  node: Node;
}

export interface MapEdge {
  id: string;
  route: Route;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Deterministic circular layout for district nodes (stable across renders). */
export function layoutAtlas(
  state: WorldState,
  width = 640,
  height = 480,
  padding = 56,
): { points: MapPoint[]; edges: MapEdge[] } {
  const ids = Object.keys(state.nodes).sort();
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) / 2 - padding;
  const points: MapPoint[] = [];
  const byId = new Map<string, MapPoint>();

  ids.forEach((id, i) => {
    const angle = (Math.PI * 2 * i) / ids.length - Math.PI / 2;
    const point: MapPoint = {
      id,
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      node: state.nodes[id]!,
    };
    points.push(point);
    byId.set(id, point);
  });

  const edges: MapEdge[] = [];
  const seen = new Set<string>();
  for (const route of Object.values(state.routes)) {
    const a = byId.get(String(route.fromNodeId));
    const b = byId.get(String(route.toNodeId));
    if (!a || !b) continue;
    const key = [a.id, b.id].sort().join('|');
    // Draw undirected once for bidirectional pairs
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({
      id: String(route.id),
      route,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
    });
  }

  return { points, edges };
}

export type AtlasLens =
  | 'none'
  | 'faction'
  | 'heat'
  | 'prosperity'
  | 'tension'
  | 'stability';

export function factionColor(index: number): string {
  const palette = [
    '#c4a35a',
    '#8f9e8b',
    '#b07d62',
    '#7a8fa3',
    '#9a7aa0',
    '#a67c52',
  ];
  return palette[index % palette.length]!;
}

export function dialColor(value: number, invert = false): string {
  const t = Math.max(0, Math.min(100, value)) / 100;
  const v = invert ? 1 - t : t;
  // bone → amber → danger
  if (v < 0.35) return '#6f6558';
  if (v < 0.65) return '#c4a35a';
  return '#c97868';
}

export function controllingFactionId(
  state: WorldState,
  nodeId: string,
): string | null {
  for (const faction of Object.values(state.factions)) {
    if (faction.controlledNodeIds.some((id) => String(id) === nodeId)) {
      return String(faction.id);
    }
  }
  return null;
}
