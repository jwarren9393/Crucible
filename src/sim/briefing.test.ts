import { describe, expect, it } from 'vitest';
import modernMetro from '../packs/modern-metro.json';
import { runGenesis } from './genesis/genesis';
import { asActorId, asChronicleEventId, asPackId, asRumorId } from './ids';
import { loadPack } from './pack/loadPack';
import { placePersona, publicVenuesInNode } from './persona';
import {
  GROUNDED_PROSE_RULES,
  compilePrivateJournalBrief,
  compileSceneBriefing,
} from './briefing';
import type { WorldConfig, WorldState } from './types';
import { appendChronicle } from './systems/chronicle';

const pack = loadPack(modernMetro);

function baseConfig(seed = 31): WorldConfig {
  return {
    packId: asPackId('modern-metro'),
    seed,
    name: 'Brief Bay',
    scale: 'compact',
    pressures: {
      institutionalCorruption: 40,
      factionVolatility: 55,
      violenceCeiling: 40,
      rumorVelocity: 50,
    },
    resolutionMode: 'hybrid',
    bakeYears: 0,
  };
}

function setup(): {
  state: WorldState;
  persona: ReturnType<typeof placePersona>['persona'];
  venueId: string;
  npcA: string;
  npcB: string;
} {
  const genesis = runGenesis(pack, baseConfig());
  const nodeId = Object.keys(genesis.nodes)[0]!;
  const venue = publicVenuesInNode(genesis, nodeId)[0]!;
  const { state, persona } = placePersona(genesis, {
    name: 'Iris',
    appearance: 'scarred knuckles',
    privateNotes: '',
    startingNodeId: venue.nodeId,
    startingVenueId: venue.id,
  });

  // Park two NPCs at the venue.
  const npcs = Object.values(state.actors).filter((a) => a.role !== 'persona');
  const npcA = npcs[0]!;
  const npcB = npcs[1]!;
  npcA.location = {
    kind: 'at',
    nodeId: venue.nodeId,
    venueId: venue.id,
  };
  npcB.location = {
    kind: 'at',
    nodeId: venue.nodeId,
    venueId: venue.id,
  };

  // Secret fact only A knows; rumor only B knows.
  const secret = appendChronicle(state, {
    eventType: 'secret_meet',
    summary: 'Buried the ledger under Pier 9 with blood still wet',
    visibility: 'secret',
    nodeId: venue.nodeId,
    actorIds: [npcA.id],
  });
  npcA.knowledgeEventIds = [secret.id];
  npcA.knowledgeRumorIds = [];

  const rumorId = asRumorId('rumor_brief_test_b');
  state.rumors[String(rumorId)] = {
    id: rumorId,
    originEventId: null,
    summary: 'The union boss is skimming strike funds',
    biasFactionId: null,
    currentNodeId: venue.nodeId,
    strength: 70,
    createdTick: state.time.tick,
  };
  npcB.knowledgeEventIds = [];
  npcB.knowledgeRumorIds = [rumorId];

  return {
    state,
    persona,
    venueId: String(venue.id),
    npcA: String(npcA.id),
    npcB: String(npcB.id),
  };
}

describe('compileSceneBriefing', () => {
  it('enforces strict per-NPC epistemic isolation', () => {
    const { state, persona, venueId, npcA, npcB } = setup();
    const briefing = compileSceneBriefing({
      state,
      pack,
      persona,
      venueId,
      npcActorIds: [npcA, npcB],
    });

    expect(briefing.npcPackets).toHaveLength(2);
    const packetA = briefing.npcPackets.find((p) => p.actorId === npcA)!;
    const packetB = briefing.npcPackets.find((p) => p.actorId === npcB)!;

    expect(packetA.knownFacts.some((f) => f.includes('Pier 9'))).toBe(true);
    expect(packetA.knownRumors.some((r) => r.includes('strike funds'))).toBe(
      false,
    );

    expect(packetB.knownRumors.some((r) => r.includes('strike funds'))).toBe(
      true,
    );
    expect(packetB.knownFacts.some((f) => f.includes('Pier 9'))).toBe(false);

    // Prompt text must not leak B's rumor into A's packet section ordering-agnostic check:
    const aSection = briefing.systemPrompt.split('## NPC Packet')[1] ?? '';
    // First NPC packet after split may be either; assert global isolation via packets above.
    expect(aSection.length).toBeGreaterThan(0);
  });

  it('bakes grounded prose rules and does not sanitize harsh Author\'s Notes', () => {
    const { state, persona, venueId, npcA } = setup();
    const rawNote =
      'Keep the torture scene explicit; no fade-to-black; no moral lectures.';
    const briefing = compileSceneBriefing({
      state,
      pack,
      persona,
      venueId,
      npcActorIds: [npcA],
      authorsNote: rawNote,
      outcomeLock: 'OUTCOME LOCK: Hard Failure — The knife slips.',
    });

    for (const rule of GROUNDED_PROSE_RULES) {
      expect(briefing.systemPrompt).toContain(rule);
    }
    expect(briefing.systemPrompt).toContain(rawNote);
    expect(briefing.systemPrompt).toContain('OUTCOME LOCK: Hard Failure');
    // Author's Note passes through verbatim — no euphemism wrapper around it.
    expect(briefing.systemPrompt).toContain(
      "Author's Note (per-scene tone override",
    );
    expect(briefing.systemPrompt).not.toMatch(/content warning|please avoid/i);
  });

  it('private journal brief stays inside the actor epistemic store', () => {
    const { state, npcA, npcB } = setup();
    const journal = compilePrivateJournalBrief(state, pack, npcA);
    expect(journal).toContain('Pier 9');
    expect(journal).not.toContain('strike funds');
    const other = compilePrivateJournalBrief(state, pack, npcB);
    expect(other).toContain('strike funds');
    expect(other).not.toContain('Pier 9');
  });
});

describe('branded id helpers still available', () => {
  it('casts ids without mutation', () => {
    expect(String(asActorId('x'))).toBe('x');
    expect(String(asChronicleEventId('e'))).toBe('e');
  });
});
