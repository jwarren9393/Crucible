import { describe, expect, it } from 'vitest';
import modernMetro from '../../packs/modern-metro.json';
import { asPackId } from '../ids';
import { hashWorldState } from '../hashState';
import { loadPack } from '../pack/loadPack';
import type { WorldConfig } from '../types';
import { runGenesis } from './genesis';

const pack = loadPack(modernMetro);

function config(seed: number, scale: WorldConfig['scale'] = 'compact'): WorldConfig {
  return {
    packId: asPackId('modern-metro'),
    seed,
    name: 'Test Metro',
    scale,
    pressures: {
      institutionalCorruption: 55,
      factionVolatility: 70,
      violenceCeiling: 60,
      rumorVelocity: 65,
    },
    resolutionMode: 'hybrid',
    bakeYears: 3,
  };
}

describe('runGenesis', () => {
  it('is seed-reproducible via hashWorldState', () => {
    const a = runGenesis(pack, config(42));
    const b = runGenesis(pack, config(42));
    expect(hashWorldState(a)).toBe(hashWorldState(b));
  });

  it('diverges across seeds', () => {
    const a = runGenesis(pack, config(1));
    const b = runGenesis(pack, config(2));
    expect(hashWorldState(a)).not.toBe(hashWorldState(b));
  });

  it('builds graph, 5–6 factions, and 60–120 actors', () => {
    const world = runGenesis(pack, config(99, 'standard'));
    const nodeCount = Object.keys(world.nodes).length;
    expect(nodeCount).toBe(10);
    expect(Object.keys(world.routes).length).toBeGreaterThan(nodeCount);
    expect(Object.keys(world.factions).length).toBe(6);
    const actors = Object.keys(world.actors).length;
    expect(actors).toBeGreaterThanOrEqual(80);
    expect(actors).toBeLessThanOrEqual(100);
    expect(Object.keys(world.ties).length).toBeGreaterThan(20);
    expect(world.chronicle[0]?.eventType).toBe('world_genesis');
  });
});
