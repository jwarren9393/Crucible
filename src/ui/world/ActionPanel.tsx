import type { PassTimeKind } from '../../sim/actions';
import { outboundRoutes, routeTravelCost } from '../../sim/actions/travel';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { Persona, WorldState } from '../../sim/types';

interface Props {
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  busy: boolean;
  onPassTime: (kind: PassTimeKind, extra?: { segments?: number; days?: number; untilSegment?: 0 | 1 | 2 | 3 }) => void;
  onTravel: (routeId: string) => void;
}

export function ActionPanel({
  state,
  pack,
  persona,
  busy,
  onPassTime,
  onTravel,
}: Props) {
  const actor = persona ? state.actors[String(persona.actorId)] : null;
  const at = actor?.location.kind === 'at' ? actor.location : null;
  const routes = at ? outboundRoutes(state, at.nodeId) : [];

  return (
    <section className="panel-block space-y-4">
      <header>
        <p className="eyebrow">Action Time</p>
        <h2 className="font-display text-xl">Intent advances the city</h2>
      </header>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => onPassTime('segments', { segments: 1 })}
        >
          Pass 1 segment
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => onPassTime('until_segment', { untilSegment: 2 })}
        >
          Wait until {pack.labels.daySegments[2]}
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => onPassTime('rest_until_morning')}
        >
          Rest until morning
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => onPassTime('pass_days', { days: 3 })}
        >
          Pass 3 days
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => onPassTime('lay_low', { days: 7 })}
        >
          Lay low a week
        </button>
      </div>

      <div>
        <p className="eyebrow mb-2">Travel from here</p>
        {!at ? (
          <p className="text-sm text-[var(--ink-muted)]">
            {actor?.location.kind === 'transit'
              ? 'Already in transit.'
              : 'No persona location.'}
          </p>
        ) : routes.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">No clear outbound routes.</p>
        ) : (
          <ul className="space-y-2">
            {routes.map((route) => {
              const cost = routeTravelCost(route);
              const dest = state.nodes[route.toNodeId]?.name ?? route.toNodeId;
              return (
                <li key={String(route.id)} className="panel-row flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-display">{dest}</div>
                    <div className="text-xs text-[var(--ink-muted)]">
                      {route.status} · {cost.segments} seg
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy || cost.blockaded}
                    onClick={() => onTravel(String(route.id))}
                  >
                    Travel
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
