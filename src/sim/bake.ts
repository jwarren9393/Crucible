import { DAYS_PER_YEAR, SEGMENTS_PER_DAY } from './constants';
import { tickSegment } from './tick';
import type { WorldState } from './types';
import type { WorldPack } from './pack/packTypes';

export interface BakeProgress {
  year: number;
  day: number;
  line: string;
}

export interface BakeOptions {
  years: number;
  onProgress?: (progress: BakeProgress) => void;
}

/**
 * Multi-year history bake. Runs `years * 365 * 4` segment ticks.
 * Emits progress roughly once per simulated year (major chronicle line).
 */
export function bakeHistory(
  state: WorldState,
  pack: WorldPack,
  options: BakeOptions,
): WorldState {
  const years = Math.max(0, Math.floor(options.years));
  const totalDays = years * DAYS_PER_YEAR;
  const startDay = state.time.day;

  for (let d = 0; d < totalDays; d += 1) {
    for (let s = 0; s < SEGMENTS_PER_DAY; s += 1) {
      tickSegment(state, pack);
    }

    const dayIndex = d + 1;
    if (dayIndex % DAYS_PER_YEAR === 0) {
      const year = dayIndex / DAYS_PER_YEAR;
      const line = pickYearLine(state, year);
      options.onProgress?.({
        year,
        day: startDay + dayIndex,
        line,
      });
    }
  }

  return state;
}

function pickYearLine(state: WorldState, year: number): string {
  const clashes = state.chronicle.filter((e) => e.eventType === 'faction_clash');
  const recent = clashes.length > 0 ? clashes[clashes.length - 1] : null;
  if (recent) {
    return `Year ${year}: ${recent.summary}`;
  }
  const last = state.chronicle[state.chronicle.length - 1];
  if (last) {
    return `Year ${year}: ${last.summary}`;
  }
  return `Year ${year}: The city turns quietly.`;
}
