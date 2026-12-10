import { actorsAtVenue, publicVenuesInNode } from '../../sim/persona';
import type { WorldState } from '../../sim/types';

export const ATTR_KEYS = [
  'nerve',
  'streetwise',
  'leverage',
  'presence',
  'grit',
  'looks',
  'intelligence',
] as const;

export type PersonaAttrKey = (typeof ATTR_KEYS)[number];

export const PERSONA_ATTR_META: Array<{
  key: PersonaAttrKey;
  label: string;
  scope: 'universal' | 'pack';
}> = [
  { key: 'nerve', label: 'Nerve', scope: 'universal' },
  { key: 'streetwise', label: 'Streetwise', scope: 'pack' },
  { key: 'leverage', label: 'Leverage', scope: 'universal' },
  { key: 'presence', label: 'Presence', scope: 'universal' },
  { key: 'grit', label: 'Grit', scope: 'universal' },
  { key: 'looks', label: 'Looks', scope: 'universal' },
  { key: 'intelligence', label: 'Intelligence', scope: 'universal' },
];

export const ATTR_DEFAULT = 3;
export const ATTR_BUDGET = 35;
export const ATTR_MIN = 1;
export const ATTR_MAX = 10;

export type PersonaFormAttributes = Record<PersonaAttrKey, number>;

export function defaultPersonaAttributes(): PersonaFormAttributes {
  return {
    nerve: ATTR_DEFAULT,
    streetwise: ATTR_DEFAULT,
    leverage: ATTR_DEFAULT,
    presence: ATTR_DEFAULT,
    grit: ATTR_DEFAULT,
    looks: ATTR_DEFAULT,
    intelligence: ATTR_DEFAULT,
  };
}

export function maxedPersonaAttributes(): PersonaFormAttributes {
  return {
    nerve: ATTR_MAX,
    streetwise: ATTR_MAX,
    leverage: ATTR_MAX,
    presence: ATTR_MAX,
    grit: ATTR_MAX,
    looks: ATTR_MAX,
    intelligence: ATTR_MAX,
  };
}

export interface PersonaForm {
  name: string;
  appearance: string;
  privateNotes: string;
  attributes: PersonaFormAttributes;
  startingNodeId: string;
  startingVenueId: string;
}

export function defaultPersonaForm(state: WorldState | null): PersonaForm {
  const nodes = state ? Object.values(state.nodes) : [];
  const firstNode = nodes[0];
  const venues = firstNode
    ? publicVenuesInNode(state!, firstNode.id)
    : [];
  return {
    name: '',
    appearance: '',
    privateNotes: '',
    attributes: defaultPersonaAttributes(),
    startingNodeId: firstNode ? String(firstNode.id) : '',
    startingVenueId: venues[0] ? String(venues[0].id) : '',
  };
}

interface Props {
  state: WorldState;
  form: PersonaForm;
  showAttributes: boolean;
  onChange: (patch: Partial<PersonaForm>) => void;
  onCommit: () => void;
  saving: boolean;
  error: string | null;
}

export function StepPersona({
  state,
  form,
  showAttributes,
  onChange,
  onCommit,
  saving,
  error,
}: Props) {
  const nodes = Object.values(state.nodes);
  const venues = form.startingNodeId
    ? publicVenuesInNode(state, form.startingNodeId)
    : [];
  const present = form.startingVenueId
    ? actorsAtVenue(state, form.startingVenueId)
    : [];
  const attrSum = ATTR_KEYS.reduce((s, k) => s + form.attributes[k], 0);
  const isMaxed = ATTR_KEYS.every((k) => form.attributes[k] === ATTR_MAX);

  function blurActiveInput() {
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') {
      active.blur();
    }
  }

  function setAttr(key: PersonaAttrKey, value: number) {
    const next = Math.max(ATTR_MIN, Math.min(ATTR_MAX, value));
    const others = ATTR_KEYS.filter((k) => k !== key).reduce(
      (s, k) => s + form.attributes[k],
      0,
    );
    // Allow lowering even if currently over budget via Max All cheat; enforce budget when raising.
    if (next > form.attributes[key] && others + next > ATTR_BUDGET) return;
    onChange({ attributes: { ...form.attributes, [key]: next } });
  }

  function handleMaxAll() {
    blurActiveInput();
    onChange({ attributes: maxedPersonaAttributes() });
  }

  function handleResetAttrs() {
    blurActiveInput();
    onChange({ attributes: defaultPersonaAttributes() });
  }

  return (
    <section className="space-y-8">
      <header>
        <h2 className="font-display text-2xl text-[var(--accent)]">
          Blank-Slate Persona
        </h2>
        <p className="mt-2 max-w-2xl text-[var(--ink-muted)] leading-relaxed">
          No forced backstory, faction ties, or debts. Pick a public venue and
          drop into a city already humming with NPCs.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        <label className="block space-y-2">
          <span className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            Name
          </span>
          <input
            className="field"
            value={form.name}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="Your name on the street"
          />
        </label>
        <label className="block space-y-2 md:col-span-2">
          <span className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            Appearance / Vibe
          </span>
          <textarea
            className="field min-h-20"
            value={form.appearance}
            onChange={(e) => onChange({ appearance: e.target.value })}
            placeholder="Coat collar up, ink-stained fingers, eyes that tally exits…"
          />
        </label>
        <label className="block space-y-2 md:col-span-2">
          <span className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            Private Notes (optional)
          </span>
          <textarea
            className="field min-h-16"
            value={form.privateNotes}
            onChange={(e) => onChange({ privateNotes: e.target.value })}
            placeholder="Only you can see these."
          />
        </label>
      </div>

      {showAttributes ? (
        <fieldset className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
              Attributes ({attrSum} / {ATTR_BUDGET}
              {attrSum > ATTR_BUDGET ? ' · Cheat' : ''})
            </legend>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={isMaxed ? 'chip chip-active text-xs' : 'chip text-xs'}
                onClick={handleMaxAll}
              >
                Max All (10)
              </button>
              <button
                type="button"
                className="btn-ghost text-xs"
                onClick={handleResetAttrs}
              >
                Reset ({ATTR_DEFAULT})
              </button>
            </div>
          </div>
          {PERSONA_ATTR_META.map(({ key, label }) => {
            const labelId = `persona-attr-${key}`;
            return (
              <div
                key={key}
                className="grid gap-2 sm:grid-cols-[8rem_1fr_2rem] items-center"
              >
                <span id={labelId}>{label}</span>
                <input
                  type="range"
                  aria-labelledby={labelId}
                  min={ATTR_MIN}
                  max={ATTR_MAX}
                  value={form.attributes[key]}
                  onPointerDown={blurActiveInput}
                  onTouchStart={blurActiveInput}
                  onChange={(e) => setAttr(key, Number(e.target.value))}
                />
                <span className="font-mono text-[var(--accent)] tabular-nums">
                  {form.attributes[key]}
                </span>
              </div>
            );
          })}
        </fieldset>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <label className="block space-y-2">
          <span className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            Starting District
          </span>
          <select
            className="field"
            value={form.startingNodeId}
            onChange={(e) => {
              const nodeId = e.target.value;
              const nextVenues = publicVenuesInNode(state, nodeId);
              onChange({
                startingNodeId: nodeId,
                startingVenueId: nextVenues[0]
                  ? String(nextVenues[0].id)
                  : '',
              });
            }}
          >
            {nodes.map((n) => (
              <option key={String(n.id)} value={String(n.id)}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-2">
          <span className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            Public Venue
          </span>
          <select
            className="field"
            value={form.startingVenueId}
            onChange={(e) => onChange({ startingVenueId: e.target.value })}
          >
            {venues.map((v) => (
              <option key={String(v.id)} value={String(v.id)}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="panel-row">
        <h3 className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
          Who&apos;s Here
        </h3>
        {present.length === 0 ? (
          <p className="mt-2 text-[var(--ink-muted)]">
            Quiet for now — the room will fill as the city breathes.
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {present.slice(0, 8).map((a) => (
              <li key={String(a.id)}>
                <span className="text-[var(--ink)]">{a.name}</span>
                <span className="text-[var(--ink-muted)]"> — {a.role}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error ? <p className="text-red-300">{error}</p> : null}

      <button
        type="button"
        className="btn-primary"
        onClick={onCommit}
        disabled={saving || !form.name.trim() || !form.startingVenueId}
      >
        {saving ? 'Saving…' : 'Enter as Blank Slate'}
      </button>
    </section>
  );
}
