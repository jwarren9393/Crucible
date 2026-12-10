import { SEGMENTS_PER_DAY } from '../constants';
import type { WorldPack } from '../pack/packTypes';
import { tickSegments } from '../tick';
import type { DaySegment, WorldState } from '../types';
import { appendChronicle } from '../systems/chronicle';

export type PassTimeKind =
  | 'segments'
  | 'until_segment'
  | 'rest_until_morning'
  | 'pass_days'
  | 'lay_low';

export interface PassTimeRequest {
  kind: PassTimeKind;
  /** For `segments` — how many segments to advance. */
  segments?: number;
  /** For `until_segment` — target day-segment index. */
  untilSegment?: DaySegment;
  /** For `pass_days` / `lay_low` — number of full days. */
  days?: number;
  /** Optional actor name for chronicle flavor. */
  actorName?: string;
}

export interface PassTimeResult {
  segmentsAdvanced: number;
}

function segmentsUntilMorning(state: WorldState): number {
  // Advance to next day’s Morning (segment 0), or 1 full day if already Morning.
  if (state.time.segment === 0) return SEGMENTS_PER_DAY;
  return SEGMENTS_PER_DAY - state.time.segment;
}

function segmentsUntil(state: WorldState, target: DaySegment): number {
  if (state.time.segment === target) return SEGMENTS_PER_DAY;
  if (target > state.time.segment) return target - state.time.segment;
  return SEGMENTS_PER_DAY - state.time.segment + target;
}

function resolveSegmentCount(
  state: WorldState,
  request: PassTimeRequest,
): number {
  switch (request.kind) {
    case 'segments':
      return Math.max(0, Math.floor(request.segments ?? 1));
    case 'until_segment':
      return segmentsUntil(state, (request.untilSegment ?? 2) as DaySegment);
    case 'rest_until_morning':
      return segmentsUntilMorning(state);
    case 'pass_days':
      return Math.max(0, Math.floor(request.days ?? 1)) * SEGMENTS_PER_DAY;
    case 'lay_low':
      return Math.max(1, Math.floor(request.days ?? 7)) * SEGMENTS_PER_DAY;
    default: {
      const _exhaustive: never = request.kind;
      throw new Error(`Unknown pass-time kind: ${_exhaustive}`);
    }
  }
}

function chronicleSummary(
  request: PassTimeRequest,
  segments: number,
): string {
  const who = request.actorName ? `${request.actorName} ` : '';
  switch (request.kind) {
    case 'rest_until_morning':
      return `${who}rests until morning (${segments} segments).`.trim();
    case 'lay_low':
      return `${who}lays low for ${request.days ?? 7} days.`.trim();
    case 'pass_days':
      return `${who}passes ${request.days ?? 1} day(s).`.trim();
    case 'until_segment':
      return `${who}waits until segment ${request.untilSegment} (${segments} segments).`.trim();
    default:
      return `${who}passes ${segments} segment(s).`.trim();
  }
}

/**
 * Advance time on player intent. Ticks the whole city concurrently.
 */
export function passTime(
  state: WorldState,
  pack: WorldPack,
  request: PassTimeRequest,
): PassTimeResult {
  const segments = resolveSegmentCount(state, request);
  if (segments <= 0) return { segmentsAdvanced: 0 };

  appendChronicle(state, {
    eventType: 'pass_time',
    summary: chronicleSummary(request, segments),
    visibility: 'street',
    actorIds: [],
  });

  tickSegments(state, pack, segments);
  return { segmentsAdvanced: segments };
}
