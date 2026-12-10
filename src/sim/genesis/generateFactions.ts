import {
  asAgendaId,
  asFactionId,
  asNodeId,
  makeAgendaId,
  makeFactionId,
} from '../ids';
import type { Rng } from '../rng';
import type { Agenda, Faction } from '../types';
import type { WorldPack } from '../pack/packTypes';

export interface FactionResult {
  factions: Record<string, Faction>;
  agendas: Record<string, Agenda>;
  factionIds: string[];
}

export function generateFactions(
  pack: WorldPack,
  nodeIds: string[],
  rng: Rng,
): FactionResult {
  const factions: Record<string, Faction> = {};
  const agendas: Record<string, Agenda> = {};
  const factionIds: string[] = [];
  const agendaById = new Map(pack.agendaTemplates.map((t) => [t.id, t]));

  const shuffledNodes = rng.shuffle(nodeIds);
  let nodeCursor = 0;
  /** Contested zones many agendas will aim at — fuels clashes. */
  const contested = shuffledNodes.slice(0, Math.min(3, shuffledNodes.length));

  pack.factionTemplates.forEach((template, index) => {
    const id = makeFactionId(template.id);
    factionIds.push(id);

    const share = Math.max(
      1,
      Math.floor(nodeIds.length / pack.factionTemplates.length),
    );
    const controlled: string[] = [];
    for (let n = 0; n < share && nodeCursor < shuffledNodes.length; n += 1) {
      controlled.push(shuffledNodes[nodeCursor]!);
      nodeCursor += 1;
    }
    // Remainder nodes go to earlier factions in a second pass
    if (index === pack.factionTemplates.length - 1) {
      while (nodeCursor < shuffledNodes.length) {
        controlled.push(shuffledNodes[nodeCursor]!);
        nodeCursor += 1;
      }
    }

    const agendaIds: string[] = [];
    const templateAgendaIds = rng.shuffle(template.agendaTemplateIds).slice(0, 2);
    for (const agendaTemplateId of templateAgendaIds) {
      const agendaTemplate = agendaById.get(agendaTemplateId);
      if (!agendaTemplate) continue;
      const agendaId = makeAgendaId(`${template.id}_${agendaTemplateId}`);
      // Prefer contested nodes so incompatible agendas collide during bake.
      const targetNode =
        contested.length > 0 && rng.next() < 0.75
          ? rng.pick(contested)
          : (controlled[0] ?? rng.pick(nodeIds));
      const rivals = factionIds.filter((fid) => fid !== id);
      const targetFaction =
        rivals.length > 0 && rng.next() < 0.5 ? rng.pick(rivals) : null;

      agendas[agendaId] = {
        id: asAgendaId(agendaId),
        factionId: asFactionId(id),
        templateId: agendaTemplate.id,
        title: agendaTemplate.title,
        targetNodeId: asNodeId(targetNode),
        targetFactionId: targetFaction ? asFactionId(targetFaction) : null,
        step: 0,
        status: 'active',
      };
      agendaIds.push(agendaId);
    }

    factions[id] = {
      id: asFactionId(id),
      name: template.defaultName,
      templateId: template.id,
      resources: { ...template.startingResources },
      controlledNodeIds: controlled.map(asNodeId),
      agendaIds: agendaIds as Faction['agendaIds'],
    };
  });

  // Assign any leftover nodes from first-pass undershoot
  const claimed = new Set(
    Object.values(factions).flatMap((f) => f.controlledNodeIds as string[]),
  );
  for (const nid of nodeIds) {
    if (claimed.has(nid)) continue;
    const fid = rng.pick(factionIds);
    factions[fid]!.controlledNodeIds.push(asNodeId(nid));
  }

  return { factions, agendas, factionIds };
}
