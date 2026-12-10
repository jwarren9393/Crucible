import { useMemo, useState } from 'react';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { ChronicleEvent, Persona, WorldState } from '../../sim/types';
import { filterChronicle, type PerspectiveMode } from '../../sim/visibility';
import { ChroniclerPanel } from '../scene/ChroniclerPanel';
import type { DeckEntityRef } from './types';

type ChronicleFilter = 'all' | 'scenes' | 'faction' | 'wire' | 'rumors';

const PAGE_SIZE = 30;

interface Props {
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  mode: PerspectiveMode;
  onInspect: (ref: DeckEntityRef) => void;
}

const FACTION_EVENT_TYPES = new Set([
  'faction_clash',
  'agenda_completed',
  'betrayal',
  'catalyst',
]);

const SCENE_EVENT_TYPES = new Set(['scene', 'persona_travel']);

export function ChroniclePanel({
  state,
  pack,
  persona,
  mode,
  onInspect,
}: Props) {
  const [filter, setFilter] = useState<ChronicleFilter>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [chroniclerOpen, setChroniclerOpen] = useState(false);

  const wireEventIds = useMemo(
    () => new Set(state.publicWire.map((w) => String(w.eventId))),
    [state.publicWire],
  );

  const personaId = persona ? String(persona.actorId) : null;

  const filtered = useMemo(() => {
    const visible = filterChronicle(state, { mode, persona });
    const newestFirst = visible
      .slice()
      .sort((a, b) => b.timestamp.tick - a.timestamp.tick);

    return newestFirst.filter((e: ChronicleEvent) => {
      if (filter === 'all') return true;
      if (filter === 'scenes') {
        return (
          SCENE_EVENT_TYPES.has(e.eventType) ||
          (personaId !== null &&
            e.actorIds.some((id) => String(id) === personaId))
        );
      }
      if (filter === 'faction') {
        return (
          FACTION_EVENT_TYPES.has(e.eventType) || e.factionIds.length > 0
        );
      }
      if (filter === 'wire') {
        return e.visibility === 'public' || wireEventIds.has(String(e.id));
      }
      if (filter === 'rumors') {
        return (
          e.visibility === 'street' ||
          e.eventType === 'whisper' ||
          e.eventType === 'rumor'
        );
      }
      return true;
    });
  }, [state, mode, persona, filter, personaId, wireEventIds]);

  const shown = filtered.slice(0, limit);
  const remaining = Math.max(0, filtered.length - shown.length);

  function selectFilter(next: ChronicleFilter) {
    setFilter(next);
    setLimit(PAGE_SIZE);
  }

  return (
    <div className="space-y-3">
      {/* Collapsible On-Demand Chronicler Bar */}
      <section className="panel-block">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">On-Demand Chronicler</p>
            <p className="text-xs text-[var(--ink-muted)]">
              Front-Page News, Street Digest, and Private Journal from live truth
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary py-1 px-3 text-xs"
            onClick={() => setChroniclerOpen((o) => !o)}
          >
            {chroniclerOpen ? 'Hide Chronicler' : 'Open Chronicler'}
          </button>
        </div>
        {chroniclerOpen ? (
          <div className="mt-3 pt-3 border-t border-[var(--border)]">
            <ChroniclerPanel state={state} pack={pack} />
          </div>
        ) : null}
      </section>

      {/* Chronicle & Wire Log */}
      <section className="panel-block space-y-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">{pack.labels.chronicle}</p>
            <h2 className="font-display text-xl">
              {mode === 'loom' ? 'Full Ledger' : 'What You Know'}
              <span className="text-sm text-[var(--ink-muted)] font-normal ml-2">
                ({filtered.length})
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chronicle filters">
            {(
              [
                ['all', 'All'],
                ['scenes', 'My Scenes'],
                ['faction', 'Faction Drama'],
                ['wire', 'Public Wire'],
                ['rumors', 'Rumors'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={
                  filter === id
                    ? 'chip chip-active py-1 px-2.5 text-xs'
                    : 'chip py-1 px-2.5 text-xs'
                }
                onClick={() => selectFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        <ul className="chronicle-list">
          {shown.length === 0 ? (
            <li className="text-[var(--ink-muted)] text-sm">
              No entries match this filter.
            </li>
          ) : (
            shown.map((e) => (
              <li key={String(e.id)}>
                <button
                  type="button"
                  className="chronicle-row"
                  onClick={() =>
                    onInspect({ kind: 'chronicle', id: String(e.id) })
                  }
                >
                  <span className="chronicle-meta">
                    Day {e.timestamp.day} ·{' '}
                    {pack.labels.daySegments[e.timestamp.segment]} ·{' '}
                    {e.eventType.replace(/_/g, ' ')} · {e.visibility}
                  </span>
                  <span className="block">{e.summary}</span>
                </button>
              </li>
            ))
          )}
        </ul>

        {remaining > 0 ? (
          <div className="pt-1">
            <button
              type="button"
              className="btn-secondary w-full justify-center py-1.5 text-sm"
              onClick={() => setLimit((n) => n + PAGE_SIZE)}
            >
              Load More ({remaining} remaining)
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
