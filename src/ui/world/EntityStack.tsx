import type { WorldPack } from '../../sim/pack/packTypes';
import type { Persona, WorldState } from '../../sim/types';
import {
  canSeeActor,
  canSeeChronicleEvent,
  canSeeNode,
  canSeeRumor,
  lastKnownActorLocation,
  type PerspectiveMode,
} from '../../sim/visibility';
import type { DeckEntityRef } from './types';

interface Props {
  stack: DeckEntityRef[];
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  mode: PerspectiveMode;
  onPush: (ref: DeckEntityRef) => void;
  onPop: () => void;
  onClear: () => void;
  onSelectNode?: (nodeId: string) => void;
  /** Launch a venue scene with present NPCs (Phase 3). */
  onEnterScene?: (input: { venueId: string; npcActorIds: string[] }) => void;
}

export function EntityStack({
  stack,
  state,
  pack,
  persona,
  mode,
  onPush,
  onPop,
  onClear,
  onSelectNode,
  onEnterScene,
}: Props) {
  if (stack.length === 0) return null;
  const top = stack[stack.length - 1]!;
  const ctx = { mode, persona };

  return (
    <div className="entity-stack" role="dialog" aria-label="Entity inspector">
      <div className="entity-stack-toolbar">
        <button type="button" className="btn-ghost" onClick={onPop} disabled={stack.length === 0}>
          Back
        </button>
        <span className="text-xs uppercase tracking-[0.18em] text-[var(--ink-muted)]">
          Inspect · {stack.length} deep
        </span>
        <button type="button" className="btn-ghost" onClick={onClear}>
          Close
        </button>
      </div>
      <div className="entity-stack-card">
        <EntityCard
          refEntity={top}
          state={state}
          pack={pack}
          mode={mode}
          persona={persona}
          onPush={onPush}
          onSelectNode={onSelectNode}
          onEnterScene={onEnterScene}
          visible={
            top.kind === 'node'
              ? canSeeNode(state, ctx, top.id)
              : top.kind === 'actor'
                ? canSeeActor(state, ctx, top.id)
                : top.kind === 'rumor'
                  ? (() => {
                      const r = state.rumors[top.id];
                      return r ? canSeeRumor(state, ctx, r) : false;
                    })()
                  : top.kind === 'chronicle'
                    ? (() => {
                        const e = state.chronicle.find((c) => String(c.id) === top.id);
                        return e ? canSeeChronicleEvent(state, ctx, e) : false;
                      })()
                    : true
          }
        />
      </div>
    </div>
  );
}

function EntityCard({
  refEntity,
  state,
  pack,
  mode,
  persona,
  onPush,
  onSelectNode,
  onEnterScene,
  visible,
}: {
  refEntity: DeckEntityRef;
  state: WorldState;
  pack: WorldPack;
  mode: PerspectiveMode;
  persona: Persona | null;
  onPush: (ref: DeckEntityRef) => void;
  onSelectNode?: (nodeId: string) => void;
  onEnterScene?: (input: { venueId: string; npcActorIds: string[] }) => void;
  visible: boolean;
}) {
  if (!visible && mode === 'eye_level') {
    return (
      <div>
        <h3 className="font-display text-xl text-[var(--accent)]">Fog of war</h3>
        <p className="text-[var(--ink-muted)] mt-2">
          You have not uncovered this yet. Switch to The Loom for omniscience, or
          gather street rumors.
        </p>
      </div>
    );
  }

  switch (refEntity.kind) {
    case 'node': {
      const node = state.nodes[refEntity.id];
      if (!node) return <Missing />;
      const controller = Object.values(state.factions).find((f) =>
        f.controlledNodeIds.some((id) => String(id) === refEntity.id),
      );
      return (
        <div className="space-y-3">
          <header>
            <p className="eyebrow">{pack.labels.node}</p>
            <h3 className="font-display text-2xl text-[var(--accent)]">{node.name}</h3>
          </header>
          <DialGrid pack={pack} dials={node.dials} />
          {node.tags.length > 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">{node.tags.join(' · ')}</p>
          ) : null}
          {controller ? (
            <button
              type="button"
              className="linkish"
              onClick={() => onPush({ kind: 'faction', id: String(controller.id) })}
            >
              Controlled by {controller.name}
            </button>
          ) : (
            <p className="text-sm text-[var(--ink-muted)]">No clear controller</p>
          )}
          <div>
            <p className="eyebrow mb-2">{pack.labels.venue}s</p>
            <ul className="space-y-1">
              {node.venueIds.map((vid) => {
                const venue = state.venues[String(vid)];
                if (!venue) return null;
                return (
                  <li key={String(vid)}>
                    <button
                      type="button"
                      className="linkish"
                      onClick={() => onPush({ kind: 'venue', id: String(vid) })}
                    >
                      {venue.name}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onSelectNode?.(refEntity.id)}
          >
            Focus on atlas
          </button>
        </div>
      );
    }
    case 'venue': {
      const venue = state.venues[refEntity.id];
      if (!venue) return <Missing />;
      const node = state.nodes[venue.nodeId];
      const present = Object.values(state.actors).filter(
        (a) =>
          a.status === 'active' &&
          a.location.kind === 'at' &&
          String(a.location.venueId) === refEntity.id &&
          a.role !== 'persona',
      );
      return (
        <div className="space-y-3">
          <header>
            <p className="eyebrow">{pack.labels.venue}</p>
            <h3 className="font-display text-2xl text-[var(--accent)]">{venue.name}</h3>
          </header>
          <button
            type="button"
            className="linkish"
            onClick={() => onPush({ kind: 'node', id: String(venue.nodeId) })}
          >
            in {node?.name ?? venue.nodeId}
          </button>
          <p className="text-sm text-[var(--ink-muted)]">
            {venue.publicAccess ? 'Public access' : 'Restricted'} · {venue.archetypeId}
          </p>
          <div>
            <p className="eyebrow mb-2">Present</p>
            {present.length === 0 ? (
              <p className="text-[var(--ink-muted)] text-sm">No one obvious.</p>
            ) : (
              <ul className="space-y-1">
                {present.map((a) => (
                  <li key={String(a.id)}>
                    <button
                      type="button"
                      className="linkish"
                      onClick={() => onPush({ kind: 'actor', id: String(a.id) })}
                    >
                      {a.name}
                      <span className="text-[var(--ink-muted)]"> — {a.role}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {onEnterScene && present.length > 0 ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                onEnterScene({
                  venueId: refEntity.id,
                  npcActorIds: present.map((a) => String(a.id)),
                })
              }
            >
              Enter Scene
            </button>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">
              Enter Scene needs at least one present NPC.
            </p>
          )}
        </div>
      );
    }
    case 'actor': {
      const actor = state.actors[refEntity.id];
      if (!actor) return <Missing />;
      const faction = actor.factionId
        ? state.factions[String(actor.factionId)]
        : null;
      const ties = Object.values(state.ties).filter(
        (t) =>
          String(t.fromActorId) === refEntity.id ||
          String(t.toActorId) === refEntity.id,
      );
      const loc = lastKnownActorLocation(state, { mode, persona }, actor.id);
      const knownRumors = actor.knowledgeRumorIds
        .map((id) => state.rumors[String(id)])
        .filter(Boolean)
        .slice(-5);
      return (
        <div className="space-y-3">
          <header>
            <p className="eyebrow">Dossier</p>
            <h3 className="font-display text-2xl text-[var(--accent)]">{actor.name}</h3>
            <p className="text-[var(--ink-muted)]">{actor.role}</p>
          </header>
          <p className="text-sm">{loc}</p>
          {faction ? (
            <button
              type="button"
              className="linkish"
              onClick={() => onPush({ kind: 'faction', id: String(faction.id) })}
            >
              {faction.name}
            </button>
          ) : (
            <p className="text-sm text-[var(--ink-muted)]">Unaffiliated</p>
          )}
          <div className="grid grid-cols-2 gap-2 text-sm">
            {(
              [
                ['Ambition', actor.personality.ambition],
                ['Loyalty', actor.personality.loyalty],
                ['Ruthlessness', actor.personality.ruthlessness],
                ['Caution', actor.personality.caution],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="panel-row py-2">
                <div className="text-[var(--ink-muted)] text-xs">{label}</div>
                <div>{value}</div>
              </div>
            ))}
          </div>
          {actor.personality.tags.length > 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">
              {actor.personality.tags.join(' · ')}
            </p>
          ) : null}
          {onEnterScene &&
          actor.role !== 'persona' &&
          actor.location.kind === 'at' ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                const venueId = String(actor.location.kind === 'at' ? actor.location.venueId : '');
                const present = Object.values(state.actors).filter(
                  (a) =>
                    a.status === 'active' &&
                    a.location.kind === 'at' &&
                    String(a.location.venueId) === venueId &&
                    a.role !== 'persona',
                );
                onEnterScene({
                  venueId,
                  npcActorIds: present.map((a) => String(a.id)),
                });
              }}
            >
              Enter Scene here
            </button>
          ) : null}
          <div>
            <p className="eyebrow mb-2">Ties</p>
            {ties.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">No recorded ties.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {ties.slice(0, 8).map((t) => {
                  const otherId =
                    String(t.fromActorId) === refEntity.id
                      ? t.toActorId
                      : t.fromActorId;
                  const other = state.actors[String(otherId)];
                  return (
                    <li key={String(t.id)} className="border-l border-[var(--border)] pl-3">
                      <button
                        type="button"
                        className="linkish"
                        onClick={() =>
                          onPush({ kind: 'actor', id: String(otherId) })
                        }
                      >
                        {other?.name ?? otherId}
                      </button>
                      <span className="text-[var(--ink-muted)]">
                        {' '}
                        · {t.kind} {t.strength}
                      </span>
                      <div className="text-[var(--ink-muted)] text-xs mt-0.5">
                        {t.stamp}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {mode === 'loom' && knownRumors.length > 0 ? (
            <div>
              <p className="eyebrow mb-2">Known rumors</p>
              <ul className="space-y-1 text-sm">
                {knownRumors.map((r) =>
                  r ? (
                    <li key={String(r.id)}>
                      <button
                        type="button"
                        className="linkish"
                        onClick={() => onPush({ kind: 'rumor', id: String(r.id) })}
                      >
                        {r.summary.slice(0, 64)}
                      </button>
                    </li>
                  ) : null,
                )}
              </ul>
            </div>
          ) : null}
        </div>
      );
    }
    case 'faction': {
      const faction = state.factions[refEntity.id];
      if (!faction) return <Missing />;
      return (
        <div className="space-y-3">
          <header>
            <p className="eyebrow">{pack.labels.faction}</p>
            <h3 className="font-display text-2xl text-[var(--accent)]">
              {faction.name}
            </h3>
          </header>
          <div className="grid grid-cols-3 gap-2 text-sm">
            {pack.labels.resources.map((label, i) => {
              const key = (['influence', 'muscle', 'capital'] as const)[i]!;
              return (
                <div key={label} className="panel-row py-2">
                  <div className="text-[var(--ink-muted)] text-xs">{label}</div>
                  <div>{faction.resources[key]}</div>
                </div>
              );
            })}
          </div>
          <div>
            <p className="eyebrow mb-2">Controlled</p>
            <ul className="space-y-1">
              {faction.controlledNodeIds.map((nid) => {
                const node = state.nodes[String(nid)];
                return (
                  <li key={String(nid)}>
                    <button
                      type="button"
                      className="linkish"
                      onClick={() => onPush({ kind: 'node', id: String(nid) })}
                    >
                      {node?.name ?? nid}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <p className="eyebrow mb-2">Agendas</p>
            <ul className="space-y-1 text-sm">
              {faction.agendaIds.map((aid) => {
                const agenda = state.agendas[String(aid)];
                if (!agenda) return null;
                return (
                  <li key={String(aid)} className="text-[var(--ink-muted)]">
                    {agenda.title}{' '}
                    <span className="text-[var(--ink)]">({agenda.status})</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      );
    }
    case 'rumor': {
      const rumor = state.rumors[refEntity.id];
      if (!rumor) return <Missing />;
      const node = state.nodes[rumor.currentNodeId];
      return (
        <div className="space-y-3">
          <header>
            <p className="eyebrow">{pack.labels.rumor}</p>
            <h3 className="font-display text-xl text-[var(--accent)]">
              {rumor.summary}
            </h3>
          </header>
          <p className="text-sm text-[var(--ink-muted)]">
            Strength {Math.round(rumor.strength)} · near{' '}
            <button
              type="button"
              className="linkish"
              onClick={() =>
                onPush({ kind: 'node', id: String(rumor.currentNodeId) })
              }
            >
              {node?.name ?? rumor.currentNodeId}
            </button>
          </p>
          {rumor.originEventId ? (
            <button
              type="button"
              className="linkish"
              onClick={() =>
                onPush({ kind: 'chronicle', id: String(rumor.originEventId) })
              }
            >
              Origin event
            </button>
          ) : null}
        </div>
      );
    }
    case 'chronicle': {
      const event = state.chronicle.find((e) => String(e.id) === refEntity.id);
      if (!event) return <Missing />;
      return (
        <div className="space-y-3">
          <header>
            <p className="eyebrow">
              {pack.labels.chronicle} · Day {event.timestamp.day}
            </p>
            <h3 className="font-display text-xl text-[var(--accent)]">
              {event.summary}
            </h3>
          </header>
          <p className="text-sm text-[var(--ink-muted)]">
            {event.eventType} · {event.visibility}
          </p>
          {event.nodeId ? (
            <button
              type="button"
              className="linkish"
              onClick={() => onPush({ kind: 'node', id: String(event.nodeId) })}
            >
              {state.nodes[event.nodeId]?.name ?? event.nodeId}
            </button>
          ) : null}
          <ul className="space-y-1">
            {event.actorIds.map((aid) => (
              <li key={String(aid)}>
                <button
                  type="button"
                  className="linkish"
                  onClick={() => onPush({ kind: 'actor', id: String(aid) })}
                >
                  {state.actors[String(aid)]?.name ?? aid}
                </button>
              </li>
            ))}
          </ul>
          <ul className="space-y-1">
            {event.factionIds.map((fid) => (
              <li key={String(fid)}>
                <button
                  type="button"
                  className="linkish"
                  onClick={() => onPush({ kind: 'faction', id: String(fid) })}
                >
                  {state.factions[String(fid)]?.name ?? fid}
                </button>
              </li>
            ))}
          </ul>
        </div>
      );
    }
    case 'route': {
      const route = state.routes[refEntity.id];
      if (!route) return <Missing />;
      const from = state.nodes[route.fromNodeId];
      const to = state.nodes[route.toNodeId];
      return (
        <div className="space-y-3">
          <header>
            <p className="eyebrow">{pack.labels.route}</p>
            <h3 className="font-display text-xl text-[var(--accent)]">
              {from?.name ?? route.fromNodeId} → {to?.name ?? route.toNodeId}
            </h3>
          </header>
          <p className="text-sm">
            Status <span className="text-[var(--accent)]">{route.status}</span> ·{' '}
            {route.travelSegments} segment baseline
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onPush({ kind: 'node', id: String(route.fromNodeId) })}
            >
              {from?.name}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onPush({ kind: 'node', id: String(route.toNodeId) })}
            >
              {to?.name}
            </button>
          </div>
        </div>
      );
    }
    default:
      return <Missing />;
  }
}

function DialGrid({
  pack,
  dials,
}: {
  pack: WorldPack;
  dials: WorldState['nodes'][string]['dials'];
}) {
  const values = [dials.d0, dials.d1, dials.d2, dials.d3];
  return (
    <div className="grid grid-cols-2 gap-2 text-sm">
      {pack.labels.pressureDials.map((label, i) => (
        <div key={label} className="panel-row py-2">
          <div className="text-[var(--ink-muted)] text-xs">{label}</div>
          <div>{values[i]}</div>
        </div>
      ))}
    </div>
  );
}

function Missing() {
  return <p className="text-[var(--ink-muted)]">Entity no longer in the world.</p>;
}
