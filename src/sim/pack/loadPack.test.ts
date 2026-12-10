import { describe, expect, it } from 'vitest';
import modernMetro from '../../packs/modern-metro.json';
import { loadPack } from './loadPack';
import { PackValidationError } from './validatePack';

describe('loadPack / modern-metro', () => {
  it('validates the Modern Metro v1 pack', () => {
    const pack = loadPack(modernMetro);
    expect(pack.id).toBe('modern-metro');
    expect(pack.displayName).toBe('Modern Metro');
    expect(pack.labels.daySegments).toHaveLength(4);
    expect(pack.labels.pressureDials).toEqual([
      'Police Heat',
      'Prosperity',
      'Street Tension',
      'Control Stability',
    ]);
    expect(pack.scales.compact.nodeCount).toBe(8);
    expect(pack.scales.standard.nodeCount).toBe(10);
    expect(pack.scales.sprawling.nodeCount).toBe(12);
    expect(pack.factionTemplates).toHaveLength(6);
    expect(pack.bakePresetsYears).toEqual([1, 3, 5]);
  });

  it('rejects malformed packs', () => {
    expect(() => loadPack({ id: 'x' })).toThrow(PackValidationError);
  });

  it('rejects packs with too few factions', () => {
    const bad = structuredClone(modernMetro);
    bad.factionTemplates = bad.factionTemplates.slice(0, 2);
    expect(() => loadPack(bad)).toThrow(/5–6/);
  });
});
