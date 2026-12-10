import { describe, expect, it } from 'vitest';
import modernMetro from '../packs/modern-metro.json';
import { runGenesis } from './genesis/genesis';
import { asPackId } from './ids';
import { loadPack } from './pack/loadPack';
import { actorsAtVenue, placePersona, publicVenuesInNode } from './persona';
import type { WorldConfig } from './types';

const pack = loadPack(modernMetro);
const config: WorldConfig = {
  packId: asPackId('modern-metro'),
  seed: 3,
  name: 'Persona Port',
  scale: 'compact',
  pressures: {
    institutionalCorruption: 40,
    factionVolatility: 40,
    violenceCeiling: 40,
    rumorVelocity: 40,
  },
  resolutionMode: 'dice',
  bakeYears: 0,
};

describe('placePersona', () => {
  it('inserts a factionless actor at a public venue', () => {
    const state = runGenesis(pack, config);
    const nodeId = Object.keys(state.nodes)[0]!;
    const venues = publicVenuesInNode(state, nodeId);
    expect(venues.length).toBeGreaterThan(0);
    const venue = venues[0]!;

    const { state: next, persona } = placePersona(state, {
      name: 'Ash',
      appearance: 'scarred knuckles',
      privateNotes: '',
      startingNodeId: venue.nodeId,
      startingVenueId: venue.id,
    });

    expect(persona.actorId).toBeTruthy();
    expect(next.actors[String(persona.actorId)]?.factionId).toBeNull();
    expect(next.actors[String(persona.actorId)]?.location).toEqual({
      kind: 'at',
      nodeId: venue.nodeId,
      venueId: venue.id,
    });

    const present = actorsAtVenue(next, venue.id);
    expect(present.every((a) => a.role !== 'persona')).toBe(true);
  });
});
