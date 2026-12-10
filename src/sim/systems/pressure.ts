import type { Node, PressureDials, WorldState } from '../types';

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

export function clampDials(dials: PressureDials): PressureDials {
  return {
    d0: clamp(dials.d0),
    d1: clamp(dials.d1),
    d2: clamp(dials.d2),
    d3: clamp(dials.d3),
  };
}

/** Nudge dials on a node (engine indices only — labels come from pack). */
export function adjustPressure(
  state: WorldState,
  nodeId: string,
  delta: Partial<PressureDials>,
): void {
  const node = state.nodes[nodeId];
  if (!node) return;
  node.dials = clampDials({
    d0: node.dials.d0 + (delta.d0 ?? 0),
    d1: node.dials.d1 + (delta.d1 ?? 0),
    d2: node.dials.d2 + (delta.d2 ?? 0),
    d3: node.dials.d3 + (delta.d3 ?? 0),
  });
  node.tags = derivePressureTags(node.dials);
}

/**
 * Atmospheric tags from dial thresholds.
 * Generic tag ids — UI/pack can map to display copy later.
 */
export function derivePressureTags(dials: PressureDials): string[] {
  const tags: string[] = [];
  if (dials.d0 >= 70) tags.push('lockdown_patrols');
  else if (dials.d0 >= 45) tags.push('visible_patrols');
  if (dials.d1 >= 70) tags.push('booming_nightlife');
  else if (dials.d1 <= 30) tags.push('hard_times');
  if (dials.d2 >= 70) tags.push('turf_war_simmering');
  else if (dials.d2 >= 45) tags.push('street_edgy');
  if (dials.d3 <= 30) tags.push('control_fracturing');
  else if (dials.d3 >= 75) tags.push('firm_grip');
  return tags;
}

export function refreshAllNodeTags(state: WorldState): void {
  for (const node of Object.values(state.nodes) as Node[]) {
    node.tags = derivePressureTags(node.dials);
  }
}
