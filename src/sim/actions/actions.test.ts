import { describe, expect, it } from 'vitest';
import modernMetro from '../../packs/modern-metro.json';
import { runGenesis } from '../genesis/genesis';
import { asPackId } from '../ids';
import { loadPack } from '../pack/loadPack';
import { placePersona, publicVenuesInNode } from '../persona';
import type { WorldConfig, WorldState } from '../types';
import { dropCatalyst, plantWhisper } from './interventions';
import { fastForward } from './fastForward';
import { passTime } from './passTime';
import { outboundRoutes, travelAlongRoute } from './travel';

const pack = loadPack(modernMetro);

function baseConfig(seed = 11): WorldConfig {
  return {
    packId: asPackId('modern-metro'),
    seed,
    name: 'Action Bay',
    scale: 'compact',
    pressures: {
      institutionalCorruption: 45,
      factionVolatility: 80,
      violenceCeiling: 55,
      rumorVelocity: 60,
    },
    resolutionMode: 'dice',
    bakeYears: 0,
  };
}

function withPersona(state: WorldState) {
  const nodeId = Object.keys(state.nodes)[0]!;
  const venues = publicVenuesInNode(state, nodeId);
  const venue = venues[0]!;
  return placePersona(state, {
    name: 'Rook',
    appearance: 'weathered coat',
    privateNotes: '',
    startingNodeId: venue.nodeId,
    startingVenueId: venue.id,
  });
}

describe('travelAlongRoute', () => {
  it('advances time by route cost and moves persona while NPCs also move', () => {
    const genesis = runGenesis(pack, baseConfig(21));
    const { state, persona } = withPersona(genesis);
    const actor = state.actors[String(persona.actorId)]!;
    expect(actor.location.kind).toBe('at');
    if (actor.location.kind !== 'at') return;

    const routes = outboundRoutes(state, actor.location.nodeId);
    expect(routes.length).toBeGreaterThan(0);
    const route = routes[0]!;

    const startTick = state.time.tick;

    // Plant an NPC already in transit so arrival resolves during the travel ticks.
    const courier = Object.values(state.actors).find(
      (a) => a.role !== 'persona' && a.status === 'active',
    );
    expect(courier).toBeTruthy();
    if (!courier) return;
    const courierDest = route.toNodeId;
    courier.location = {
      kind: 'transit',
      routeId: route.id,
      fromNodeId: route.fromNodeId,
      toNodeId: courierDest,
      arriveTick: startTick + 1,
    };

    const result = travelAlongRoute(
      state,
      pack,
      persona.actorId,
      route.id,
    );

    expect(result.segmentsAdvanced).toBeGreaterThanOrEqual(1);
    expect(state.time.tick).toBe(startTick + result.segmentsAdvanced);
    expect(String(result.toNodeId)).toBe(String(route.toNodeId));

    const moved = state.actors[String(persona.actorId)]!;
    expect(moved.location.kind).toBe('at');
    if (moved.location.kind === 'at') {
      expect(String(moved.location.nodeId)).toBe(String(route.toNodeId));
    }

    // Concurrent city tick: courier arrival resolved while persona traveled.
    const courierAfter = state.actors[String(courier.id)]!;
    expect(courierAfter.location.kind).toBe('at');
    if (courierAfter.location.kind === 'at') {
      expect(String(courierAfter.location.nodeId)).toBe(String(courierDest));
    }

    expect(
      state.chronicle.some((e) => e.eventType === 'persona_travel'),
    ).toBe(true);
  });

  it('rejects blockaded routes', () => {
    const genesis = runGenesis(pack, baseConfig(5));
    const { state, persona } = withPersona(genesis);
    const actor = state.actors[String(persona.actorId)]!;
    if (actor.location.kind !== 'at') return;
    const routes = outboundRoutes(state, actor.location.nodeId);
    const route = routes[0]!;
    route.status = 'blockaded';

    expect(() =>
      travelAlongRoute(state, pack, persona.actorId, route.id),
    ).toThrow(/blockaded/i);
  });
});

describe('passTime', () => {
  it('rest until morning advances to segment 0', () => {
    const state = runGenesis(pack, baseConfig(8));
    // Move off morning first
    passTime(state, pack, { kind: 'segments', segments: 2 });
    expect(state.time.segment).toBe(2);

    passTime(state, pack, {
      kind: 'rest_until_morning',
      actorName: 'Rook',
    });
    expect(state.time.segment).toBe(0);
  });
});

describe('loom interventions', () => {
  it('plantWhisper injects a rumor into the district', () => {
    const state = runGenesis(pack, baseConfig(9));
    const nodeId = Object.keys(state.nodes)[0]!;
    const before = Object.keys(state.rumors).length;

    const result = plantWhisper(state, pack, {
      kind: 'rumor',
      summary: 'The docks are selling forged manifests',
      nodeId,
    });

    expect(result.rumorId).toBeTruthy();
    expect(Object.keys(state.rumors).length).toBeGreaterThan(before);
    expect(
      state.chronicle.some((e) => e.eventType === 'loom_whisper'),
    ).toBe(true);
  });

  it('dropCatalyst shocks pressure and publishes wire', () => {
    const state = runGenesis(pack, baseConfig(10));
    const nodeId = Object.keys(state.nodes)[0]!;
    const beforeHeat = state.nodes[nodeId]!.dials.d0;
    const wireBefore = state.publicWire.length;

    dropCatalyst(state, pack, {
      kind: 'raid',
      summary: 'Task force sweeps the waterfront',
      nodeId,
    });

    expect(state.nodes[nodeId]!.dials.d0).toBeGreaterThan(beforeHeat);
    expect(state.publicWire.length).toBeGreaterThan(wireBefore);
    expect(
      state.chronicle.some((e) => e.eventType === 'catalyst_raid'),
    ).toBe(true);
  });

  it('fastForward auto-pauses on heat threshold after a catalyst', () => {
    const state = runGenesis(pack, baseConfig(12));
    const nodeId = Object.keys(state.nodes)[0]!;

    // Spike heat high enough that watch should fire immediately or soon
    dropCatalyst(state, pack, {
      kind: 'raid',
      summary: 'Citywide crackdown',
      nodeId,
      pressureDelta: { d0: 90 },
    });

    const result = fastForward(state, pack, {
      maxSegments: 20,
      watch: {
        triggers: ['heat_threshold'],
        heatThreshold: 80,
      },
    });

    expect(result.paused).toBe(true);
    expect(result.pauseHit?.kind).toBe('heat_threshold');
    expect(result.segmentsAdvanced).toBeGreaterThanOrEqual(1);
    expect(result.segmentsAdvanced).toBeLessThanOrEqual(20);
  });

  it('fastForward without watch runs the full window', () => {
    const state = runGenesis(pack, baseConfig(13));
    const start = state.time.tick;
    const result = fastForward(state, pack, { maxSegments: 5 });
    expect(result.paused).toBe(false);
    expect(result.segmentsAdvanced).toBe(5);
    expect(state.time.tick).toBe(start + 5);
  });
});
