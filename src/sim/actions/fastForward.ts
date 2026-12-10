import type { WorldPack } from '../pack/packTypes';
import { tickSegment } from '../tick';
import type { Faction, WorldState } from '../types';

export type AutoPauseTriggerKind =
  | 'faction_collapse'
  | 'major_conflict'
  | 'heat_threshold'
  | 'tension_threshold'
  | 'chronicle_event';

export interface AutoPauseWatch {
  /** Which predicates to evaluate after each segment. */
  triggers: AutoPauseTriggerKind[];
  /** Police Heat (d0) threshold — default 80. */
  heatThreshold?: number;
  /** Street Tension (d2) threshold — default 80. */
  tensionThreshold?: number;
  /** Resource floor for faction collapse — default 8 total. */
  collapseResourceFloor?: number;
  /** Chronicle event types that count as major (defaults provided). */
  majorEventTypes?: string[];
}

export interface FastForwardRequest {
  /** Max segments to advance before stopping. */
  maxSegments: number;
  watch?: AutoPauseWatch;
}

export interface AutoPauseHit {
  kind: AutoPauseTriggerKind;
  detail: string;
}

export interface FastForwardResult {
  segmentsAdvanced: number;
  paused: boolean;
  pauseHit: AutoPauseHit | null;
}

const DEFAULT_MAJOR_EVENTS = [
  'faction_clash',
  'betrayal',
  'agenda_completed',
  'catalyst_raid',
  'catalyst_scandal',
  'catalyst_hit',
  'catalyst_outage',
  'catalyst_custom',
];

function factionResourceTotal(faction: Faction): number {
  return (
    faction.resources.influence +
    faction.resources.muscle +
    faction.resources.capital
  );
}

function snapshotFactionFloors(state: WorldState): Map<string, number> {
  const map = new Map<string, number>();
  for (const [id, f] of Object.entries(state.factions)) {
    map.set(id, factionResourceTotal(f));
  }
  return map;
}

function evaluateWatch(
  state: WorldState,
  watch: AutoPauseWatch,
  beforeTick: number,
  priorFactions: Map<string, number>,
): AutoPauseHit | null {
  const triggers = new Set(watch.triggers);
  const heatThreshold = watch.heatThreshold ?? 80;
  const tensionThreshold = watch.tensionThreshold ?? 80;
  const floor = watch.collapseResourceFloor ?? 8;
  const majorTypes = new Set(watch.majorEventTypes ?? DEFAULT_MAJOR_EVENTS);

  if (triggers.has('faction_collapse')) {
    for (const [id, faction] of Object.entries(state.factions)) {
      const total = factionResourceTotal(faction);
      const prior = priorFactions.get(id) ?? total;
      if (total <= floor && prior > floor) {
        return {
          kind: 'faction_collapse',
          detail: `${faction.name} collapses (resources ${total})`,
        };
      }
      // Also catch abrupt control loss.
      if (faction.controlledNodeIds.length === 0 && prior > floor * 2) {
        return {
          kind: 'faction_collapse',
          detail: `${faction.name} loses all district control`,
        };
      }
    }
  }

  if (
    triggers.has('major_conflict') ||
    triggers.has('chronicle_event')
  ) {
    for (let i = state.chronicle.length - 1; i >= 0; i -= 1) {
      const e = state.chronicle[i]!;
      if (e.timestamp.tick <= beforeTick) break;
      if (majorTypes.has(e.eventType)) {
        return {
          kind: triggers.has('major_conflict')
            ? 'major_conflict'
            : 'chronicle_event',
          detail: e.summary,
        };
      }
    }
  }

  if (triggers.has('heat_threshold')) {
    for (const node of Object.values(state.nodes)) {
      if (node.dials.d0 >= heatThreshold) {
        return {
          kind: 'heat_threshold',
          detail: `${node.name} heat ${node.dials.d0} ≥ ${heatThreshold}`,
        };
      }
    }
  }

  if (triggers.has('tension_threshold')) {
    for (const node of Object.values(state.nodes)) {
      if (node.dials.d2 >= tensionThreshold) {
        return {
          kind: 'tension_threshold',
          detail: `${node.name} tension ${node.dials.d2} ≥ ${tensionThreshold}`,
        };
      }
    }
  }

  return null;
}

/**
 * Macro time fast-forward with optional Auto-Pause watch triggers (The Loom).
 */
export function fastForward(
  state: WorldState,
  pack: WorldPack,
  request: FastForwardRequest,
): FastForwardResult {
  const max = Math.max(0, Math.floor(request.maxSegments));
  if (max === 0) {
    return { segmentsAdvanced: 0, paused: false, pauseHit: null };
  }

  const watch = request.watch;
  let advanced = 0;

  for (let i = 0; i < max; i += 1) {
    const beforeTick = state.time.tick;
    const priorFactions = watch
      ? snapshotFactionFloors(state)
      : new Map<string, number>();

    tickSegment(state, pack);
    advanced += 1;

    if (watch && watch.triggers.length > 0) {
      const hit = evaluateWatch(state, watch, beforeTick, priorFactions);
      if (hit) {
        return { segmentsAdvanced: advanced, paused: true, pauseHit: hit };
      }
    }
  }

  return { segmentsAdvanced: advanced, paused: false, pauseHit: null };
}
