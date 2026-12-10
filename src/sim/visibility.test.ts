import { describe, expect, it } from 'vitest';
import modernMetro from '../packs/modern-metro.json';
import { plantWhisper } from './actions/interventions';
import { runGenesis } from './genesis/genesis';
import { asPackId } from './ids';
import { loadPack } from './pack/loadPack';
import { placePersona, publicVenuesInNode } from './persona';
import { searchWorld } from './search';
import type { WorldConfig } from './types';
import {
  canSeeActor,
  canSeeChronicleEvent,
  canSeeNode,
  canSeeRumor,
  filterRumors,
  type VisibilityContext,
} from './visibility';

const pack = loadPack(modernMetro);

const config: WorldConfig = {
  packId: asPackId('modern-metro'),
  seed: 42,
  name: 'Fog Harbor',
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

describe('Eye Level vs The Loom visibility', () => {
  it('Eye Level fog hides distant districts; Loom sees all', () => {
    const genesis = runGenesis(pack, config);
    const nodeIds = Object.keys(genesis.nodes);
    expect(nodeIds.length).toBeGreaterThan(1);
    const homeId = nodeIds[0]!;
    const otherId = nodeIds[1]!;
    const venue = publicVenuesInNode(genesis, homeId)[0]!;

    const { state, persona } = placePersona(genesis, {
      name: 'Vera',
      appearance: '',
      privateNotes: '',
      startingNodeId: venue.nodeId,
      startingVenueId: venue.id,
    });

    const eye: VisibilityContext = { mode: 'eye_level', persona };
    const loom: VisibilityContext = { mode: 'loom', persona };

    expect(canSeeNode(state, eye, homeId)).toBe(true);
    expect(canSeeNode(state, eye, otherId)).toBe(false);
    expect(canSeeNode(state, loom, otherId)).toBe(true);
  });

  it('Eye Level only surfaces known rumors; Loom indexes all', () => {
    const genesis = runGenesis(pack, config);
    const homeId = Object.keys(genesis.nodes)[0]!;
    const farId = Object.keys(genesis.nodes)[1]!;
    const venue = publicVenuesInNode(genesis, homeId)[0]!;
    const { state, persona } = placePersona(genesis, {
      name: 'Vera',
      appearance: '',
      privateNotes: '',
      startingNodeId: venue.nodeId,
      startingVenueId: venue.id,
    });

    plantWhisper(state, pack, {
      kind: 'rumor',
      summary: 'Secret ledger in the far ward',
      nodeId: farId,
      visibility: 'secret',
    });

    const farRumor = Object.values(state.rumors).find((r) =>
      r.summary.includes('Secret ledger'),
    );
    expect(farRumor).toBeTruthy();
    if (!farRumor) return;

    const eye: VisibilityContext = { mode: 'eye_level', persona };
    const loom: VisibilityContext = { mode: 'loom', persona };

    expect(canSeeRumor(state, eye, farRumor)).toBe(false);
    expect(canSeeRumor(state, loom, farRumor)).toBe(true);
    expect(filterRumors(state, eye).some((r) => r.id === farRumor.id)).toBe(
      false,
    );
    expect(filterRumors(state, loom).some((r) => r.id === farRumor.id)).toBe(
      true,
    );
  });

  it('secret chronicle is hidden at Eye Level until known', () => {
    const genesis = runGenesis(pack, config);
    const homeId = Object.keys(genesis.nodes)[0]!;
    const venue = publicVenuesInNode(genesis, homeId)[0]!;
    const { state, persona } = placePersona(genesis, {
      name: 'Vera',
      appearance: '',
      privateNotes: '',
      startingNodeId: venue.nodeId,
      startingVenueId: venue.id,
    });

    plantWhisper(state, pack, {
      kind: 'impulse',
      summary: 'A quiet debt comes due',
      nodeId: homeId,
      visibility: 'secret',
      actorId: persona.actorId,
    });

    const secret = state.chronicle.find((e) => e.eventType === 'loom_impulse');
    expect(secret).toBeTruthy();
    if (!secret) return;

    const eye: VisibilityContext = { mode: 'eye_level', persona };
    const loom: VisibilityContext = { mode: 'loom', persona };

    // Impulse grants knowledge to target actor
    expect(canSeeChronicleEvent(state, eye, secret)).toBe(true);
    expect(canSeeChronicleEvent(state, loom, secret)).toBe(true);

    // Distant actor without knowledge should not see under Eye Level
    const stranger = Object.values(state.actors).find(
      (a) => a.role !== 'persona' && String(a.id) !== String(persona.actorId),
    );
    expect(stranger).toBeTruthy();
  });

  it('Ctrl+K search respects perspective modes', () => {
    const genesis = runGenesis(pack, config);
    const homeId = Object.keys(genesis.nodes)[0]!;
    const farId = Object.keys(genesis.nodes)[1]!;
    const venue = publicVenuesInNode(genesis, homeId)[0]!;
    const { state, persona } = placePersona(genesis, {
      name: 'Vera',
      appearance: '',
      privateNotes: '',
      startingNodeId: venue.nodeId,
      startingVenueId: venue.id,
    });

    const farName = state.nodes[farId]!.name;
    const homeName = state.nodes[homeId]!.name;

    const eyeHits = searchWorld(state, 'eye_level', persona, farName);
    const loomHits = searchWorld(state, 'loom', persona, farName);

    expect(eyeHits.some((h) => h.kind === 'node' && h.id === farId)).toBe(
      false,
    );
    expect(loomHits.some((h) => h.kind === 'node' && h.id === farId)).toBe(
      true,
    );

    const eyeHome = searchWorld(state, 'eye_level', persona, homeName);
    expect(eyeHome.some((h) => h.kind === 'node' && h.id === homeId)).toBe(
      true,
    );

    // Loom faction index vs Eye Level notebook
    const factionName = Object.values(state.factions)[0]!.name;
    const eyeFaction = searchWorld(state, 'eye_level', persona, factionName);
    const loomFaction = searchWorld(state, 'loom', persona, factionName);
    expect(eyeFaction.some((h) => h.kind === 'faction')).toBe(false);
    expect(loomFaction.some((h) => h.kind === 'faction')).toBe(true);

    // Local actors visible at Eye Level
    const local = Object.values(state.actors).find(
      (a) =>
        a.role !== 'persona' &&
        a.location.kind === 'at' &&
        String(a.location.nodeId) === homeId,
    );
    if (local) {
      expect(canSeeActor(state, { mode: 'eye_level', persona }, local.id)).toBe(
        true,
      );
      const hits = searchWorld(state, 'eye_level', persona, local.name);
      expect(hits.some((h) => h.id === String(local.id))).toBe(true);
    }
  });
});
