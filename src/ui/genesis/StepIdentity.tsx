import { Copy, Dices, Sparkles } from 'lucide-react';
import { createRng, hashSeed } from '../../sim/rng';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { WorldPressureWeights, WorldScale } from '../../sim/types';
import type { GenesisDraft } from './types';

const SCALES: Array<{ id: WorldScale; label: string; hint: string }> = [
  { id: 'compact', label: 'Compact', hint: '8 districts' },
  { id: 'standard', label: 'Standard', hint: '10 districts' },
  { id: 'sprawling', label: 'Sprawling', hint: '12 districts' },
];

const PRESSURE_FIELDS: Array<{
  key: keyof WorldPressureWeights;
  label: string;
}> = [
  { key: 'institutionalCorruption', label: 'Institutional Corruption' },
  { key: 'factionVolatility', label: 'Faction Volatility' },
  { key: 'violenceCeiling', label: 'Violence Ceiling' },
  { key: 'rumorVelocity', label: 'Rumor Velocity' },
];

function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0]! >>> 0;
}

interface Props {
  draft: GenesisDraft;
  packs: WorldPack[];
  onChange: (patch: Partial<GenesisDraft>) => void;
}

export function StepIdentity({ draft, packs, onChange }: Props) {
  const pack = packs.find((p) => String(p.id) === draft.packId) ?? packs[0];

  function blurActiveInput() {
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') {
      active.blur();
    }
  }

  function generateCityName() {
    if (!pack) return;
    const rng = createRng(hashSeed(`${draft.seed}:cityNameBtn`));
    onChange({ name: rng.pick(pack.namePools.city) });
  }

  async function copySeed() {
    try {
      await navigator.clipboard.writeText(String(draft.seed));
    } catch {
      /* clipboard may be denied */
    }
  }

  return (
    <section className="space-y-8">
      <header>
        <h2 className="font-display text-2xl text-[var(--accent)]">
          World Identity &amp; Tuning
        </h2>
        <p className="mt-2 max-w-2xl text-[var(--ink-muted)] leading-relaxed">
          Choose a World Pack, name the city, lock a deterministic seed, and set
          the pressure dials that will shape the coming years.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        <label className="block space-y-2">
          <span className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            World Pack
          </span>
          <select
            className="field"
            value={draft.packId}
            onChange={(e) => onChange({ packId: e.target.value })}
          >
            {packs.map((p) => (
              <option key={String(p.id)} value={String(p.id)}>
                {p.displayName}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-2">
          <span className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            City / World Name
          </span>
          <div className="flex gap-2">
            <input
              className="field flex-1"
              value={draft.name}
              onChange={(e) => onChange({ name: e.target.value })}
              placeholder="Ash Harbor"
            />
            <button
              type="button"
              className="btn-ghost"
              onClick={generateCityName}
              title="Generate name"
            >
              <Sparkles size={16} />
            </button>
          </div>
        </label>
      </div>

      <label className="block space-y-2">
        <span className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
          Deterministic Seed
        </span>
        <div className="flex flex-wrap gap-2">
          <input
            className="field max-w-xs font-mono"
            value={draft.seed}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (raw === '') return;
              const n = Number(raw);
              onChange({
                seed: Number.isFinite(n) ? (n >>> 0) : hashSeed(raw),
              });
            }}
          />
          <button type="button" className="btn-ghost" onClick={copySeed}>
            <Copy size={16} /> Copy
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onChange({ seed: randomSeed() })}
          >
            <Dices size={16} /> Randomize
          </button>
        </div>
      </label>

      <fieldset className="space-y-3">
        <legend className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
          World Scale
        </legend>
        <div className="flex flex-wrap gap-3">
          {SCALES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={
                draft.scale === s.id ? 'chip chip-active' : 'chip'
              }
              onClick={() => onChange({ scale: s.id })}
            >
              <span className="font-medium">{s.label}</span>
              <span className="text-[var(--ink-muted)] text-sm"> · {s.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
          World Pressure Weights
        </legend>
        {PRESSURE_FIELDS.map(({ key, label }) => {
          const labelId = `pressure-weight-${key}`;
          return (
            <div
              key={key}
              className="grid gap-2 sm:grid-cols-[14rem_1fr_3rem] items-center"
            >
              <span id={labelId}>{label}</span>
              <input
                type="range"
                aria-labelledby={labelId}
                min={0}
                max={100}
                value={draft.pressures[key]}
                onPointerDown={blurActiveInput}
                onTouchStart={blurActiveInput}
                onChange={(e) =>
                  onChange({
                    pressures: {
                      ...draft.pressures,
                      [key]: Number(e.target.value),
                    },
                  })
                }
              />
              <span className="font-mono text-sm text-[var(--accent)] tabular-nums">
                {draft.pressures[key]}
              </span>
            </div>
          );
        })}
      </fieldset>
    </section>
  );
}
