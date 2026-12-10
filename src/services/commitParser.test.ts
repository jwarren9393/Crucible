import { describe, expect, it } from 'vitest';
import { parseCommitProposal } from './commitParser';

describe('parseCommitProposal', () => {
  const ctx = {
    actorIds: ['actor_persona', 'actor_1', 'actor_2'],
    nodeIds: ['node_1'],
    venueIds: ['venue_1'],
    idPrefix: 't',
  };

  it('parses valid JSON deltas without softening summaries', () => {
    const raw = JSON.stringify({
      chronicleSummary: 'Marcus was stabbed in the alley and left bleeding.',
      deltas: [
        {
          kind: 'tie',
          summary: 'Marcus Trust collapsed after the betrayal',
          fromActorId: 'actor_1',
          toActorId: 'actor_persona',
          tieKind: 'grudge',
          strength: 80,
          stamp: 'Knifed the courier behind the docks',
        },
        {
          kind: 'actor_status',
          summary: 'Marcus injured — gut wound',
          actorId: 'actor_1',
          status: 'injured',
        },
        {
          kind: 'pressure',
          summary: 'Police Heat spikes',
          nodeId: 'node_1',
          dialDelta: { d0: 12 },
        },
        {
          kind: 'rumor',
          summary: 'Word spreads about the stabbing',
          rumorSummary: 'Someone carved up a courier behind the docks',
          nodeId: 'node_1',
          learnerActorIds: ['actor_2', 'actor_persona'],
        },
      ],
    });

    const parsed = parseCommitProposal(raw, ctx);
    expect(parsed.chronicleSummary).toContain('stabbed');
    expect(parsed.deltas).toHaveLength(4);
    expect(parsed.deltas[0]?.kind).toBe('tie');
    if (parsed.deltas[0]?.kind === 'tie') {
      expect(parsed.deltas[0].stamp).toContain('Knifed');
    }
    expect(parsed.deltas.some((d) => d.kind === 'actor_status')).toBe(true);
  });

  it('tolerates markdown fences and drops invalid rows', () => {
    const raw = `\`\`\`json
{
  "chronicleSummary": "A deal went sideways.",
  "deltas": [
    { "kind": "tie", "summary": "ok", "fromActorId": "actor_1", "toActorId": "actor_persona", "tieKind": "trust", "strength": 40, "stamp": "Shared a cigarette" },
    { "kind": "tie", "summary": "bad", "fromActorId": "missing", "toActorId": "actor_persona", "tieKind": "trust", "strength": 10, "stamp": "x" },
    { "kind": "unknown_kind", "summary": "ignore" }
  ]
}
\`\`\``;
    const parsed = parseCommitProposal(raw, ctx);
    expect(parsed.deltas).toHaveLength(1);
    expect(parsed.deltas[0]?.summary).toBe('ok');
  });
});
