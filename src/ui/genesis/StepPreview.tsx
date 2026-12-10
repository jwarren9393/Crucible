import { RefreshCw } from 'lucide-react';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { WorldState } from '../../sim/types';

interface Props {
  state: WorldState | null;
  pack: WorldPack | undefined;
  busy: boolean;
  error: string | null;
  onRenameNode: (nodeId: string, name: string) => void;
  onRenameFaction: (factionId: string, name: string) => void;
  onReroll: () => void;
}

export function StepPreview({
  state,
  pack,
  busy,
  error,
  onRenameNode,
  onRenameFaction,
  onReroll,
}: Props) {
  const nodeLabel = pack?.labels.node ?? 'District';
  const factionLabel = pack?.labels.faction ?? 'Faction';
  const routeLabel = pack?.labels.route ?? 'Route';

  if (busy && !state) {
    return (
      <p className="text-[var(--ink-muted)]">Generating geography &amp; power blocs…</p>
    );
  }

  if (error) {
    return <p className="text-red-300">{error}</p>;
  }

  if (!state) {
    return (
      <p className="text-[var(--ink-muted)]">
        Run genesis to inspect districts and factions before baking history.
      </p>
    );
  }

  const nodes = Object.values(state.nodes);
  const factions = Object.values(state.factions);
  const routes = Object.values(state.routes);

  return (
    <section className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl text-[var(--accent)]">
            Geography &amp; Factions
          </h2>
          <p className="mt-2 max-w-2xl text-[var(--ink-muted)] leading-relaxed">
            Inspect the generated {nodeLabel.toLowerCase()}s, {routeLabel.toLowerCase()}s,
            and power blocs. Rename what sparks curiosity, or reroll the layout.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={onReroll} disabled={busy}>
          <RefreshCw size={16} className={busy ? 'animate-spin' : undefined} />
          Reroll Layout
        </button>
      </header>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            {nodeLabel}s ({nodes.length})
          </h3>
          <ul className="space-y-2">
            {nodes.map((n) => (
              <li key={String(n.id)} className="panel-row">
                <input
                  className="field-inline"
                  value={n.name}
                  onChange={(e) => onRenameNode(String(n.id), e.target.value)}
                />
                <span className="text-xs text-[var(--ink-muted)]">
                  {n.venueIds.length} venues · {n.tags.slice(0, 2).join(', ') || 'quiet'}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-[var(--ink-muted)]">
            {routes.length} {routeLabel.toLowerCase()}s connect the map.
          </p>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            {factionLabel}s ({factions.length})
          </h3>
          <ul className="space-y-3">
            {factions.map((f) => {
              const agendas = f.agendaIds
                .map((aid) => state.agendas[String(aid)]?.title)
                .filter(Boolean);
              return (
                <li key={String(f.id)} className="panel-row space-y-1">
                  <input
                    className="field-inline"
                    value={f.name}
                    onChange={(e) =>
                      onRenameFaction(String(f.id), e.target.value)
                    }
                  />
                  <p className="text-xs text-[var(--ink-muted)]">
                    I{f.resources.influence} · M{f.resources.muscle} · C
                    {f.resources.capital} · {f.controlledNodeIds.length} turf
                  </p>
                  {agendas.length > 0 ? (
                    <p className="text-sm text-[var(--ink-muted)]">
                      Agendas: {agendas.join('; ')}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
