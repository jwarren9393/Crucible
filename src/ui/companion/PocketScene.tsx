import { useMemo, useState } from 'react';
import type { Persona, WorldState } from '../../sim/types';
import type { SceneLaunch } from '../scene/SceneWorkspace';
import { personaNodeId } from '../../sim/visibility';

interface Props {
  state: WorldState;
  persona: Persona;
  onEnterScene: (launch: SceneLaunch) => void;
}

export function PocketScene({ state, persona, onEnterScene }: Props) {
  const nodeId = personaNodeId(state, persona);
  const venueOptions = useMemo(() => {
    if (!nodeId) return [];
    return Object.values(state.venues).filter(
      (v) => String(v.nodeId) === String(nodeId) && v.publicAccess,
    );
  }, [state, nodeId]);

  const [venueId, setVenueId] = useState(
    String(venueOptions[0]?.id ?? ''),
  );

  const nearbyNpcs = useMemo(() => {
    if (!venueId) return [];
    return Object.values(state.actors).filter((a) => {
      if (String(a.id) === String(persona.actorId)) return false;
      if (a.status === 'dead' || a.status === 'missing') return false;
      return (
        a.location.kind === 'at' &&
        String(a.location.venueId) === String(venueId)
      );
    });
  }, [state, venueId, persona.actorId]);

  const [npcId, setNpcId] = useState<string>('');

  const effectiveNpc =
    npcId && nearbyNpcs.some((n) => String(n.id) === npcId)
      ? npcId
      : String(nearbyNpcs[0]?.id ?? '');

  const nodeName = nodeId
    ? (state.nodes[String(nodeId)]?.name ?? String(nodeId))
    : 'Unknown';

  return (
    <section className="companion-panel space-y-3">
      <header>
        <p className="eyebrow">Pocket Scene</p>
        <h2 className="font-display text-xl text-[var(--accent)]">
          1-on-1 at your venue
        </h2>
        <p className="text-sm text-[var(--ink-muted)] mt-1">
          You are in {nodeName}. Pick a public venue and someone present, then
          open the full scene workspace (dice, stream, commit sheet).
        </p>
      </header>

      {venueOptions.length === 0 ? (
        <p className="text-sm text-[var(--ink-muted)]">
          No public venues here — travel on the Command Deck first.
        </p>
      ) : (
        <>
          <label className="block text-sm">
            Venue
            <select
              className="field mt-1"
              value={venueId}
              onChange={(e) => {
                setVenueId(e.target.value);
                setNpcId('');
              }}
            >
              {venueOptions.map((v) => (
                <option key={String(v.id)} value={String(v.id)}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            NPC present
            <select
              className="field mt-1"
              value={effectiveNpc}
              onChange={(e) => setNpcId(e.target.value)}
              disabled={nearbyNpcs.length === 0}
            >
              {nearbyNpcs.length === 0 ? (
                <option value="">Nobody here right now</option>
              ) : (
                nearbyNpcs.map((a) => (
                  <option key={String(a.id)} value={String(a.id)}>
                    {a.name} · {a.role}
                  </option>
                ))
              )}
            </select>
          </label>

          <button
            type="button"
            className="btn-primary"
            disabled={!venueId || !effectiveNpc}
            onClick={() =>
              onEnterScene({
                venueId,
                npcActorIds: [effectiveNpc],
              })
            }
          >
            Enter scene
          </button>
        </>
      )}
    </section>
  );
}
