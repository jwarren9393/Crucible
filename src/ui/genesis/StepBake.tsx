import type { CityBrief } from '../../sim/cityBrief';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { GenesisDraft } from './types';

interface Props {
  draft: GenesisDraft;
  pack: WorldPack | undefined;
  baking: boolean;
  bakeLines: string[];
  brief: CityBrief | null;
  onBakeYearsChange: (years: number) => void;
  onBake: () => void;
  onBakeMore: () => void;
  onReseed: () => void;
  onEnterCity: () => void;
}

export function StepBake({
  draft,
  pack,
  baking,
  bakeLines,
  brief,
  onBakeYearsChange,
  onBake,
  onBakeMore,
  onReseed,
  onEnterCity,
}: Props) {
  const presets = pack?.bakePresetsYears ?? [1, 3, 5];
  const hasBake = brief !== null;

  return (
    <section className="space-y-8">
      <header>
        <h2 className="font-display text-2xl text-[var(--accent)]">
          Chronicle Bake
        </h2>
        <p className="mt-2 max-w-2xl text-[var(--ink-muted)] leading-relaxed">
          Simulate pre-game history in the Web Worker. Watch major turning points
          surface, then review the State of the City.
        </p>
      </header>

      {!hasBake ? (
        <div className="space-y-4">
          <fieldset className="space-y-3">
            <legend className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
              Bake Length
            </legend>
            <div className="flex flex-wrap gap-3">
              {presets.map((y) => (
                <button
                  key={y}
                  type="button"
                  className={draft.bakeYears === y ? 'chip chip-active' : 'chip'}
                  onClick={() => onBakeYearsChange(y)}
                  disabled={baking}
                >
                  {y} {y === 1 ? 'year' : 'years'}
                </button>
              ))}
            </div>
          </fieldset>
          <button
            type="button"
            className="btn-primary"
            onClick={onBake}
            disabled={baking}
          >
            {baking ? 'Baking…' : `Bake ${draft.bakeYears} Year${draft.bakeYears === 1 ? '' : 's'}`}
          </button>
        </div>
      ) : null}

      {(baking || bakeLines.length > 0) && (
        <div className="ticker">
          <h3 className="text-sm uppercase tracking-widest text-[var(--ink-muted)] mb-3">
            Live Chronicle
          </h3>
          <ul className="space-y-2 max-h-48 overflow-y-auto font-mono text-sm">
            {bakeLines.length === 0 && baking ? (
              <li className="text-[var(--ink-muted)]">Spinning up the years…</li>
            ) : null}
            {[...bakeLines].reverse().map((line, i) => (
              <li key={`${i}-${line}`} className="text-[var(--ink)] border-l border-[var(--border)] pl-3">
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}

      {brief ? (
        <div className="space-y-4">
          <h3 className="font-display text-xl text-[var(--accent)]">
            State of the City — {brief.worldName}
          </h3>
          <p className="text-[var(--ink-muted)]">
            Day {brief.day} · Segment {brief.segment}
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <BriefBlock title="Dominant factions" items={brief.dominantFactionNames} />
            <BriefBlock title="Hot districts" items={brief.hotNodeNames} />
            <BriefBlock title="Notable figures" items={brief.notableActorNames} />
            <BriefBlock
              title="Recent feuds"
              items={
                brief.activeFeudSummaries.length > 0
                  ? brief.activeFeudSummaries
                  : ['No major feuds logged yet.']
              }
            />
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={onBakeMore}
              disabled={baking}
            >
              Bake Another Year
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={onReseed}
              disabled={baking}
            >
              Re-seed
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={onEnterCity}
              disabled={baking}
            >
              Enter the City
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function BriefBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="panel-row">
      <h4 className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
        {title}
      </h4>
      <ul className="mt-2 space-y-1">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
