import type { WorldPack } from '../../sim/pack/packTypes';
import type { Persona, WorldState } from '../../sim/types';
import { filterChronicle, type PerspectiveMode } from '../../sim/visibility';
import type { DeckEntityRef } from './types';

interface Props {
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  mode: PerspectiveMode;
  onInspect: (ref: DeckEntityRef) => void;
}

export function ChroniclePanel({
  state,
  pack,
  persona,
  mode,
  onInspect,
}: Props) {
  const events = filterChronicle(state, { mode, persona }).slice(-40).reverse();

  return (
    <section className="panel-block">
      <header className="mb-3">
        <p className="eyebrow">{pack.labels.chronicle}</p>
        <h2 className="font-display text-xl">
          {mode === 'loom' ? 'Full ledger' : 'What you know'}
        </h2>
      </header>
      <ul className="chronicle-list">
        {events.length === 0 ? (
          <li className="text-[var(--ink-muted)] text-sm">No entries yet.</li>
        ) : (
          events.map((e) => (
            <li key={String(e.id)}>
              <button
                type="button"
                className="chronicle-row"
                onClick={() => onInspect({ kind: 'chronicle', id: String(e.id) })}
              >
                <span className="chronicle-meta">
                  Day {e.timestamp.day} · {pack.labels.daySegments[e.timestamp.segment]} ·{' '}
                  {e.visibility}
                </span>
                <span className="block">{e.summary}</span>
              </button>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
