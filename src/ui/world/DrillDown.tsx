import type { WorldPack } from '../../sim/pack/packTypes';
import { actorsAtVenue } from '../../sim/persona';
import type { Persona, WorldState } from '../../sim/types';
import {
  canSeeNode,
  filterRumors,
  personaNodeId,
  type PerspectiveMode,
} from '../../sim/visibility';
import type { DeckEntityRef } from './types';

interface Props {
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  mode: PerspectiveMode;
  selectedNodeId: string | null;
  onInspect: (ref: DeckEntityRef) => void;
}

export function DrillDown({
  state,
  pack,
  persona,
  mode,
  selectedNodeId,
  onInspect,
}: Props) {
  const ctx = { mode, persona };
  const focusId =
    selectedNodeId ??
    (personaNodeId(state, persona) ? String(personaNodeId(state, persona)) : null);
  const node = focusId ? state.nodes[focusId] : null;

  if (!node || !focusId) {
    return (
      <section className="panel-block">
        <p className="eyebrow">Drill-down</p>
        <p className="text-[var(--ink-muted)]">Select a district on the atlas.</p>
      </section>
    );
  }

  if (!canSeeNode(state, ctx, focusId)) {
    return (
      <section className="panel-block">
        <p className="eyebrow">Drill-down</p>
        <h2 className="font-display text-xl text-[var(--accent)]">Unknown district</h2>
        <p className="text-[var(--ink-muted)] mt-2">
          Eye Level fog hides this place. Travel there or open The Loom.
        </p>
      </section>
    );
  }

  const venues = node.venueIds
    .map((id) => state.venues[String(id)])
    .filter(Boolean);
  const localRumors = filterRumors(state, ctx).filter(
    (r) => String(r.currentNodeId) === focusId,
  );

  return (
    <section className="panel-block space-y-4">
      <header>
        <p className="eyebrow">
          {pack.labels.node} → {pack.labels.venue} → Who&apos;s Here
        </p>
        <button
          type="button"
          className="font-display text-2xl text-[var(--accent)] linkish"
          onClick={() => onInspect({ kind: 'node', id: focusId })}
        >
          {node.name}
        </button>
      </header>

      <div className="grid grid-cols-2 gap-2 text-sm">
        {pack.labels.pressureDials.map((label, i) => {
          const value = [node.dials.d0, node.dials.d1, node.dials.d2, node.dials.d3][i];
          return (
            <div key={label} className="panel-row py-2">
              <div className="text-[var(--ink-muted)] text-xs">{label}</div>
              <div>{value}</div>
            </div>
          );
        })}
      </div>

      <div className="space-y-3">
        {venues.map((venue) => {
          if (!venue) return null;
          const present =
            mode === 'loom' || canSeeNode(state, ctx, venue.nodeId)
              ? actorsAtVenue(state, venue.id)
              : [];
          return (
            <div key={String(venue.id)} className="panel-row space-y-2">
              <button
                type="button"
                className="linkish font-display text-lg"
                onClick={() => onInspect({ kind: 'venue', id: String(venue.id) })}
              >
                {venue.name}
              </button>
              <p className="text-xs text-[var(--ink-muted)]">
                {venue.publicAccess ? 'Public' : 'Restricted'} · {venue.archetypeId}
              </p>
              {present.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)]">Quiet for now.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {present.map((actor) => (
                    <li key={String(actor.id)}>
                      <button
                        type="button"
                        className="linkish"
                        onClick={() =>
                          onInspect({ kind: 'actor', id: String(actor.id) })
                        }
                      >
                        {actor.name}
                      </button>
                      <span className="text-[var(--ink-muted)]"> — {actor.role}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {localRumors.length > 0 ? (
        <div>
          <p className="eyebrow mb-2">Local {pack.labels.rumor}s</p>
          <ul className="space-y-2 text-sm">
            {localRumors.slice(0, 6).map((r) => (
              <li key={String(r.id)}>
                <button
                  type="button"
                  className="linkish text-left"
                  onClick={() => onInspect({ kind: 'rumor', id: String(r.id) })}
                >
                  {r.summary}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
