import { useMemo, useState } from 'react';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { Persona, Route, WorldState } from '../../sim/types';
import { canSeeNode, personaNodeId, type PerspectiveMode } from '../../sim/visibility';
import { routeTravelCost } from '../../sim/actions/travel';
import {
  controllingFactionId,
  dialColor,
  factionColor,
  layoutAtlas,
  type AtlasLens,
} from './mapLayout';
import type { DeckEntityRef } from './types';

interface Props {
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  mode: PerspectiveMode;
  lens: AtlasLens;
  onLensChange: (lens: AtlasLens) => void;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onInspect: (ref: DeckEntityRef) => void;
  onTravelRoute?: (routeId: string) => void;
  busy?: boolean;
}

export function LivingAtlas({
  state,
  pack,
  persona,
  mode,
  lens,
  onLensChange,
  selectedNodeId,
  onSelectNode,
  onInspect,
  onTravelRoute,
  busy,
}: Props) {
  const width = 640;
  const height = 480;
  const { points, edges } = useMemo(
    () => layoutAtlas(state, width, height),
    [state],
  );
  const here = personaNodeId(state, persona);
  const factionIds = useMemo(
    () => Object.keys(state.factions).sort(),
    [state.factions],
  );
  const [hoverRoute, setHoverRoute] = useState<string | null>(null);

  const personaAt =
    persona && state.actors[String(persona.actorId)]?.location.kind === 'at'
      ? state.actors[String(persona.actorId)]!.location
      : null;

  return (
    <section className="atlas-shell">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <p className="eyebrow">Living Atlas</p>
          <h2 className="font-display text-2xl">City Graph</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['none', 'Clear'],
              ['faction', 'Faction Control'],
              ['heat', pack.labels.pressureDials[0]],
              ['prosperity', pack.labels.pressureDials[1]],
              ['tension', pack.labels.pressureDials[2]],
              ['stability', pack.labels.pressureDials[3]],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={lens === id ? 'chip chip-active' : 'chip'}
              onClick={() => onLensChange(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <svg
        className="atlas-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="District and route map"
      >
        {edges.map((edge) => {
          const visible =
            mode === 'loom' ||
            canSeeNode(state, { mode, persona }, edge.route.fromNodeId) ||
            canSeeNode(state, { mode, persona }, edge.route.toNodeId);
          if (!visible && mode === 'eye_level') return null;
          const cost = routeTravelCost(edge.route);
          const active = hoverRoute === edge.id || selectedTouches(edge.route, selectedNodeId);
          return (
            <g key={edge.id}>
              <line
                x1={edge.x1}
                y1={edge.y1}
                x2={edge.x2}
                y2={edge.y2}
                className={`atlas-route atlas-route-${edge.route.status}${active ? ' atlas-route-active' : ''}`}
                onMouseEnter={() => setHoverRoute(edge.id)}
                onMouseLeave={() => setHoverRoute(null)}
                onClick={() => onInspect({ kind: 'route', id: edge.id })}
              />
              <title>
                {`${edge.route.status} · ${
                  cost.blockaded ? 'blockaded' : `${cost.segments} segments`
                }`}
              </title>
            </g>
          );
        })}

        {points.map((p) => {
          const visible = canSeeNode(state, { mode, persona }, p.id);
          const fogged = mode === 'eye_level' && !visible;
          const selected = selectedNodeId === p.id;
          const isHere = here && String(here) === p.id;
          const fill = nodeFill(state, p.id, lens, factionIds, fogged);
          return (
            <g
              key={p.id}
              className="atlas-node"
              transform={`translate(${p.x}, ${p.y})`}
              onClick={() => {
                if (fogged) return;
                onSelectNode(p.id);
                onInspect({ kind: 'node', id: p.id });
              }}
            >
              <circle
                r={selected || isHere ? 18 : 14}
                fill={fill}
                className={
                  fogged
                    ? 'atlas-node-fog'
                    : selected
                      ? 'atlas-node-selected'
                      : 'atlas-node-disk'
                }
              />
              {isHere ? (
                <circle r={22} className="atlas-node-here" fill="none" />
              ) : null}
              <text y={32} textAnchor="middle" className="atlas-node-label">
                {fogged ? '???' : p.node.name}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverRoute && state.routes[hoverRoute] ? (
        <RouteHint
          route={state.routes[hoverRoute]!}
          state={state}
          canTravel={Boolean(
            onTravelRoute &&
              personaAt &&
              personaAt.kind === 'at' &&
              (String(state.routes[hoverRoute]!.fromNodeId) ===
                String(personaAt.nodeId) ||
                String(state.routes[hoverRoute]!.toNodeId) ===
                  String(personaAt.nodeId)),
          )}
          onTravel={
            onTravelRoute
              ? () => {
                  const route = state.routes[hoverRoute]!;
                  // Prefer the directed edge leaving the persona's node.
                  if (
                    personaAt &&
                    personaAt.kind === 'at' &&
                    String(route.toNodeId) === String(personaAt.nodeId)
                  ) {
                    const reverse = Object.values(state.routes).find(
                      (r) =>
                        String(r.fromNodeId) === String(personaAt.nodeId) &&
                        String(r.toNodeId) === String(route.fromNodeId),
                    );
                    onTravelRoute(String(reverse?.id ?? route.id));
                  } else {
                    onTravelRoute(hoverRoute);
                  }
                }
              : undefined
          }
          busy={busy}
        />
      ) : (
        <p className="text-sm text-[var(--ink-muted)] mt-2">
          Click a district to drill down. Routes show travel cost and status.
        </p>
      )}
    </section>
  );
}

function selectedTouches(route: Route, selectedNodeId: string | null): boolean {
  if (!selectedNodeId) return false;
  return (
    String(route.fromNodeId) === selectedNodeId ||
    String(route.toNodeId) === selectedNodeId
  );
}

function nodeFill(
  state: WorldState,
  nodeId: string,
  lens: AtlasLens,
  factionIds: string[],
  fogged: boolean,
): string {
  if (fogged) return '#2a241c';
  const node = state.nodes[nodeId];
  if (!node) return '#3d342a';
  if (lens === 'faction') {
    const fid = controllingFactionId(state, nodeId);
    if (!fid) return '#3d342a';
    return factionColor(factionIds.indexOf(fid));
  }
  if (lens === 'heat') return dialColor(node.dials.d0);
  if (lens === 'prosperity') return dialColor(node.dials.d1);
  if (lens === 'tension') return dialColor(node.dials.d2);
  if (lens === 'stability') return dialColor(node.dials.d3, true);
  return '#c4a35a';
}

function RouteHint({
  route,
  state,
  canTravel,
  onTravel,
  busy,
}: {
  route: Route;
  state: WorldState;
  canTravel: boolean;
  onTravel?: () => void;
  busy?: boolean;
}) {
  const cost = routeTravelCost(route);
  const from = state.nodes[route.fromNodeId]?.name ?? route.fromNodeId;
  const to = state.nodes[route.toNodeId]?.name ?? route.toNodeId;
  return (
    <div className="atlas-hint mt-2">
      <div>
        <strong>
          {from} → {to}
        </strong>
        <span className="text-[var(--ink-muted)]">
          {' '}
          · {route.status}
          {cost.blockaded
            ? ' · impassable'
            : ` · ${cost.segments} segment${cost.segments === 1 ? '' : 's'}`}
        </span>
      </div>
      {canTravel && onTravel && !cost.blockaded ? (
        <button
          type="button"
          className="btn-primary"
          disabled={busy}
          onClick={onTravel}
        >
          Travel
        </button>
      ) : null}
    </div>
  );
}
