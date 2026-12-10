import { useEffect, useState } from 'react';
import type { PassTimeKind } from '../../sim/actions';
import { outboundRoutes, routeTravelCost } from '../../sim/actions/travel';
import type { WorldPack } from '../../sim/pack/packTypes';
import { actorsAtVenue } from '../../sim/persona';
import type { Actor, Persona, WorldState } from '../../sim/types';
import type { DeckEntityRef } from './types';

interface Props {
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  busy: boolean;
  onInspect: (ref: DeckEntityRef) => void;
  onStartScene: (input: { venueId: string; npcActorIds: string[] }) => void;
  onMoveVenue: (venueId: string) => void;
  onTravel: (routeId: string) => void;
  onPassTime: (
    kind: PassTimeKind,
    extra?: { segments?: number; days?: number; untilSegment?: 0 | 1 | 2 | 3 },
  ) => void;
}

export function HereAndNow({
  state,
  pack,
  persona,
  busy,
  onInspect,
  onStartScene,
  onMoveVenue,
  onTravel,
  onPassTime,
}: Props) {
  const personaActor = persona ? state.actors[String(persona.actorId)] : null;
  const at = personaActor?.location.kind === 'at' ? personaActor.location : null;
  const currentNode = at ? state.nodes[String(at.nodeId)] : null;
  const currentVenue = at ? state.venues[String(at.venueId)] : null;

  const [selectedNpcIds, setSelectedNpcIds] = useState<string[]>([]);

  const npcsInRoom: Actor[] = at
    ? actorsAtVenue(state, at.venueId).filter(
        (a) => !persona || String(a.id) !== String(persona.actorId),
      )
    : [];

  // Drop selections if NPCs leave the room or persona moves.
  useEffect(() => {
    const presentSet = new Set(npcsInRoom.map((a) => String(a.id)));
    setSelectedNpcIds((prev) => {
      const filtered = prev.filter((id) => presentSet.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [at?.venueId, state.time.tick]);

  const venuesInDistrict = currentNode
    ? currentNode.venueIds
        .map((vid) => state.venues[String(vid)])
        .filter((v): v is NonNullable<typeof v> => Boolean(v))
    : [];

  const routes = at ? outboundRoutes(state, at.nodeId) : [];

  function toggleNpc(actorId: string) {
    setSelectedNpcIds((prev) =>
      prev.includes(actorId)
        ? prev.filter((id) => id !== actorId)
        : [...prev, actorId],
    );
  }

  return (
    <div className="space-y-3">
      {/* Current Location Header */}
      <section className="panel-block space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="eyebrow">Here &amp; Now</p>
            {currentNode ? (
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <button
                  type="button"
                  className="font-display text-2xl text-[var(--accent)] linkish text-left"
                  onClick={() =>
                    onInspect({ kind: 'node', id: String(currentNode.id) })
                  }
                >
                  {currentNode.name}
                </button>
                {currentVenue ? (
                  <>
                    <span className="text-[var(--ink-muted)]">/</span>
                    <button
                      type="button"
                      className="font-display text-lg text-[var(--ink)] linkish text-left"
                      onClick={() =>
                        onInspect({ kind: 'venue', id: String(currentVenue.id) })
                      }
                    >
                      {currentVenue.name}
                    </button>
                  </>
                ) : null}
              </div>
            ) : (
              <p className="font-display text-lg text-[var(--ink-muted)]">
                {personaActor?.location.kind === 'transit'
                  ? 'In transit between districts'
                  : 'No active location'}
              </p>
            )}
          </div>
          {currentVenue ? (
            <span className="stat-chip">
              {currentVenue.publicAccess ? 'Public' : 'Restricted'}
            </span>
          ) : null}
        </div>

        {currentNode ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
            {pack.labels.pressureDials.map((label, i) => {
              const value = [
                currentNode.dials.d0,
                currentNode.dials.d1,
                currentNode.dials.d2,
                currentNode.dials.d3,
              ][i];
              return (
                <div
                  key={label}
                  className="panel-row px-2.5 py-1.5 flex items-center justify-between gap-1.5"
                >
                  <span className="text-[var(--ink-muted)] truncate" title={label}>
                    {label}
                  </span>
                  <span className="font-semibold text-[var(--ink)]">{value}</span>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* In This Room */}
      <section className="panel-block space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">In This Room</p>
            <h2 className="font-display text-lg">
              {currentVenue ? currentVenue.name : 'Current Venue'}
              <span className="text-sm text-[var(--ink-muted)] font-normal ml-2">
                ({npcsInRoom.length})
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {at && selectedNpcIds.length > 0 ? (
              <button
                type="button"
                className="btn-primary py-1.5 px-3 text-sm"
                disabled={busy}
                onClick={() =>
                  onStartScene({
                    venueId: String(at.venueId),
                    npcActorIds: selectedNpcIds,
                  })
                }
              >
                Start Scene ({selectedNpcIds.length})
              </button>
            ) : at ? (
              <button
                type="button"
                className="btn-secondary py-1.5 px-3 text-sm"
                disabled={busy}
                onClick={() =>
                  onStartScene({
                    venueId: String(at.venueId),
                    npcActorIds: npcsInRoom.length === 1 ? [String(npcsInRoom[0]!.id)] : [],
                  })
                }
              >
                {npcsInRoom.length === 1 ? 'Start Scene' : 'Solo Scene'}
              </button>
            ) : null}
          </div>
        </div>

        {!at ? (
          <p className="text-sm text-[var(--ink-muted)]">
            Arrive at a district venue to meet people and start scenes.
          </p>
        ) : npcsInRoom.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">
            The room is quiet. Move to another venue below or pass time.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {npcsInRoom.map((actor) => {
              const aid = String(actor.id);
              const faction = actor.factionId
                ? state.factions[String(actor.factionId)]
                : null;
              const checked = selectedNpcIds.includes(aid);
              return (
                <li
                  key={aid}
                  className="panel-row py-2 px-2.5 flex items-center justify-between gap-2"
                >
                  <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleNpc(aid)}
                      aria-label={`Select ${actor.name} for group scene`}
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm text-[var(--ink)] truncate">
                        {actor.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                        <span>{actor.role}</span>
                        {faction ? (
                          <span className="stat-chip">{faction.name}</span>
                        ) : null}
                      </div>
                    </div>
                  </label>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      className="btn-ghost py-1 px-2 text-xs"
                      onClick={() => onInspect({ kind: 'actor', id: aid })}
                    >
                      Inspect
                    </button>
                    <button
                      type="button"
                      className="btn-primary py-1 px-2.5 text-xs"
                      disabled={busy}
                      onClick={() =>
                        onStartScene({
                          venueId: String(at.venueId),
                          npcActorIds: [aid],
                        })
                      }
                    >
                      Start Scene
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Venues in District */}
      {venuesInDistrict.length > 0 ? (
        <section className="panel-block space-y-2">
          <p className="eyebrow">Venues in {currentNode?.name ?? 'District'}</p>
          <ul className="space-y-1.5">
            {venuesInDistrict.map((venue) => {
              const vid = String(venue.id);
              const isHere = at && String(at.venueId) === vid;
              const count = actorsAtVenue(state, venue.id).filter(
                (a) => !persona || String(a.id) !== String(persona.actorId),
              ).length;
              return (
                <li
                  key={vid}
                  className={`panel-row py-1.5 px-2.5 flex items-center justify-between gap-2 ${
                    isHere ? 'border-[var(--accent)]' : ''
                  }`}
                >
                  <button
                    type="button"
                    disabled={busy || Boolean(isHere)}
                    onClick={() => onMoveVenue(vid)}
                    className="text-left min-w-0 flex-1 bg-transparent border-0 p-0 cursor-pointer disabled:cursor-default text-inherit font-inherit"
                  >
                    <span className="font-display text-sm text-[var(--ink)]">
                      {venue.name}
                    </span>
                    <span className="text-xs text-[var(--ink-muted)] ml-2">
                      {venue.publicAccess ? 'Public' : 'Restricted'} · {count} here
                    </span>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isHere ? (
                      <span className="stat-chip text-[var(--accent)]">Here</span>
                    ) : (
                      <button
                        type="button"
                        className="btn-secondary py-0.5 px-2 text-xs"
                        disabled={busy}
                        onClick={() => onMoveVenue(vid)}
                      >
                        Go
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-ghost py-0.5 px-2 text-xs"
                      onClick={() => onInspect({ kind: 'venue', id: vid })}
                    >
                      Info
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Compact Travel & Time Bar */}
      <section className="panel-block space-y-3">
        <div>
          <p className="eyebrow mb-1.5">Pass Time</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className="btn-secondary py-1 px-2.5 text-xs"
              disabled={busy}
              onClick={() => onPassTime('segments', { segments: 1 })}
            >
              +1 Seg
            </button>
            <button
              type="button"
              className="btn-secondary py-1 px-2.5 text-xs"
              disabled={busy}
              onClick={() => onPassTime('until_segment', { untilSegment: 2 })}
            >
              {pack.labels.daySegments[2] ?? 'Evening'}
            </button>
            <button
              type="button"
              className="btn-secondary py-1 px-2.5 text-xs"
              disabled={busy}
              onClick={() => onPassTime('rest_until_morning')}
            >
              {pack.labels.daySegments[0] ?? 'Morning'}
            </button>
            <button
              type="button"
              className="btn-secondary py-1 px-2.5 text-xs"
              disabled={busy}
              onClick={() => onPassTime('pass_days', { days: 3 })}
            >
              +3d
            </button>
            <button
              type="button"
              className="btn-secondary py-1 px-2.5 text-xs"
              disabled={busy}
              onClick={() => onPassTime('lay_low', { days: 7 })}
            >
              Lay Low
            </button>
          </div>
        </div>

        <div>
          <p className="eyebrow mb-1.5">Travel Routes</p>
          {!at ? (
            <p className="text-xs text-[var(--ink-muted)]">
              {personaActor?.location.kind === 'transit'
                ? 'Already in transit.'
                : 'No persona location.'}
            </p>
          ) : routes.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              No clear outbound routes.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {routes.map((route) => {
                const cost = routeTravelCost(route);
                const dest =
                  state.nodes[route.toNodeId]?.name ?? route.toNodeId;
                return (
                  <li
                    key={String(route.id)}
                    className="panel-row py-1.5 px-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-sm truncate">{dest}</div>
                      <div className="text-xs text-[var(--ink-muted)]">
                        {route.status} · {cost.segments} seg
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-primary py-1 px-2.5 text-xs shrink-0"
                      disabled={busy || cost.blockaded}
                      onClick={() => onTravel(String(route.id))}
                    >
                      Travel
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
