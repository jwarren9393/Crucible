/**
 * Simulation Web Worker entry.
 * Message handling is exported as `handleSimWorkerMessage` for Vitest.
 */
import {
  applySceneCommit,
  dropCatalyst,
  fastForward,
  passTime,
  plantWhisper,
  travelAlongRoute,
  moveToVenue,
} from '../sim/actions';
import { bakeHistory } from '../sim/bake';
import { buildCityBrief } from '../sim/cityBrief';
import { runGenesis } from '../sim/genesis/genesis';
import { cloneWorldState, hashWorldState } from '../sim/hashState';
import { loadPack } from '../sim/pack/loadPack';
import type { WorldPack } from '../sim/pack/packTypes';
import { tickSegments } from '../sim/tick';
import type { WorldState } from '../sim/types';
import type { SimWorkerOutbound, SimWorkerRequest } from './protocol';

let cachedPack: WorldPack | null = null;
let world: WorldState | null = null;

function requireWorldError(id: string): SimWorkerOutbound {
  return { type: 'ERROR', id, message: 'No world loaded — run GENESIS first' };
}

function requirePackError(id: string): SimWorkerOutbound {
  return { type: 'ERROR', id, message: 'No pack loaded — run LOAD_PACK first' };
}

function withHash(
  type:
    | 'GENESIS_RESULT'
    | 'LOAD_STATE_RESULT'
    | 'BAKE_RESULT'
    | 'TICK_RESULT'
    | 'SNAPSHOT_RESULT',
  id: string,
  state: WorldState,
): SimWorkerOutbound {
  const cloned = cloneWorldState(state);
  return {
    type,
    id,
    state: cloned,
    hash: hashWorldState(cloned),
  };
}

function stateHash(state: WorldState): { state: WorldState; hash: string } {
  const cloned = cloneWorldState(state);
  return { state: cloned, hash: hashWorldState(cloned) };
}

/** Pure request → response(s) for tests and the worker loop. */
export function handleSimWorkerMessage(
  msg: SimWorkerRequest,
): SimWorkerOutbound[] {
  try {
    switch (msg.type) {
      case 'LOAD_PACK': {
        cachedPack = loadPack(msg.pack);
        return [{ type: 'LOAD_PACK_RESULT', id: msg.id, pack: cachedPack }];
      }
      case 'GENESIS': {
        if (!cachedPack) return [requirePackError(msg.id)];
        if (String(cachedPack.id) !== String(msg.config.packId)) {
          return [
            {
              type: 'ERROR',
              id: msg.id,
              message: `Pack id mismatch: loaded ${cachedPack.id}, config ${msg.config.packId}`,
            },
          ];
        }
        world = runGenesis(cachedPack, msg.config);
        return [withHash('GENESIS_RESULT', msg.id, world)];
      }
      case 'LOAD_STATE': {
        world = cloneWorldState(msg.state);
        return [withHash('LOAD_STATE_RESULT', msg.id, world)];
      }
      case 'TICK': {
        if (!cachedPack) return [requirePackError(msg.id)];
        if (!world) return [requireWorldError(msg.id)];
        tickSegments(world, cachedPack, msg.segments);
        return [withHash('TICK_RESULT', msg.id, world)];
      }
      case 'BAKE': {
        if (!cachedPack) return [requirePackError(msg.id)];
        if (!world) return [requireWorldError(msg.id)];
        const out: SimWorkerOutbound[] = [];
        bakeHistory(world, cachedPack, {
          years: msg.years,
          onProgress: (p) => {
            out.push({
              type: 'BAKE_PROGRESS',
              id: msg.id,
              year: p.year,
              line: p.line,
            });
          },
        });
        out.push(withHash('BAKE_RESULT', msg.id, world));
        return out;
      }
      case 'SNAPSHOT': {
        if (!world) return [requireWorldError(msg.id)];
        return [withHash('SNAPSHOT_RESULT', msg.id, world)];
      }
      case 'GET_CITY_BRIEF': {
        if (!world) return [requireWorldError(msg.id)];
        return [
          {
            type: 'CITY_BRIEF_RESULT',
            id: msg.id,
            brief: buildCityBrief(world),
          },
        ];
      }
      case 'TRAVEL': {
        if (!cachedPack) return [requirePackError(msg.id)];
        if (!world) return [requireWorldError(msg.id)];
        const travel = travelAlongRoute(
          world,
          cachedPack,
          msg.actorId,
          msg.routeId,
        );
        const { state, hash } = stateHash(world);
        return [
          {
            type: 'TRAVEL_RESULT',
            id: msg.id,
            state,
            hash,
            segmentsAdvanced: travel.segmentsAdvanced,
            toNodeId: String(travel.toNodeId),
            arriveVenueId: String(travel.arriveVenueId),
          },
        ];
      }
      case 'MOVE_VENUE': {
        if (!world) return [requireWorldError(msg.id)];
        const moved = moveToVenue(world, msg.actorId, msg.venueId);
        const { state, hash } = stateHash(world);
        return [
          {
            type: 'MOVE_VENUE_RESULT',
            id: msg.id,
            state,
            hash,
            nodeId: String(moved.nodeId),
            venueId: String(moved.venueId),
          },
        ];
      }
      case 'PASS_TIME': {
        if (!cachedPack) return [requirePackError(msg.id)];
        if (!world) return [requireWorldError(msg.id)];
        const result = passTime(world, cachedPack, msg.request);
        const { state, hash } = stateHash(world);
        return [
          {
            type: 'PASS_TIME_RESULT',
            id: msg.id,
            state,
            hash,
            segmentsAdvanced: result.segmentsAdvanced,
          },
        ];
      }
      case 'WHISPER': {
        if (!cachedPack) return [requirePackError(msg.id)];
        if (!world) return [requireWorldError(msg.id)];
        const result = plantWhisper(world, cachedPack, msg.request);
        const { state, hash } = stateHash(world);
        return [
          {
            type: 'WHISPER_RESULT',
            id: msg.id,
            state,
            hash,
            eventId: result.eventId,
            rumorId: result.rumorId,
          },
        ];
      }
      case 'CATALYST': {
        if (!cachedPack) return [requirePackError(msg.id)];
        if (!world) return [requireWorldError(msg.id)];
        const result = dropCatalyst(world, cachedPack, msg.request);
        const { state, hash } = stateHash(world);
        return [
          {
            type: 'CATALYST_RESULT',
            id: msg.id,
            state,
            hash,
            eventId: result.eventId,
          },
        ];
      }
      case 'FAST_FORWARD': {
        if (!cachedPack) return [requirePackError(msg.id)];
        if (!world) return [requireWorldError(msg.id)];
        const result = fastForward(world, cachedPack, {
          maxSegments: msg.maxSegments,
          watch: msg.watch,
        });
        const { state, hash } = stateHash(world);
        return [
          {
            type: 'FAST_FORWARD_RESULT',
            id: msg.id,
            state,
            hash,
            segmentsAdvanced: result.segmentsAdvanced,
            paused: result.paused,
            pauseHit: result.pauseHit,
          },
        ];
      }
      case 'APPLY_SCENE_COMMIT': {
        if (!world) return [requireWorldError(msg.id)];
        const result = applySceneCommit(world, msg.request);
        const { state, hash } = stateHash(world);
        return [
          {
            type: 'APPLY_SCENE_COMMIT_RESULT',
            id: msg.id,
            state,
            hash,
            eventId: result.eventId,
            appliedDeltaIds: result.appliedDeltaIds,
          },
        ];
      }
      default: {
        const _exhaustive: never = msg;
        return [
          {
            type: 'ERROR',
            id: 'unknown',
            message: `Unknown message: ${JSON.stringify(_exhaustive)}`,
          },
        ];
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return [{ type: 'ERROR', id: msg.id, message }];
  }
}

export function __setWorldForTests(state: WorldState | null): void {
  world = state;
}

export function __getPackForTests(): WorldPack | null {
  return cachedPack;
}

export function __resetWorkerForTests(): void {
  cachedPack = null;
  world = null;
}

/**
 * Only wire the message loop inside a real Dedicated Worker.
 * `window.postMessage` also exists on the main thread — if we bind
 * `onmessage` there (because simClient imports this module for inline
 * Vitest transport), every posted message re-enters the handler and
 * `postMessage`s again → Brave 100% CPU / multi-GB RAM on Home.
 *
 * Dedicated workers expose `importScripts`; Window does not.
 */
type WorkerWire = typeof globalThis & {
  importScripts: (...urls: string[]) => void;
  onmessage: ((ev: MessageEvent<SimWorkerRequest>) => void) | null;
  postMessage: (msg: SimWorkerOutbound) => void;
};

function isDedicatedWorkerScope(scope: typeof globalThis): scope is WorkerWire {
  return (
    typeof (scope as { importScripts?: unknown }).importScripts === 'function' &&
    typeof scope.postMessage === 'function'
  );
}

if (isDedicatedWorkerScope(globalThis)) {
  const workerScope = globalThis;
  workerScope.onmessage = (event: MessageEvent<SimWorkerRequest>) => {
    for (const out of handleSimWorkerMessage(event.data)) {
      workerScope.postMessage(out);
    }
  };
}
