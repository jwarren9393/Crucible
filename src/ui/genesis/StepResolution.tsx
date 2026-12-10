import type { SceneResolutionMode } from '../../sim/types';
import type { GenesisDraft } from './types';

const MODES: Array<{
  id: SceneResolutionMode;
  title: string;
  body: string;
}> = [
  {
    id: 'dice',
    title: 'Dice & Consequences',
    body: 'Lightweight attributes and deterministic three-tier rolls before prose. Outcomes carry mechanical weight.',
  },
  {
    id: 'narrative',
    title: 'Pure Narrative',
    body: 'Identical living sim underneath; tension resolves through prose and end-of-scene review locks.',
  },
  {
    id: 'hybrid',
    title: 'Hybrid / On-Demand',
    body: 'Narrative by default with an optional Roll Fate button whenever you want genuine uncertainty.',
  },
];

interface Props {
  draft: GenesisDraft;
  onChange: (patch: Partial<GenesisDraft>) => void;
}

export function StepResolution({ draft, onChange }: Props) {
  return (
    <section className="space-y-8">
      <header>
        <h2 className="font-display text-2xl text-[var(--accent)]">
          Playstyle &amp; Resolution
        </h2>
        <p className="mt-2 max-w-2xl text-[var(--ink-muted)] leading-relaxed">
          Pick how scenes resolve tension. You can change this later in world
          settings without regenerating the city.
        </p>
      </header>

      <div className="grid gap-4">
        {MODES.map((mode) => {
          const active = draft.resolutionMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              className={
                active
                  ? 'mode-card mode-card-active text-left'
                  : 'mode-card text-left'
              }
              onClick={() => onChange({ resolutionMode: mode.id })}
            >
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-display text-xl">{mode.title}</h3>
                {active ? (
                  <span className="text-xs uppercase tracking-widest text-[var(--accent)]">
                    Selected
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-[var(--ink-muted)] leading-relaxed">
                {mode.body}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
