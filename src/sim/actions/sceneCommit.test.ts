import { describe, expect, it } from 'vitest';
import modernMetro from '../../packs/modern-metro.json';
import { runGenesis } from '../genesis/genesis';
import { hashWorldState } from '../hashState';
import { asPackId } from '../ids';
import { loadPack } from '../pack/loadPack';
import { placePersona, publicVenuesInNode } from '../persona';
import type { WorldConfig, WorldState } from '../types';
import { applySceneCommit } from './sceneCommit';

const pack = loadPack(modernMetro);

function baseConfig(seed = 44): WorldConfig {
  return {
    packId: asPackId('modern-metro'),
    seed,
    name: 'Commit Bay',
    scale: 'compact',
    pressures: {
      institutionalCorruption: 50,
      factionVolatility: 60,
      violenceCeiling: 50,
      rumorVelocity: 55,
    },
    resolutionMode: 'dice',
    bakeYears: 0,
  };
}

function withPersona(state: WorldState) {
  const nodeId = Object.keys(state.nodes)[0]!;
  const venue = publicVenuesInNode(state, nodeId)[0]!;
  return placePersona(state, {
    name: 'Rook',
    appearance: '',
    privateNotes: '',
    startingNodeId: venue.nodeId,
    startingVenueId: venue.id,
  });
}

describe('applySceneCommit', () => {
  it('applies approved deltas atomically and appends a chronicle entry', () => {
    const genesis = runGenesis(pack, baseConfig());
    const { state, persona } = withPersona(genesis);
    const npc = Object.values(state.actors).find((a) => a.role !== 'persona')!;
    const nodeId = Object.keys(state.nodes)[0]!;
    const beforeHeat = state.nodes[nodeId]!.dials.d0;
    const beforeHash = hashWorldState(state);

    const result = applySceneCommit(state, {
      venueId: String(persona.startingVenueId),
      defaultChronicleSummary: 'Rook leaned on the informant until blood hit the floor.',
      deltas: [
        {
          id: 'd1',
          kind: 'tie',
          summary: 'Fear spike',
          accepted: true,
          fromActorId: String(npc.id),
          toActorId: String(persona.actorId),
          tieKind: 'fear',
          strength: 70,
          stamp: 'Threatened with a broken bottle',
        },
        {
          id: 'd2',
          kind: 'pressure',
          summary: 'Heat up',
          accepted: true,
          nodeId,
          dialDelta: { d0: 8 },
        },
        {
          id: 'd3',
          kind: 'rumor',
          summary: 'Leak',
          accepted: false,
          rumorSummary: 'Should not apply',
          nodeId,
          learnerActorIds: [String(persona.actorId)],
        },
      ],
    });

    expect(result.appliedDeltaIds).toEqual(['d1', 'd2']);
    expect(result.eventId).toBeTruthy();
    expect(state.nodes[nodeId]!.dials.d0).toBe(beforeHeat + 8);
    const fear = Object.values(state.ties).find(
      (t) =>
        String(t.fromActorId) === String(npc.id) &&
        String(t.toActorId) === String(persona.actorId) &&
        t.kind === 'fear',
    );
    expect(fear?.stamp).toContain('broken bottle');
    expect(
      state.chronicle.some((e) =>
        e.summary.includes('blood hit the floor'),
      ),
    ).toBe(true);
    // Rejected rumor must not appear.
    expect(
      Object.values(state.rumors).some((r) => r.summary === 'Should not apply'),
    ).toBe(false);
    expect(hashWorldState(state)).not.toBe(beforeHash);
  });
});
