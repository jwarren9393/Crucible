import type { Persona, WorldState } from '../../sim/types';
import type { PerspectiveMode } from '../../sim/visibility';
import { buildCityDigest } from './digest';

interface Props {
  state: WorldState;
  mode: PerspectiveMode;
  persona: Persona | null;
}

export function CityDigest({ state, mode, persona }: Props) {
  const items = buildCityDigest(state, mode, persona);

  return (
    <section className="companion-panel space-y-3">
      <header>
        <p className="eyebrow">City Digest</p>
        <h2 className="font-display text-xl text-[var(--accent)]">
          What the streets know
        </h2>
        <p className="text-sm text-[var(--ink-muted)] mt-1">
          Public Wire headlines, street tips, and Chronicle receipts
          {mode === 'eye_level' ? ' visible from Eye Level' : ' (Loom omniscience)'}.
        </p>
      </header>

      {items.length === 0 ? (
        <p className="text-sm text-[var(--ink-muted)]">
          Quiet city — no digests yet for this perspective.
        </p>
      ) : (
        <ul className="companion-feed">
          {items.map((item) => (
            <li key={item.id} className={`digest-card digest-${item.kind}`}>
              <span className="digest-kind">{item.meta}</span>
              <p className="digest-title">{item.title}</p>
              <span className="digest-tick">tick {item.tick}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
