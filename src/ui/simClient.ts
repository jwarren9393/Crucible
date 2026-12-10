import type {
  AutoPauseWatch,
  CatalystRequest,
  PassTimeRequest,
  SceneCommitRequest,
  WhisperRequest,
} from '../sim/actions';
import type { CityBrief } from '../sim/cityBrief';
import type { WorldPack } from '../sim/pack/packTypes';
import type { WorldConfig, WorldState } from '../sim/types';
import type {
  AutoPauseHit,
  SimWorkerOutbound,
  SimWorkerProgress,
  SimWorkerRequest,
  SimWorkerResponse,
  WorkerMsgId,
} from '../worker/protocol';
import { handleSimWorkerMessage } from '../worker/simWorker';

export type BakeProgressHandler = (progress: {
  year: number;
  line: string;
}) => void;

export interface SimTransport {
  postMessage(msg: SimWorkerRequest): void;
  subscribe(handler: (msg: SimWorkerOutbound) => void): () => void;
  terminate?: () => void;
}

let msgSeq = 0;

function nextMsgId(): WorkerMsgId {
  msgSeq += 1;
  return `msg_${msgSeq}_${Date.now()}`;
}

/** Real dedicated worker (browser / Vite). */
export function createWorkerTransport(): SimTransport {
  const worker = new Worker(
    new URL('../worker/simWorker.ts', import.meta.url),
    { type: 'module' },
  );
  const handlers = new Set<(msg: SimWorkerOutbound) => void>();

  worker.onmessage = (event: MessageEvent<SimWorkerOutbound>) => {
    for (const h of handlers) h(event.data);
  };

  return {
    postMessage(msg) {
      worker.postMessage(msg);
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    terminate() {
      worker.terminate();
      handlers.clear();
    },
  };
}

/**
 * In-process transport for Vitest — drives `handleSimWorkerMessage` without a Worker.
 * Progress + results are delivered asynchronously so callers mirror real worker timing.
 */
export function createInlineTransport(): SimTransport {
  const handlers = new Set<(msg: SimWorkerOutbound) => void>();

  return {
    postMessage(msg) {
      queueMicrotask(() => {
        const outs = handleSimWorkerMessage(msg);
        for (const out of outs) {
          for (const h of handlers) h(out);
        }
      });
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
  };
}

type Pending = {
  resolve: (value: SimWorkerResponse) => void;
  reject: (err: Error) => void;
  onProgress?: BakeProgressHandler;
};

/** Main-thread proxy around the simulation worker protocol. */
export class SimClient {
  private readonly pending = new Map<WorkerMsgId, Pending>();
  private readonly unsubscribe: () => void;

  constructor(private readonly transport: SimTransport) {
    this.unsubscribe = transport.subscribe((msg) => this.onOutbound(msg));
  }

  static createDefault(): SimClient {
    return new SimClient(createWorkerTransport());
  }

  static createInline(): SimClient {
    return new SimClient(createInlineTransport());
  }

  dispose(): void {
    this.unsubscribe();
    this.transport.terminate?.();
    for (const [, p] of this.pending) {
      p.reject(new Error('SimClient disposed'));
    }
    this.pending.clear();
  }

  private onOutbound(msg: SimWorkerOutbound): void {
    if (msg.type === 'BAKE_PROGRESS') {
      const p = this.pending.get(msg.id);
      p?.onProgress?.({ year: msg.year, line: msg.line });
      return;
    }

    const pending = this.pending.get(msg.id);
    if (!pending) return;
    this.pending.delete(msg.id);

    if (msg.type === 'ERROR') {
      pending.reject(new Error(msg.message));
      return;
    }
    pending.resolve(msg);
  }

  private request<T extends SimWorkerResponse>(
    build: (id: WorkerMsgId) => SimWorkerRequest,
    onProgress?: BakeProgressHandler,
  ): Promise<T> {
    const id = nextMsgId();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (v) => resolve(v as T),
        reject,
        onProgress,
      });
      try {
        this.transport.postMessage(build(id));
      } catch (err) {
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  async loadPack(pack: unknown): Promise<WorldPack> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'LOAD_PACK_RESULT' }>>(
      (id) => ({ type: 'LOAD_PACK', id, pack }),
    );
    return res.pack;
  }

  async genesis(config: WorldConfig): Promise<{ state: WorldState; hash: string }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'GENESIS_RESULT' }>>(
      (id) => ({ type: 'GENESIS', id, config }),
    );
    return { state: res.state, hash: res.hash };
  }

  async loadState(state: WorldState): Promise<{ state: WorldState; hash: string }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'LOAD_STATE_RESULT' }>>(
      (id) => ({ type: 'LOAD_STATE', id, state }),
    );
    return { state: res.state, hash: res.hash };
  }

  async bake(
    years: number,
    onProgress?: BakeProgressHandler,
  ): Promise<{ state: WorldState; hash: string }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'BAKE_RESULT' }>>(
      (id) => ({ type: 'BAKE', id, years }),
      onProgress,
    );
    return { state: res.state, hash: res.hash };
  }

  async tick(segments: number): Promise<{ state: WorldState; hash: string }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'TICK_RESULT' }>>(
      (id) => ({ type: 'TICK', id, segments }),
    );
    return { state: res.state, hash: res.hash };
  }

  async snapshot(): Promise<{ state: WorldState; hash: string }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'SNAPSHOT_RESULT' }>>(
      (id) => ({ type: 'SNAPSHOT', id }),
    );
    return { state: res.state, hash: res.hash };
  }

  async getCityBrief(): Promise<CityBrief> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'CITY_BRIEF_RESULT' }>>(
      (id) => ({ type: 'GET_CITY_BRIEF', id }),
    );
    return res.brief;
  }

  async travel(
    actorId: string,
    routeId: string,
  ): Promise<{
    state: WorldState;
    hash: string;
    segmentsAdvanced: number;
    toNodeId: string;
    arriveVenueId: string;
  }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'TRAVEL_RESULT' }>>(
      (id) => ({ type: 'TRAVEL', id, actorId, routeId }),
    );
    return {
      state: res.state,
      hash: res.hash,
      segmentsAdvanced: res.segmentsAdvanced,
      toNodeId: res.toNodeId,
      arriveVenueId: res.arriveVenueId,
    };
  }

  async moveVenue(
    actorId: string,
    venueId: string,
  ): Promise<{
    state: WorldState;
    hash: string;
    nodeId: string;
    venueId: string;
  }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'MOVE_VENUE_RESULT' }>>(
      (id) => ({ type: 'MOVE_VENUE', id, actorId, venueId }),
    );
    return {
      state: res.state,
      hash: res.hash,
      nodeId: res.nodeId,
      venueId: res.venueId,
    };
  }

  async passTime(request: PassTimeRequest): Promise<{
    state: WorldState;
    hash: string;
    segmentsAdvanced: number;
  }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'PASS_TIME_RESULT' }>>(
      (id) => ({ type: 'PASS_TIME', id, request }),
    );
    return {
      state: res.state,
      hash: res.hash,
      segmentsAdvanced: res.segmentsAdvanced,
    };
  }

  async whisper(request: WhisperRequest): Promise<{
    state: WorldState;
    hash: string;
    eventId: string;
    rumorId: string | null;
  }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'WHISPER_RESULT' }>>(
      (id) => ({ type: 'WHISPER', id, request }),
    );
    return {
      state: res.state,
      hash: res.hash,
      eventId: res.eventId,
      rumorId: res.rumorId,
    };
  }

  async catalyst(request: CatalystRequest): Promise<{
    state: WorldState;
    hash: string;
    eventId: string;
  }> {
    const res = await this.request<Extract<SimWorkerResponse, { type: 'CATALYST_RESULT' }>>(
      (id) => ({ type: 'CATALYST', id, request }),
    );
    return {
      state: res.state,
      hash: res.hash,
      eventId: res.eventId,
    };
  }

  async fastForward(
    maxSegments: number,
    watch?: AutoPauseWatch,
  ): Promise<{
    state: WorldState;
    hash: string;
    segmentsAdvanced: number;
    paused: boolean;
    pauseHit: AutoPauseHit | null;
  }> {
    const res = await this.request<
      Extract<SimWorkerResponse, { type: 'FAST_FORWARD_RESULT' }>
    >((id) => ({ type: 'FAST_FORWARD', id, maxSegments, watch }));
    return {
      state: res.state,
      hash: res.hash,
      segmentsAdvanced: res.segmentsAdvanced,
      paused: res.paused,
      pauseHit: res.pauseHit,
    };
  }

  async applySceneCommit(request: SceneCommitRequest): Promise<{
    state: WorldState;
    hash: string;
    eventId: string;
    appliedDeltaIds: string[];
  }> {
    const res = await this.request<
      Extract<SimWorkerResponse, { type: 'APPLY_SCENE_COMMIT_RESULT' }>
    >((id) => ({ type: 'APPLY_SCENE_COMMIT', id, request }));
    return {
      state: res.state,
      hash: res.hash,
      eventId: res.eventId,
      appliedDeltaIds: res.appliedDeltaIds,
    };
  }
}

export type { CityBrief, SimWorkerProgress, AutoPauseHit, AutoPauseWatch };
