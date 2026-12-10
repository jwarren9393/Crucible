import { actorsAtVenue, publicVenuesInNode } from '../../sim/persona';
import type { WorldState } from '../../sim/types';

const ATTR_KEYS = [
  'nerve',
  'streetwise',
  'leverage',
  'presence',
  'grit',
] as const;

const ATTR_BUDGET = 25;
const ATTR_MIN = 1;
const ATTR_MAX = 10;

export interface PersonaForm {
  name: string;
  appearance: string;
  privateNotes: string;
  attributes: {
    nerve: number;
    streetwise: number;
    leverage: number;
    presence: number;
    grit: number;
  };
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
    attributes: {
      nerve: 5,
      streetwise: 5,
      leverage: 5,
      presence: 5,
      grit: 5,
    },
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

  function setAttr(key: (typeof ATTR_KEYS)[number], value: number) {
    const next = Math.max(ATTR_MIN, Math.min(ATTR_MAX, value));
    const others = ATTR_KEYS.filter((k) => k !== key).reduce(
      (s, k) => s + form.attributes[k],
      0,
    );
    if (others + next > ATTR_BUDGET) return;
    onChange({ attributes: { ...form.attributes, [key]: next } });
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
          <legend className="text-sm uppercase tracking-widest text-[var(--ink-muted)]">
            Attributes ({attrSum} / {ATTR_BUDGET})
          </legend>
          {ATTR_KEYS.map((key) => (
            <label
              key={key}
              className="grid gap-2 sm:grid-cols-[8rem_1fr_2rem] items-center capitalize"
            >
              <span>{key}</span>
              <input
                type="range"
                min={ATTR_MIN}
                max={ATTR_MAX}
                value={form.attributes[key]}
                onChange={(e) => setAttr(key, Number(e.target.value))}
              />
              <span className="font-mono text-[var(--accent)]">
                {form.attributes[key]}
              </span>
            </label>
          ))}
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
