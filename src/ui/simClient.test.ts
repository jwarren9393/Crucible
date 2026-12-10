import { beforeEach, describe, expect, it } from 'vitest';
import modernMetro from '../packs/modern-metro.json';
import { asPackId } from '../sim/ids';
import { hashWorldState } from '../sim/hashState';
import type { WorldConfig } from '../sim/types';
import { __resetWorkerForTests } from '../worker/simWorker';
import { SimClient } from './simClient';

const config: WorldConfig = {
  packId: asPackId('modern-metro'),
  seed: 5,
  name: 'Client Bay',
  scale: 'compact',
  pressures: {
    institutionalCorruption: 50,
    factionVolatility: 50,
    violenceCeiling: 50,
    rumorVelocity: 50,
  },
  resolutionMode: 'narrative',
  bakeYears: 1,
};

describe('SimClient worker integration', () => {
  beforeEach(() => {
    __resetWorkerForTests();
  });

  it('LOAD_PACK → GENESIS → BAKE with progress → SNAPSHOT → CITY_BRIEF', async () => {
    const client = SimClient.createInline();
    const lines: string[] = [];
    try {
      const pack = await client.loadPack(modernMetro);
      expect(String(pack.id)).toBe('modern-metro');

      const gen = await client.genesis(config);
      expect(Object.keys(gen.state.factions).length).toBe(6);
      expect(gen.hash).toBe(hashWorldState(gen.state));

      const baked = await client.bake(1, (p) => {
        lines.push(`Y${p.year}:${p.line}`);
      });
      expect(lines.length).toBe(1);
      expect(baked.state.time.day).toBe(365);
      expect(baked.hash).toBe(hashWorldState(baked.state));

      const snap = await client.snapshot();
      expect(snap.hash).toBe(baked.hash);

      const brief = await client.getCityBrief();
      expect(brief.worldName).toBe('Client Bay');
      expect(brief.dominantFactionNames.length).toBeGreaterThan(0);
    } finally {
      client.dispose();
    }
  });

  it('LOAD_STATE then TICK advances the restored world', async () => {
    const client = SimClient.createInline();
    try {
      await client.loadPack(modernMetro);
      const { state } = await client.genesis(config);
      state.nodes[Object.keys(state.nodes)[0]!]!.name = 'Pier Rename';
      const loaded = await client.loadState(state);
      expect(loaded.state.nodes[Object.keys(state.nodes)[0]!]?.name).toBe(
        'Pier Rename',
      );

      const ticked = await client.tick(4);
      expect(ticked.state.time.day).toBe(1);
    } finally {
      client.dispose();
    }
  });
});
