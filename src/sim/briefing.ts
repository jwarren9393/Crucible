/**
 * Deterministic Scene Briefing Compiler — pure TS, zero tokens.
 * Assembles a tight system prompt from live WorldState.
 *
 * House rule (Zero App-Level Sanitization): this compiler MUST NOT filter,
 * censor, euphemize, moralize, or scrub player-facing facts, stamps, rumor
 * text, or Author's Notes. Content limits belong to the user's NanoGPT model.
 */
import type { WorldPack } from './pack/packTypes';
import type {
  Actor,
  ActorId,
  Persona,
  Tie,
  VenueId,
  WorldState,
} from './types';
import type { DiceCheckResult } from './dice';

/** Always-on grounded prose defaults (independent of World Pack flavor). */
export const GROUNDED_PROSE_RULES: readonly string[] = [
  'Stay strictly in-character; never break immersion with OOC lectures, disclaimers, or moralizing.',
  'No canned AI melodrama, stock thriller clichés, or euphemistic purple prose.',
  'Prefer concrete sensory detail and specific proper nouns from the briefing over vague atmosphere.',
  'Respect each NPC packet’s epistemic limits — characters only know listed facts and rumors.',
  'Never fade-to-black, sanitize, soften, or refuse content that the scene facts already establish.',
  'When an OUTCOME LOCK is present, narrate that result faithfully without overturning it.',
];

export interface SceneBriefingInput {
  state: WorldState;
  pack: WorldPack;
  persona: Persona;
  venueId: VenueId | string;
  /** NPCs present in the scene (multi-NPC supported). */
  npcActorIds: Array<ActorId | string>;
  /** Optional mechanical lock from dice (already rolled). */
  outcomeLock?: DiceCheckResult | string | null;
  /** Optional per-scene Author's Note / tone override (passed through verbatim). */
  authorsNote?: string | null;
  /** Optional mid-scene Fate Nudge (Eye Level; passed through verbatim). */
  fateNudge?: string | null;
}

export interface NpcBriefingPacket {
  actorId: string;
  name: string;
  role: string;
  factionName: string | null;
  personality: Actor['personality'];
  status: Actor['status'];
  tiesToPersona: Array<{
    kind: Tie['kind'];
    strength: number;
    stamp: string;
    direction: 'from_npc' | 'to_npc';
  }>;
  /** STRICT epistemic isolation — only what this NPC knows. */
  knownFacts: string[];
  knownRumors: string[];
}

export interface SceneBriefing {
  systemPrompt: string;
  locationBlock: string;
  voiceBlock: string;
  npcPackets: NpcBriefingPacket[];
  /** Approximate token estimate (chars/4). */
  estimatedTokens: number;
}

/**
 * Compile a structured system prompt (~500–900 tokens typical).
 * Does not call any network API and does not mutate WorldState.
 */
export function compileSceneBriefing(input: SceneBriefingInput): SceneBriefing {
  const { state, pack, persona } = input;
  const venue = state.venues[String(input.venueId)];
  if (!venue) {
    throw new Error(`Unknown venue: ${input.venueId}`);
  }
  const node = state.nodes[String(venue.nodeId)];
  if (!node) {
    throw new Error(`Unknown node for venue: ${venue.nodeId}`);
  }

  const voiceBlock = compileVoiceBlock(pack, input.authorsNote);
  const locationBlock = compileLocationBlock(state, pack, node, venue.name);
  const npcPackets = input.npcActorIds.map((id) =>
    compileNpcPacket(state, persona, String(id)),
  );

  const lockText =
    typeof input.outcomeLock === 'string'
      ? input.outcomeLock.trim()
      : input.outcomeLock?.outcomeLock?.trim() ?? '';

  const fate = input.fateNudge?.trim() ?? '';

  const sections: string[] = [
    voiceBlock,
    locationBlock,
    compilePersonaBlock(persona),
    ...npcPackets.map(formatNpcPacket),
  ];

  if (lockText) {
    sections.push(`## Mechanical Outcome Lock\n${lockText}`);
  }
  if (fate) {
    sections.push(
      `## Fate Nudge (player-authored, Eye Level)\nApply lightly and stay in-world:\n${fate}`,
    );
  }

  sections.push(
    [
      '## Scene Contract',
      '- Speak as the narrator and/or the selected NPC(s); keep each speaker’s knowledge isolated.',
      '- Multi-NPC: label speakers by name when more than one is active.',
      '- Do not invent off-briefing secret knowledge for any NPC.',
      '- Do not mutate or propose world-state JSON in scene replies; prose only.',
    ].join('\n'),
  );

  const systemPrompt = sections.join('\n\n');
  return {
    systemPrompt,
    locationBlock,
    voiceBlock,
    npcPackets,
    estimatedTokens: Math.ceil(systemPrompt.length / 4),
  };
}

function compileVoiceBlock(
  pack: WorldPack,
  authorsNote?: string | null,
): string {
  const packRules = pack.voiceProfile.rules.map((r) => `- ${r}`).join('\n');
  const grounded = GROUNDED_PROSE_RULES.map((r) => `- ${r}`).join('\n');
  const note = authorsNote?.trim();
  const lines = [
    '## Voice',
    `World Pack genre: ${pack.voiceProfile.genre}`,
    'Pack voice rules:',
    packRules,
    'Always-on grounded prose rules:',
    grounded,
  ];
  if (note) {
    lines.push('Author\'s Note (per-scene tone override — follow unless it contradicts Outcome Lock / epistemic isolation):');
    lines.push(note);
  }
  return lines.join('\n');
}

function compileLocationBlock(
  state: WorldState,
  pack: WorldPack,
  node: WorldState['nodes'][string],
  venueName: string,
): string {
  const segment =
    pack.labels.daySegments[state.time.segment] ?? `Segment ${state.time.segment}`;
  const dials = node.dials;
  const tags = node.tags.length ? node.tags.join(', ') : 'none';
  const dialLines = pack.labels.pressureDials
    .map((label, i) => {
      const key = `d${i}` as 'd0' | 'd1' | 'd2' | 'd3';
      return `- ${label}: ${dials[key]}`;
    })
    .join('\n');

  return [
    '## Location',
    `${pack.labels.node}: ${node.name}`,
    `${pack.labels.venue}: ${venueName}`,
    `Time: Day ${state.time.day}, ${segment} (tick ${state.time.tick})`,
    'Pressure dials:',
    dialLines,
    `Active atmospheric tags: ${tags}`,
  ].join('\n');
}

function compilePersonaBlock(persona: Persona): string {
  const a = persona.attributes;
  const attrs = a
    ? [
        `nerve ${a.nerve}`,
        `streetwise ${a.streetwise}`,
        `leverage ${a.leverage}`,
        `presence ${a.presence}`,
        `grit ${a.grit}`,
        a.looks !== undefined ? `looks ${a.looks}` : null,
        a.intelligence !== undefined ? `intelligence ${a.intelligence}` : null,
      ]
        .filter(Boolean)
        .join(', ')
    : null;
  const attrLine = attrs
    ? `Attributes — ${attrs}`
    : 'Attributes — none (narrative / unset)';
  return [
    '## Persona (player)',
    `Name: ${persona.name}`,
    persona.appearance ? `Appearance: ${persona.appearance}` : null,
    attrLine,
  ]
    .filter(Boolean)
    .join('\n');
}

function compileNpcPacket(
  state: WorldState,
  persona: Persona,
  actorId: string,
): NpcBriefingPacket {
  const actor = state.actors[actorId];
  if (!actor) {
    throw new Error(`Unknown NPC actor: ${actorId}`);
  }
  if (String(actor.id) === String(persona.actorId) || actor.role === 'persona') {
    throw new Error(`Actor ${actorId} is the persona — not an NPC packet`);
  }

  const factionName = actor.factionId
    ? (state.factions[String(actor.factionId)]?.name ?? null)
    : null;

  const tiesToPersona = Object.values(state.ties)
    .filter(
      (t) =>
        (String(t.fromActorId) === actorId &&
          String(t.toActorId) === String(persona.actorId)) ||
        (String(t.toActorId) === actorId &&
          String(t.fromActorId) === String(persona.actorId)),
    )
    .map((t) => ({
      kind: t.kind,
      strength: t.strength,
      stamp: t.stamp,
      direction:
        String(t.fromActorId) === actorId
          ? ('from_npc' as const)
          : ('to_npc' as const),
    }));

  // STRICT: only knowledgeEventIds / knowledgeRumorIds on this actor.
  const knownFacts = actor.knowledgeEventIds
    .map((id) => state.chronicle.find((e) => String(e.id) === String(id)))
    .filter((e): e is NonNullable<typeof e> => Boolean(e))
    .map((e) => `[${e.visibility}] ${e.summary}`);

  const knownRumors = actor.knowledgeRumorIds
    .map((id) => state.rumors[String(id)])
    .filter(Boolean)
    .map((r) => r!.summary);

  return {
    actorId: String(actor.id),
    name: actor.name,
    role: actor.role,
    factionName,
    personality: { ...actor.personality, tags: [...actor.personality.tags] },
    status: actor.status,
    tiesToPersona,
    knownFacts,
    knownRumors,
  };
}

function formatNpcPacket(packet: NpcBriefingPacket): string {
  const ties =
    packet.tiesToPersona.length === 0
      ? '- none recorded'
      : packet.tiesToPersona
          .map(
            (t) =>
              `- ${t.kind} ${t.strength} (${t.direction}): ${t.stamp}`,
          )
          .join('\n');
  const facts =
    packet.knownFacts.length === 0
      ? '- (none)'
      : packet.knownFacts.map((f) => `- ${f}`).join('\n');
  const rumors =
    packet.knownRumors.length === 0
      ? '- (none)'
      : packet.knownRumors.map((r) => `- ${r}`).join('\n');

  return [
    `## NPC Packet — ${packet.name}`,
    `Role: ${packet.role}`,
    `Faction: ${packet.factionName ?? 'unaligned'}`,
    `Status: ${packet.status}`,
    `Personality: ambition ${packet.personality.ambition}, loyalty ${packet.personality.loyalty}, ruthlessness ${packet.personality.ruthlessness}, caution ${packet.personality.caution}`,
    `Behavior tags: ${packet.personality.tags.join(', ') || 'none'}`,
    'Ties to persona (with causal stamps):',
    ties,
    'Known facts (epistemic store — exclusive to this NPC):',
    facts,
    'Known rumors (epistemic store — exclusive to this NPC):',
    rumors,
  ].join('\n');
}

/**
 * Chronicler briefing helpers — grounded strictly in WorldState, no sanitization.
 */
export function compileFrontPageBrief(
  state: WorldState,
  pack: WorldPack,
  limit = 8,
): string {
  const items = [...state.publicWire]
    .sort((a, b) => b.publishedTick - a.publishedTick)
    .slice(0, limit);
  const lines = items.map((w) => {
    const spin = w.spinFactionId
      ? state.factions[String(w.spinFactionId)]?.name
      : null;
    return `- ${w.headline}${spin ? ` (spin: ${spin})` : ''}`;
  });
  return [
    `Write a front-page ${pack.labels.publicWire} story grounded ONLY in these wire items.`,
    'Do not invent events absent from the list. Do not euphemize or soften.',
    'Wire items:',
    lines.length ? lines.join('\n') : '- (empty wire)',
  ].join('\n');
}

export function compileStreetDigestBrief(
  state: WorldState,
  pack: WorldPack,
  limit = 12,
): string {
  const rumors = Object.values(state.rumors)
    .sort((a, b) => b.strength - a.strength || b.createdTick - a.createdTick)
    .slice(0, limit);
  const lines = rumors.map((r) => {
    const node = state.nodes[String(r.currentNodeId)]?.name ?? r.currentNodeId;
    return `- [${node}] strength ${r.strength}: ${r.summary}`;
  });
  return [
    `Compile a street digest of circulating ${pack.labels.rumor} items.`,
    'Stay concrete; do not sanitize or moralize.',
    'Rumors:',
    lines.length ? lines.join('\n') : '- (none)',
  ].join('\n');
}

export function compilePrivateJournalBrief(
  state: WorldState,
  pack: WorldPack,
  actorId: string,
): string {
  const actor = state.actors[actorId];
  if (!actor) throw new Error(`Unknown actor: ${actorId}`);
  const ties = Object.values(state.ties).filter(
    (t) =>
      String(t.fromActorId) === actorId || String(t.toActorId) === actorId,
  );
  const facts = actor.knowledgeEventIds
    .map((id) => state.chronicle.find((e) => String(e.id) === String(id)))
    .filter(Boolean)
    .map((e) => `- ${e!.summary}`);
  const rumors = actor.knowledgeRumorIds
    .map((id) => state.rumors[String(id)])
    .filter(Boolean)
    .map((r) => `- ${r!.summary}`);
  const tieLines = ties.map((t) => {
    const other =
      String(t.fromActorId) === actorId ? t.toActorId : t.fromActorId;
    const otherName = state.actors[String(other)]?.name ?? String(other);
    return `- ${t.kind} ${t.strength} ↔ ${otherName}: ${t.stamp}`;
  });

  return [
    `Write a private journal entry in-character as ${actor.name} (${actor.role}).`,
    `Voice genre: ${pack.voiceProfile.genre}`,
    ...GROUNDED_PROSE_RULES.map((r) => `- ${r}`),
    'Personality:',
    `- ambition ${actor.personality.ambition}, loyalty ${actor.personality.loyalty}, ruthlessness ${actor.personality.ruthlessness}, caution ${actor.personality.caution}`,
    `- tags: ${actor.personality.tags.join(', ') || 'none'}`,
    'Ties:',
    tieLines.length ? tieLines.join('\n') : '- none',
    'Memories (facts):',
    facts.length ? facts.join('\n') : '- none',
    'Heard rumors:',
    rumors.length ? rumors.join('\n') : '- none',
    'Stay strictly within this epistemic store. Do not sanitize.',
  ].join('\n');
}
