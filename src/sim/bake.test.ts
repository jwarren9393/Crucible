import { describe, expect, it } from 'vitest';
import modernMetro from '../packs/modern-metro.json';
import { bakeHistory } from './bake';
import { buildCityBrief } from './cityBrief';
import { runGenesis } from './genesis/genesis';
import { hashWorldState } from './hashState';
import { asPackId } from './ids';
import { loadPack } from './pack/loadPack';
import { DAYS_PER_YEAR } from './constants';
import type { WorldConfig } from './types';

const pack = loadPack(modernMetro);

function config(seed: number): WorldConfig {
  return {
    packId: asPackId('modern-metro'),
    seed,
    name: 'Bake Harbor',
    scale: 'compact',
    pressures: {
      institutionalCorruption: 50,
      factionVolatility: 75,
      violenceCeiling: 55,
      rumorVelocity: 60,
    },
    resolutionMode: 'hybrid',
    bakeYears: 3,
  };
}

describe('bakeHistory', () => {
  it('reproduces identical hashes for the same seed after a multi-year bake', () => {
    const a = runGenesis(pack, config(4242));
    const b = runGenesis(pack, config(4242));
    bakeHistory(a, pack, { years: 1 });
    bakeHistory(b, pack, { years: 1 });
    expect(hashWorldState(a)).toBe(hashWorldState(b));
    expect(a.time.day).toBe(DAYS_PER_YEAR);
  });

  it('bakes 3 years quickly with clashes, travel, and city brief', () => {
    const state = runGenesis(pack, config(777));
    const lines: string[] = [];
    const t0 = performance.now();
    bakeHistory(state, pack, {
      years: 3,
      onProgress: (p) => lines.push(p.line),
    });
    const elapsed = performance.now() - t0;

    expect(elapsed).toBeLessThan(2000);
    expect(state.time.day).toBe(DAYS_PER_YEAR * 3);
    expect(lines).toHaveLength(3);

    const clashes = state.chronicle.filter((e) => e.eventType === 'faction_clash');
    expect(clashes.length).toBeGreaterThan(0);

    const brief = buildCityBrief(state);
    expect(brief.worldName).toBe('Bake Harbor');
    expect(brief.dominantFactionNames.length).toBeGreaterThan(0);
    expect(brief.hotNodeNames.length).toBeGreaterThan(0);
  });
});
