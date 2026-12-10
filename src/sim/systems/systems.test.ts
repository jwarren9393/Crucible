import { describe, expect, it } from 'vitest';
import modernMetro from '../../packs/modern-metro.json';
import { createRng } from '../rng';
import { asPackId } from '../ids';
import { runGenesis } from '../genesis/genesis';
import { loadPack } from '../pack/loadPack';
import { bakeHistory } from '../bake';
import { tickSegments } from '../tick';
import type { Actor, WorldConfig } from '../types';
import { spawnRumorFromEvent } from './rumors';
import { appendChronicle } from './chronicle';

const pack = loadPack(modernMetro);

function volatileConfig(seed: number): WorldConfig {
  return {
    packId: asPackId('modern-metro'),
    seed,
    name: 'Clash City',
    scale: 'compact',
    pressures: {
      institutionalCorruption: 60,
      factionVolatility: 95,
      violenceCeiling: 80,
      rumorVelocity: 90,
    },
    resolutionMode: 'dice',
    bakeYears: 1,
  };
}

describe('systems', () => {
  it('moves actors into transit and changes locations over time', () => {
    const state = runGenesis(pack, volatileConfig(7));
    const before = new Map(
      Object.values(state.actors).map((a) => [
        a.id,
        JSON.stringify(a.location),
      ]),
    );

    tickSegments(state, pack, 32);

    const changed = (Object.values(state.actors) as Actor[]).filter(
      (a) => before.get(a.id) !== JSON.stringify(a.location),
    );
    expect(changed.length).toBeGreaterThan(0);

    // Routine NPC movement must not flood the Chronicle with actor_transit spam.
    const transitSpam = state.chronicle.filter(
      (e) => e.eventType === 'actor_transit',
    );
    expect(transitSpam).toHaveLength(0);
  });

  it('keeps factions cycling fresh agendas across multi-year bakes without stalling after Day 40', () => {
    const state = runGenesis(pack, volatileConfig(33));
    bakeHistory(state, pack, { years: 1 });

    // Every faction should still have active agendas at the end of a full-year bake.
    for (const faction of Object.values(state.factions)) {
      const active = faction.agendaIds
        .map((id) => state.agendas[id])
        .filter((a) => a && a.status === 'active');
      expect(active.length).toBeGreaterThanOrEqual(1);
    }

    // Agenda completions should continue well past Day 40.
    const lateCompletions = state.chronicle.filter(
      (e) => e.eventType === 'agenda_completed' && e.timestamp.day > 40,
    );
    expect(lateCompletions.length).toBeGreaterThan(0);
  });

  it('propagates rumors across nodes with epistemic isolation', () => {
    const state = runGenesis(pack, volatileConfig(11));
    const origin = Object.keys(state.nodes)[0]!;
    const event = appendChronicle(state, {
      eventType: 'test_leak',
      summary: 'Warehouse blaze was no accident',
      visibility: 'street',
      nodeId: state.nodes[origin]!.id,
      factionIds: [],
    });

    const rumor = spawnRumorFromEvent(state, event, createRng(11).fork('rumorSeed'));
    expect(rumor).not.toBeNull();

    const startNode = rumor!.currentNodeId;
    tickSegments(state, pack, 100);

    const live = state.rumors[rumor!.id];
    if (live) {
      // High velocity should usually hop; if pruned, knowledge still proves travel/grant
      expect(
        live.currentNodeId !== startNode ||
          Object.values(state.actors).some((a) =>
            a.knowledgeRumorIds.includes(rumor!.id),
          ),
      ).toBe(true);
    }

    const knowers = Object.values(state.actors).filter((a) =>
      a.knowledgeRumorIds.includes(rumor!.id),
    );
    const ignorant = Object.values(state.actors).filter(
      (a) => !a.knowledgeRumorIds.includes(rumor!.id),
    );
    expect(knowers.length).toBeGreaterThan(0);
    expect(ignorant.length).toBeGreaterThan(0);
  });

  it('produces faction_clash events when agendas collide', () => {
    const state = runGenesis(pack, volatileConfig(21));
    const agendas = Object.values(state.agendas);
    const nodeId = state.nodes[Object.keys(state.nodes)[0]!]!.id;
    const a = agendas[0]!;
    const b = agendas.find((x) => x.factionId !== a.factionId)!;
    a.targetNodeId = nodeId;
    b.targetNodeId = nodeId;
    a.templateId = 'capture_logistics';
    b.templateId = 'crack_down_distribution';
    a.status = 'active';
    b.status = 'active';

    tickSegments(state, pack, 120);

    const clashes = state.chronicle.filter((e) => e.eventType === 'faction_clash');
    expect(clashes.length).toBeGreaterThan(0);
  });
});
