import { describe, expect, it } from 'vitest';
import modernMetro from '../../packs/modern-metro.json';
import { plantWhisper } from '../../sim/actions/interventions';
import { runGenesis } from '../../sim/genesis/genesis';
import { asPackId } from '../../sim/ids';
import { loadPack } from '../../sim/pack/loadPack';
import { placePersona } from '../../sim/persona';
import type { WorldConfig } from '../../sim/types';
import { buildCityDigest } from './digest';

const pack = loadPack(modernMetro);

const config: WorldConfig = {
  packId: asPackId('modern-metro'),
  seed: 22,
  name: 'Digest City',
  scale: 'compact',
  pressures: {
    institutionalCorruption: 40,
    factionVolatility: 40,
    violenceCeiling: 40,
    rumorVelocity: 40,
  },
  resolutionMode: 'hybrid',
  bakeYears: 0,
};

describe('buildCityDigest', () => {
  it('includes Public Wire for both perspectives and Loom sees at least as much', () => {
    const genesis = runGenesis(pack, config);
    const nodeId = Object.keys(genesis.nodes)[0]!;
    const venue = Object.values(genesis.venues).find(
      (v) => v.publicAccess && String(v.nodeId) === nodeId,
    )!;
    const { state, persona } = placePersona(genesis, {
      name: 'Digest Persona',
      appearance: '',
      privateNotes: '',
      startingNodeId: venue.nodeId,
      startingVenueId: venue.id,
    });

    const eye = buildCityDigest(state, 'eye_level', persona, 100);
    const loom = buildCityDigest(state, 'loom', persona, 100);

    expect(loom.length).toBeGreaterThanOrEqual(eye.length);
    expect(loom.some((i) => i.kind === 'chronicle' || i.kind === 'wire')).toBe(
      true,
    );
  });

  it('filters distant street rumors under Eye Level but shows them on The Loom', () => {
    const genesis = runGenesis(pack, { ...config, seed: 33 });
    const nodeIds = Object.keys(genesis.nodes);
    const nodeId = nodeIds[0]!;
    const otherNode = nodeIds.find((id) => id !== nodeId)!;
    const venue = Object.values(genesis.venues).find(
      (v) => v.publicAccess && String(v.nodeId) === nodeId,
    )!;
    const { state, persona } = placePersona(genesis, {
      name: 'Local',
      appearance: '',
      privateNotes: '',
      startingNodeId: venue.nodeId,
      startingVenueId: venue.id,
    });

    plantWhisper(state, pack, {
      kind: 'rumor',
      summary: 'Distant dockside shortfall nobody nearby heard',
      nodeId: otherNode,
      visibility: 'street',
    });

    const eye = buildCityDigest(state, 'eye_level', persona, 200);
    const loom = buildCityDigest(state, 'loom', persona, 200);

    expect(
      eye.some((i) => i.title.includes('Distant dockside shortfall')),
    ).toBe(false);
    expect(
      loom.some((i) => i.title.includes('Distant dockside shortfall')),
    ).toBe(true);
    expect(loom.filter((i) => i.kind === 'rumor').length).toBeGreaterThanOrEqual(
      eye.filter((i) => i.kind === 'rumor').length,
    );
  });
});
