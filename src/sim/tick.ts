import { SEGMENTS_PER_DAY } from './constants';
import { createRng } from './rng';
import type { DaySegment, WorldState } from './types';
import type { WorldPack } from './pack/packTypes';
import { stepAgendas } from './systems/agendas';
import { stepMovement } from './systems/movement';
import { stepRumors } from './systems/rumors';

function advanceClock(state: WorldState): void {
  const nextTick = state.time.tick + 1;
  const nextSegment = ((state.time.segment + 1) % SEGMENTS_PER_DAY) as DaySegment;
  const day =
    state.time.segment === SEGMENTS_PER_DAY - 1
      ? state.time.day + 1
      : state.time.day;
  state.time = {
    day,
    segment: nextSegment,
    tick: nextTick,
  };
}

/**
 * Advance the world by one day-segment.
 * Deterministic given (state, pack, config.seed) and prior tick count.
 */
export function tickSegment(state: WorldState, pack: WorldPack): void {
  advanceClock(state);
  const rng = createRng(state.config.seed).fork(`tick:${state.time.tick}`);
  stepMovement(state, rng.fork('movement'));
  stepAgendas(state, pack, rng.fork('agendas'));
  stepRumors(state, pack, rng.fork('rumors'));
}

/** Advance multiple segments in order. */
export function tickSegments(
  state: WorldState,
  pack: WorldPack,
  count: number,
): void {
  const n = Math.max(0, Math.floor(count));
  for (let i = 0; i < n; i += 1) {
    tickSegment(state, pack);
  }
}
