import { useMemo, useState } from 'react';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { Actor, Faction, Persona, Tie, WorldState } from '../../sim/types';
import {
  canSeeNode,
  filterActors,
  type PerspectiveMode,
} from '../../sim/visibility';
import type { DeckEntityRef } from './types';

type PeopleSort = 'name' | 'district' | 'faction' | 'tie';

interface Props {
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  mode: PerspectiveMode;
  onInspect: (ref: DeckEntityRef) => void;
}

export function FactionsPeoplePanel({
  state,
  pack,
  persona,
  mode,
  onInspect,
}: Props) {
  const [section, setSection] = useState<'all' | 'factions' | 'people'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<PeopleSort>('name');
  const ctx = { mode, persona };
  const personaId = persona ? String(persona.actorId) : null;

  const visibleActors = useMemo(
    () =>
      filterActors(state, ctx).filter(
        (a) => !personaId || String(a.id) !== personaId,
      ),
    [state, mode, persona, personaId],
  );

  // Tie strength between persona and each NPC (highest tie either direction).
  const tieStrengthByActor = useMemo(() => {
    const map = new Map<string, number>();
    if (!personaId) return map;
    for (const tie of Object.values(state.ties) as Tie[]) {
      const from = String(tie.fromActorId);
      const to = String(tie.toActorId);
      if (from === personaId) {
        map.set(to, Math.max(map.get(to) ?? 0, tie.strength));
      } else if (to === personaId) {
        map.set(from, Math.max(map.get(from) ?? 0, tie.strength));
      }
    }
    return map;
  }, [state.ties, personaId]);

  const knownFactions = useMemo(() => {
    const all = Object.values(state.factions) as Faction[];
    if (mode === 'loom') return all;
    const knownIds = new Set<string>();
    for (const a of visibleActors) {
      if (a.factionId) knownIds.add(String(a.factionId));
    }
    for (const w of state.publicWire) {
      if (w.spinFactionId) knownIds.add(String(w.spinFactionId));
    }
    for (const f of all) {
      if (f.controlledNodeIds.some((nid) => canSeeNode(state, ctx, nid))) {
        knownIds.add(String(f.id));
      }
    }
    return all.filter((f) => knownIds.has(String(f.id)));
  }, [state, mode, persona, visibleActors]);

  function actorDistrictName(actor: Actor): string {
    if (actor.location.kind === 'at') {
      const nid = String(actor.location.nodeId);
      if (mode === 'loom' || canSeeNode(state, ctx, nid)) {
        return state.nodes[nid]?.name ?? nid;
      }
      return 'Elsewhere';
    }
    return mode === 'loom' ? 'In transit' : 'Unknown';
  }

  const sortedPeople = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = visibleActors.filter((a) => {
      if (!q) return true;
      const factionName = a.factionId
        ? (state.factions[String(a.factionId)]?.name ?? '')
        : '';
      const district = actorDistrictName(a);
      return (
        a.name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        factionName.toLowerCase().includes(q) ||
        district.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'tie') {
        const ta = tieStrengthByActor.get(String(a.id)) ?? 0;
        const tb = tieStrengthByActor.get(String(b.id)) ?? 0;
        if (tb !== ta) return tb - ta;
      } else if (sortBy === 'district') {
        const cmp = actorDistrictName(a).localeCompare(actorDistrictName(b));
        if (cmp !== 0) return cmp;
      } else if (sortBy === 'faction') {
        const fa = a.factionId
          ? (state.factions[String(a.factionId)]?.name ?? 'Independent')
          : 'Independent';
        const fb = b.factionId
          ? (state.factions[String(b.factionId)]?.name ?? 'Independent')
          : 'Independent';
        const cmp = fa.localeCompare(fb);
        if (cmp !== 0) return cmp;
      }
      return a.name.localeCompare(b.name);
    });
  }, [visibleActors, query, sortBy, state, mode, tieStrengthByActor]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Roster view">
          {(
            [
              ['all', 'All'],
              ['factions', `${pack.labels.faction}s (${knownFactions.length})`],
              ['people', `People (${visibleActors.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={
                section === id
                  ? 'chip chip-active py-1 px-2.5 text-xs'
                  : 'chip py-1 px-2.5 text-xs'
              }
              onClick={() => setSection(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Factions Roster */}
      {section === 'all' || section === 'factions' ? (
        <section className="panel-block space-y-2.5">
          <header>
            <p className="eyebrow">{pack.labels.faction}s</p>
            <h2 className="font-display text-xl">
              {mode === 'loom' ? 'All Power Blocs' : 'Known Blocs'}
            </h2>
          </header>

          {knownFactions.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">
              No factions uncovered yet.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-2.5">
              {knownFactions.map((f) => {
                const activeAgendas = f.agendaIds
                  .map((id) => state.agendas[id])
                  .filter((a) => a && a.status === 'active');
                const visibleHoldings =
                  mode === 'loom'
                    ? f.controlledNodeIds
                    : f.controlledNodeIds.filter((nid) =>
                        canSeeNode(state, ctx, nid),
                      );
                return (
                  <div key={String(f.id)} className="panel-row space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        className="font-display text-base text-[var(--accent)] linkish text-left"
                        onClick={() =>
                          onInspect({ kind: 'faction', id: String(f.id) })
                        }
                      >
                        {f.name}
                      </button>
                      <span className="text-xs text-[var(--ink-muted)] shrink-0">
                        {f.controlledNodeIds.length}{' '}
                        {pack.labels.node.toLowerCase()}s
                      </span>
                    </div>

                    {mode === 'loom' ? (
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        <span className="stat-chip">
                          Inf {f.resources.influence}
                        </span>
                        <span className="stat-chip">
                          Mus {f.resources.muscle}
                        </span>
                        <span className="stat-chip">
                          Cap {f.resources.capital}
                        </span>
                      </div>
                    ) : null}

                    {visibleHoldings.length > 0 ? (
                      <div className="flex flex-wrap gap-1 text-xs">
                        {visibleHoldings.map((nid) => (
                          <button
                            key={String(nid)}
                            type="button"
                            className="chip py-0.5 px-2 text-xs"
                            onClick={() =>
                              onInspect({ kind: 'node', id: String(nid) })
                            }
                          >
                            {state.nodes[String(nid)]?.name ?? nid}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {mode === 'loom' && activeAgendas.length > 0 ? (
                      <ul className="space-y-0.5 text-xs text-[var(--ink-muted)]">
                        {activeAgendas.map((a) => (
                          <li key={String(a!.id)}>
                            • {a!.title}
                            {a!.targetNodeId
                              ? ` → ${
                                  state.nodes[String(a!.targetNodeId)]?.name ??
                                  a!.targetNodeId
                                }`
                              : ''}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* People Roster */}
      {section === 'all' || section === 'people' ? (
        <section className="panel-block space-y-3">
          <header className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow">People</p>
              <h2 className="font-display text-xl">
                {mode === 'loom' ? 'City Roster' : 'Known Faces'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                className="field py-1 px-2.5 text-sm w-44 sm:w-52"
                placeholder="Filter name, role, district…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Filter people"
              />
              <select
                className="field py-1 px-2 text-sm w-auto"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as PeopleSort)}
                aria-label="Sort people by"
              >
                <option value="name">Sort: Name</option>
                <option value="district">Sort: District</option>
                <option value="faction">Sort: Faction</option>
                <option value="tie">Sort: Tie Strength</option>
              </select>
            </div>
          </header>

          {sortedPeople.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">
              No matching people found.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {sortedPeople.map((actor) => {
                const aid = String(actor.id);
                const faction = actor.factionId
                  ? state.factions[String(actor.factionId)]
                  : null;
                const tieStrength = tieStrengthByActor.get(aid) ?? 0;
                const district = actorDistrictName(actor);
                return (
                  <li key={aid}>
                    <button
                      type="button"
                      className="chronicle-row flex flex-wrap items-center justify-between gap-2"
                      onClick={() => onInspect({ kind: 'actor', id: aid })}
                    >
                      <div className="min-w-0">
                        <span className="font-display text-base text-[var(--accent)]">
                          {actor.name}
                        </span>
                        <span className="text-xs text-[var(--ink-muted)] ml-2">
                          {actor.role} · {district}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {faction ? (
                          <span className="stat-chip">{faction.name}</span>
                        ) : null}
                        {tieStrength > 0 ? (
                          <span className="stat-chip">Tie {tieStrength}</span>
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
