import { useMemo, useState } from 'react';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { Persona, WorldState } from '../../sim/types';
import {
  filterActors,
  lastKnownActorLocation,
  type PerspectiveMode,
} from '../../sim/visibility';

interface Props {
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  mode: PerspectiveMode;
}

type Tab = 'actors' | 'factions';

export function PocketDossiers({ state, pack, persona, mode }: Props) {
  const [tab, setTab] = useState<Tab>('actors');
  const [query, setQuery] = useState('');
  const [selectedActorId, setSelectedActorId] = useState<string | null>(null);
  const [selectedFactionId, setSelectedFactionId] = useState<string | null>(
    null,
  );

  const ctx = { mode, persona };
  const q = query.trim().toLowerCase();

  const actors = useMemo(() => {
    return filterActors(state, ctx)
      .filter((a) => a.status !== 'dead')
      .filter(
        (a) =>
          !q ||
          a.name.toLowerCase().includes(q) ||
          a.role.toLowerCase().includes(q) ||
          a.personality.tags.some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state, mode, persona, q]);

  const factions = useMemo(() => {
    return Object.values(state.factions)
      .filter(
        (f) =>
          !q ||
          f.name.toLowerCase().includes(q) ||
          f.templateId.toLowerCase().includes(q),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state, q]);

  const selectedActor = selectedActorId
    ? state.actors[selectedActorId]
    : undefined;
  const selectedFaction = selectedFactionId
    ? state.factions[selectedFactionId]
    : undefined;

  const actorTies = selectedActor
    ? Object.values(state.ties).filter(
        (t) =>
          String(t.fromActorId) === String(selectedActor.id) ||
          String(t.toActorId) === String(selectedActor.id),
      )
    : [];

  return (
    <section className="companion-panel space-y-3">
      <header>
        <p className="eyebrow">Pocket Dossiers</p>
        <h2 className="font-display text-xl text-[var(--accent)]">
          {pack.labels.actor}s & {pack.labels.faction}s
        </h2>
      </header>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={tab === 'actors' ? 'chip chip-active' : 'chip'}
          onClick={() => setTab('actors')}
        >
          People
        </button>
        <button
          type="button"
          className={tab === 'factions' ? 'chip chip-active' : 'chip'}
          onClick={() => setTab('factions')}
        >
          Factions
        </button>
      </div>

      <input
        className="field"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter…"
        aria-label="Filter dossiers"
      />

      {tab === 'actors' ? (
        <div className="space-y-2">
          <ul className="companion-list">
            {actors.slice(0, 60).map((a) => (
              <li key={String(a.id)}>
                <button
                  type="button"
                  className={
                    selectedActorId === String(a.id)
                      ? 'companion-list-btn active'
                      : 'companion-list-btn'
                  }
                  onClick={() => setSelectedActorId(String(a.id))}
                >
                  <span className="font-medium">{a.name}</span>
                  <span className="text-[var(--ink-muted)] text-sm">
                    {a.role}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {selectedActor ? (
            <article className="dossier-detail space-y-2">
              <h3 className="font-display text-lg">{selectedActor.name}</h3>
              <p className="text-sm text-[var(--ink-muted)]">
                {selectedActor.role}
                {selectedActor.factionId
                  ? ` · ${state.factions[String(selectedActor.factionId)]?.name ?? 'faction'}`
                  : ' · unaffiliated'}
              </p>
              <p className="text-sm">
                <span className="eyebrow">Location</span>
                <br />
                {lastKnownActorLocation(state, ctx, selectedActor.id) ??
                  'Unknown'}
              </p>
              {selectedActor.personality.tags.length > 0 ? (
                <p className="text-sm">
                  <span className="eyebrow">Tags</span>
                  <br />
                  {selectedActor.personality.tags.join(' · ')}
                </p>
              ) : null}
              {actorTies.length > 0 ? (
                <div>
                  <p className="eyebrow">Ties</p>
                  <ul className="text-sm space-y-1 mt-1">
                    {actorTies.slice(0, 12).map((t) => {
                      const otherId =
                        String(t.fromActorId) === String(selectedActor.id)
                          ? t.toActorId
                          : t.fromActorId;
                      const other = state.actors[String(otherId)];
                      return (
                        <li key={String(t.id)}>
                          {t.kind} → {other?.name ?? otherId} ({t.strength})
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </article>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2">
          <ul className="companion-list">
            {factions.map((f) => (
              <li key={String(f.id)}>
                <button
                  type="button"
                  className={
                    selectedFactionId === String(f.id)
                      ? 'companion-list-btn active'
                      : 'companion-list-btn'
                  }
                  onClick={() => setSelectedFactionId(String(f.id))}
                >
                  <span className="font-medium">{f.name}</span>
                  <span className="text-[var(--ink-muted)] text-sm">
                    I{f.resources.influence} M{f.resources.muscle} C
                    {f.resources.capital}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {selectedFaction ? (
            <article className="dossier-detail space-y-2">
              <h3 className="font-display text-lg">{selectedFaction.name}</h3>
              <p className="text-sm text-[var(--ink-muted)]">
                Template: {selectedFaction.templateId}
              </p>
              <p className="text-sm">
                Influence {selectedFaction.resources.influence} · Muscle{' '}
                {selectedFaction.resources.muscle} · Capital{' '}
                {selectedFaction.resources.capital}
              </p>
              <p className="text-sm">
                Controlled districts:{' '}
                {selectedFaction.controlledNodeIds
                  .map((id) => state.nodes[String(id)]?.name ?? id)
                  .join(', ') || 'none'}
              </p>
              <p className="text-sm">
                Agendas: {selectedFaction.agendaIds.length}
              </p>
            </article>
          ) : null}
        </div>
      )}
    </section>
  );
}
