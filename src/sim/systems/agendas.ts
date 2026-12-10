import { asAgendaId, asFactionId, asNodeId, asTieId, stableId } from '../ids';
import type { Rng } from '../rng';
import type { WorldPack } from '../pack/packTypes';
import type { Agenda, Faction, TieKind, WorldState } from '../types';
import { appendChronicle } from './chronicle';
import { adjustPressure } from './pressure';
import { publishWireFromEvent } from './publicWire';
import { spawnRumorFromEvent } from './rumors';

function agendaTemplateMap(pack: WorldPack) {
  return new Map(pack.agendaTemplates.map((t) => [t.id, t]));
}

function incompatible(pack: WorldPack, a: Agenda, b: Agenda): boolean {
  const map = agendaTemplateMap(pack);
  const ta = map.get(a.templateId);
  const tb = map.get(b.templateId);
  if (!ta || !tb) return a.templateId !== b.templateId;
  return (
    ta.incompatibleWith.includes(b.templateId) ||
    tb.incompatibleWith.includes(a.templateId) ||
    a.templateId === b.templateId
  );
}

/**
 * Advance agendas; detect colliding agendas on the same node and resolve conflicts.
 */
export function stepAgendas(
  state: WorldState,
  pack: WorldPack,
  rng: Rng,
): void {
  const volatility = state.config.pressures.factionVolatility / 100;
  const violence = state.config.pressures.violenceCeiling / 100;
  const templates = agendaTemplateMap(pack);

  const active = (Object.values(state.agendas) as Agenda[]).filter(
    (a) => a.status === 'active',
  );

  for (const agenda of active) {
    const faction = state.factions[agenda.factionId];
    if (!faction) continue;
    const template = templates.get(agenda.templateId);
    const maxSteps = template?.steps ?? 3;
    const drive =
      (faction.resources.influence +
        faction.resources.muscle +
        faction.resources.capital) /
      300;
    if (rng.next() < 0.08 * volatility * (0.5 + drive)) {
      agenda.step += 1;
      if (agenda.step >= maxSteps) {
        agenda.status = 'completed';
        const nodeName = agenda.targetNodeId
          ? state.nodes[agenda.targetNodeId]?.name
          : 'the city';
        const event = appendChronicle(state, {
          eventType: 'agenda_completed',
          summary: `${faction.name} completes "${agenda.title}" affecting ${nodeName}.`,
          visibility: 'public',
          nodeId: agenda.targetNodeId,
          factionIds: [faction.id],
        });
        publishWireFromEvent(state, event, pack);
        if (agenda.targetNodeId) {
          adjustPressure(state, agenda.targetNodeId, {
            d3: 8,
            d1: 4,
            d2: -3,
          });
          if (!faction.controlledNodeIds.includes(agenda.targetNodeId)) {
            faction.controlledNodeIds.push(agenda.targetNodeId);
          }
        }
        spawnReplacementAgenda(state, pack, rng, faction, agenda);
      }
    }
  }

  const byNode = new Map<string, Agenda[]>();
  for (const agenda of Object.values(state.agendas) as Agenda[]) {
    if (agenda.status !== 'active' || !agenda.targetNodeId) continue;
    const list = byNode.get(agenda.targetNodeId) ?? [];
    list.push(agenda);
    byNode.set(agenda.targetNodeId, list);
  }

  for (const [nodeId, list] of byNode) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i]!;
        const b = list[j]!;
        if (a.factionId === b.factionId) continue;
        if (!incompatible(pack, a, b)) continue;
        // Fire when roll is below threshold (volatility scales frequency).
        if (rng.next() >= 0.2 * Math.max(0.35, volatility)) continue;
        resolveConflict(state, pack, rng, a, b, nodeId, violence);
      }
    }
  }
}

function resolveConflict(
  state: WorldState,
  pack: WorldPack,
  rng: Rng,
  a: Agenda,
  b: Agenda,
  nodeId: string,
  violence: number,
): void {
  const fa = state.factions[a.factionId];
  const fb = state.factions[b.factionId];
  if (!fa || !fb) return;

  const powerA = fa.resources.muscle * 0.6 + fa.resources.influence * 0.4;
  const powerB = fb.resources.muscle * 0.6 + fb.resources.influence * 0.4;
  const winner = powerA + rng.int(0, 25) >= powerB + rng.int(0, 25) ? fa : fb;
  const loser = winner === fa ? fb : fa;
  const winAgenda = winner === fa ? a : b;
  const loseAgenda = winner === fa ? b : a;

  winner.resources.muscle = Math.min(100, winner.resources.muscle + 3);
  winner.resources.influence = Math.min(100, winner.resources.influence + 2);
  winner.resources.capital = Math.min(100, winner.resources.capital + 2);
  loser.resources.muscle = Math.max(0, loser.resources.muscle - 5);
  loser.resources.influence = Math.max(0, loser.resources.influence - 4);
  loser.resources.capital = Math.max(0, loser.resources.capital - 3);
  loseAgenda.step = Math.max(0, loseAgenda.step - 1);

  if (
    rng.next() < 0.25 &&
    !winner.controlledNodeIds.includes(asNodeId(nodeId)) &&
    loser.controlledNodeIds.includes(asNodeId(nodeId))
  ) {
    loser.controlledNodeIds = loser.controlledNodeIds.filter(
      (id) => String(id) !== nodeId,
    );
    winner.controlledNodeIds.push(asNodeId(nodeId));
  }

  const harsh = rng.next() < violence * 0.5;
  const visibility = harsh ? 'street' : 'public';
  const nodeName = state.nodes[nodeId]?.name ?? nodeId;
  const summary = harsh
    ? `${winner.name} hits ${loser.name} over "${winAgenda.title}" in ${nodeName}; blood on the ledger.`
    : `${winner.name} outmaneuvers ${loser.name} in ${nodeName} — agendas clash ("${winAgenda.title}" vs "${loseAgenda.title}").`;

  const event = appendChronicle(state, {
    eventType: 'faction_clash',
    summary,
    visibility,
    nodeId: asNodeId(nodeId),
    factionIds: [winner.id, loser.id],
  });

  adjustPressure(state, nodeId, {
    d0: harsh ? 10 : 5,
    d2: harsh ? 14 : 8,
    d3: -6,
    d1: harsh ? -5 : -2,
  });

  if (visibility === 'public') {
    publishWireFromEvent(state, event, pack);
  } else {
    spawnRumorFromEvent(state, event, rng);
  }

  maybeBetrayal(state, rng, loser, winner);

  // Rotate stalled agendas so subsequent years surface new rivalries and districts.
  if (loseAgenda.step === 0 && rng.next() < 0.45) {
    loseAgenda.status = 'abandoned';
    spawnReplacementAgenda(state, pack, rng, loser, loseAgenda);
  }
}

function spawnReplacementAgenda(
  state: WorldState,
  pack: WorldPack,
  rng: Rng,
  faction: Faction,
  previous: Agenda,
): void {
  const factionTpl = pack.factionTemplates.find(
    (t) => t.id === faction.templateId,
  );
  const candidateIds =
    factionTpl?.agendaTemplateIds.filter((id) => id !== previous.templateId) ??
    [];
  const poolIds =
    candidateIds.length > 0
      ? candidateIds
      : pack.agendaTemplates.map((t) => t.id);
  const nextTplId = rng.pick(poolIds);
  const tpl = pack.agendaTemplates.find((t) => t.id === nextTplId);
  if (!tpl) return;

  const allNodeIds = Object.keys(state.nodes);
  const otherNodes = allNodeIds.filter(
    (nid) => nid !== String(previous.targetNodeId),
  );
  const targetNode =
    otherNodes.length > 0 ? rng.pick(otherNodes) : rng.pick(allNodeIds);

  const rivals = Object.keys(state.factions).filter(
    (fid) => fid !== String(faction.id),
  );
  const targetFaction =
    rivals.length > 0 && rng.next() < 0.65 ? rng.pick(rivals) : null;

  const id = asAgendaId(
    stableId('agenda', `${faction.id}_${state.time.tick}_${tpl.id}`),
  );
  if (state.agendas[id]) return;

  state.agendas[id] = {
    id,
    factionId: faction.id,
    templateId: tpl.id,
    title: tpl.title,
    targetNodeId: targetNode ? asNodeId(targetNode) : null,
    targetFactionId: targetFaction ? asFactionId(targetFaction) : null,
    step: 0,
    status: 'active',
  };
  faction.agendaIds.push(id);
}

function maybeBetrayal(
  state: WorldState,
  rng: Rng,
  loser: Faction,
  winner: Faction,
): void {
  const candidates = Object.values(state.actors).filter(
    (a) =>
      a.factionId === loser.id &&
      a.status === 'active' &&
      a.personality.loyalty < 40 &&
      a.personality.ambition > 55,
  );
  if (candidates.length === 0 || rng.next() > 0.15) return;

  const traitor = rng.pick(candidates);
  const rival = Object.values(state.actors).find(
    (a) => a.factionId === loser.id && a.id !== traitor.id,
  );
  traitor.factionId = asFactionId(winner.id);

  if (rival) {
    const tid = stableId('tie', `betrayal_${traitor.id}_${rival.id}`);
    state.ties[tid] = {
      id: asTieId(tid),
      fromActorId: rival.id,
      toActorId: traitor.id,
      kind: 'grudge' as TieKind,
      strength: rng.int(60, 95),
      stamp: `Defected from ${loser.name} during the clash`,
    };
  }

  const secret = appendChronicle(state, {
    eventType: 'betrayal',
    summary: `${traitor.name} defects from ${loser.name} to ${winner.name}.`,
    visibility: 'secret',
    actorIds: [traitor.id],
    factionIds: [loser.id, winner.id],
  });
  spawnRumorFromEvent(state, secret, rng);
}
