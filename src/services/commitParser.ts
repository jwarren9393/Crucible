/**
 * Parse & validate structured scene-commit JSON from NanoGPT.
 * Zero sanitization — summaries/stamps pass through verbatim.
 */
import type {
  ActorStatusDelta,
  ActorLocationDelta,
  ChronicleDelta,
  PressureDelta,
  RumorDelta,
  SceneCommitDelta,
  TieDelta,
} from '../sim/actions/sceneCommit';
import type { ActorStatus, PressureDials, TieKind, Visibility } from '../sim/types';

const TIE_KINDS: readonly TieKind[] = [
  'trust',
  'fear',
  'debt',
  'grudge',
  'alliance',
];
const STATUSES: readonly ActorStatus[] = [
  'active',
  'injured',
  'missing',
  'dead',
];
const VIS: readonly Visibility[] = ['public', 'street', 'secret'];

export const COMMIT_EXTRACTION_SYSTEM = [
  'You extract concrete world-state deltas from a roleplay scene transcript.',
  'Return ONLY valid JSON (no markdown fences) matching this shape:',
  '{',
  '  "deltas": [',
  '    { "kind": "tie", "summary": string, "fromActorId": string, "toActorId": string, "tieKind": "trust"|"fear"|"debt"|"grudge"|"alliance", "strength": number, "stamp": string, "existingTieId"?: string },',
  '    { "kind": "rumor", "summary": string, "rumorSummary": string, "nodeId": string, "learnerActorIds": string[], "biasFactionId"?: string, "strength"?: number, "existingRumorId"?: string },',
  '    { "kind": "actor_status", "summary": string, "actorId": string, "status": "active"|"injured"|"missing"|"dead" },',
  '    { "kind": "actor_location", "summary": string, "actorId": string, "nodeId": string, "venueId": string },',
  '    { "kind": "pressure", "summary": string, "nodeId": string, "dialDelta": { "d0"?: number, "d1"?: number, "d2"?: number, "d3"?: number } },',
  '    { "kind": "chronicle", "summary": string, "visibility"?: "public"|"street"|"secret", "nodeId"?: string, "actorIds"?: string[], "eventType"?: string }',
  '  ],',
  '  "chronicleSummary": string',
  '}',
  'Rules:',
  '- Propose only deltas grounded in the transcript.',
  '- Do not euphemize, soften, moralize, or omit concrete events.',
  '- Use the provided actor/node/venue ids exactly.',
  '- Include one chronicle summary of what occurred.',
].join('\n');

export interface ParsedCommitProposal {
  deltas: SceneCommitDelta[];
  chronicleSummary: string;
}

export interface CommitParseContext {
  /** Known actor ids allowed in deltas. */
  actorIds: Set<string> | string[];
  nodeIds: Set<string> | string[];
  venueIds: Set<string> | string[];
  /** Optional seed for stable delta ids. */
  idPrefix?: string;
}

/**
 * Extract JSON object from model output (tolerates accidental fences).
 * Does not alter string content inside the JSON.
 */
export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1]!.trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end < start) {
    throw new Error('No JSON object found in model output');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

export function parseCommitProposal(
  raw: string | unknown,
  ctx: CommitParseContext,
): ParsedCommitProposal {
  const data = typeof raw === 'string' ? extractJsonObject(raw) : raw;
  if (!data || typeof data !== 'object') {
    throw new Error('Commit proposal must be an object');
  }
  const obj = data as Record<string, unknown>;
  const actors = toSet(ctx.actorIds);
  const nodes = toSet(ctx.nodeIds);
  const venues = toSet(ctx.venueIds);
  const prefix = ctx.idPrefix ?? 'delta';

  const rawDeltas = Array.isArray(obj.deltas) ? obj.deltas : [];
  const deltas: SceneCommitDelta[] = [];
  let i = 0;
  for (const item of rawDeltas) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    const kind = String(d.kind ?? '');
    const id = `${prefix}_${i}_${kind}`;
    i += 1;
    const summary = String(d.summary ?? '').trim() || `${kind} change`;

    try {
      switch (kind) {
        case 'tie': {
          const fromActorId = String(d.fromActorId ?? '');
          const toActorId = String(d.toActorId ?? '');
          requireId(actors, fromActorId, 'fromActorId');
          requireId(actors, toActorId, 'toActorId');
          const tieKind = String(d.tieKind ?? '') as TieKind;
          if (!TIE_KINDS.includes(tieKind)) {
            throw new Error(`Invalid tieKind: ${tieKind}`);
          }
          const delta: TieDelta = {
            id,
            kind: 'tie',
            summary,
            accepted: true,
            fromActorId,
            toActorId,
            tieKind,
            strength: Number(d.strength ?? 50),
            stamp: String(d.stamp ?? summary),
            existingTieId: d.existingTieId ? String(d.existingTieId) : null,
          };
          deltas.push(delta);
          break;
        }
        case 'rumor': {
          const nodeId = String(d.nodeId ?? '');
          requireId(nodes, nodeId, 'nodeId');
          const learners = Array.isArray(d.learnerActorIds)
            ? d.learnerActorIds.map(String).filter((id) => actors.has(id))
            : [];
          const delta: RumorDelta = {
            id,
            kind: 'rumor',
            summary,
            accepted: true,
            rumorSummary: String(d.rumorSummary ?? summary),
            nodeId,
            learnerActorIds: learners,
            biasFactionId: d.biasFactionId ? String(d.biasFactionId) : null,
            strength:
              typeof d.strength === 'number' ? d.strength : undefined,
            existingRumorId: d.existingRumorId
              ? String(d.existingRumorId)
              : null,
          };
          deltas.push(delta);
          break;
        }
        case 'actor_status': {
          const actorId = String(d.actorId ?? '');
          requireId(actors, actorId, 'actorId');
          const status = String(d.status ?? '') as ActorStatus;
          if (!STATUSES.includes(status)) {
            throw new Error(`Invalid status: ${status}`);
          }
          const delta: ActorStatusDelta = {
            id,
            kind: 'actor_status',
            summary,
            accepted: true,
            actorId,
            status,
          };
          deltas.push(delta);
          break;
        }
        case 'actor_location': {
          const actorId = String(d.actorId ?? '');
          const nodeId = String(d.nodeId ?? '');
          const venueId = String(d.venueId ?? '');
          requireId(actors, actorId, 'actorId');
          requireId(nodes, nodeId, 'nodeId');
          requireId(venues, venueId, 'venueId');
          const delta: ActorLocationDelta = {
            id,
            kind: 'actor_location',
            summary,
            accepted: true,
            actorId,
            nodeId,
            venueId,
          };
          deltas.push(delta);
          break;
        }
        case 'pressure': {
          const nodeId = String(d.nodeId ?? '');
          requireId(nodes, nodeId, 'nodeId');
          const rawDial =
            d.dialDelta && typeof d.dialDelta === 'object'
              ? (d.dialDelta as Record<string, unknown>)
              : {};
          const dialDelta: Partial<PressureDials> = {};
          for (const key of ['d0', 'd1', 'd2', 'd3'] as const) {
            if (typeof rawDial[key] === 'number') dialDelta[key] = rawDial[key];
          }
          const delta: PressureDelta = {
            id,
            kind: 'pressure',
            summary,
            accepted: true,
            nodeId,
            dialDelta,
          };
          deltas.push(delta);
          break;
        }
        case 'chronicle': {
          const visibility = d.visibility
            ? (String(d.visibility) as Visibility)
            : 'street';
          if (!VIS.includes(visibility)) {
            throw new Error(`Invalid visibility: ${visibility}`);
          }
          const delta: ChronicleDelta = {
            id,
            kind: 'chronicle',
            summary,
            accepted: true,
            visibility,
            eventType: d.eventType ? String(d.eventType) : 'scene_commit',
            nodeId: d.nodeId ? String(d.nodeId) : null,
            actorIds: Array.isArray(d.actorIds)
              ? d.actorIds.map(String).filter((id) => actors.has(id))
              : undefined,
          };
          deltas.push(delta);
          break;
        }
        default:
          // Skip unknown kinds rather than inventing.
          break;
      }
    } catch {
      // Drop invalid individual rows; keep the rest.
    }
  }

  const chronicleSummary =
    String(obj.chronicleSummary ?? '').trim() ||
    deltas.find((d) => d.kind === 'chronicle')?.summary ||
    'A scene concluded.';

  return { deltas, chronicleSummary };
}

function toSet(ids: Set<string> | string[]): Set<string> {
  return ids instanceof Set ? ids : new Set(ids.map(String));
}

function requireId(set: Set<string>, id: string, label: string): void {
  if (!id || !set.has(id)) {
    throw new Error(`Invalid ${label}: ${id}`);
  }
}
