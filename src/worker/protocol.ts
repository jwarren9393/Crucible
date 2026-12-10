import type {
  AutoPauseHit,
  AutoPauseWatch,
  CatalystRequest,
  PassTimeRequest,
  SceneCommitRequest,
  WhisperRequest,
} from '../sim/actions';
import type { CityBrief } from '../sim/cityBrief';
import type { WorldConfig, WorldState } from '../sim/types';
import type { WorldPack } from '../sim/pack/packTypes';

export type { CityBrief };
export type {
  AutoPauseHit,
  AutoPauseWatch,
  CatalystRequest,
  PassTimeRequest,
  SceneCommitRequest,
  WhisperRequest,
};

/** Correlate request/response pairs across the worker boundary. */
export type WorkerMsgId = string;

export type SimWorkerRequest =
  | { type: 'LOAD_PACK'; id: WorkerMsgId; pack: unknown }
  | { type: 'GENESIS'; id: WorkerMsgId; config: WorldConfig }
  | { type: 'LOAD_STATE'; id: WorkerMsgId; state: WorldState }
  | { type: 'BAKE'; id: WorkerMsgId; years: number }
  | { type: 'TICK'; id: WorkerMsgId; segments: number }
  | { type: 'SNAPSHOT'; id: WorkerMsgId }
  | { type: 'GET_CITY_BRIEF'; id: WorkerMsgId }
  | {
      type: 'TRAVEL';
      id: WorkerMsgId;
      actorId: string;
      routeId: string;
    }
  | {
      type: 'MOVE_VENUE';
      id: WorkerMsgId;
      actorId: string;
      venueId: string;
    }
  | {
      type: 'PASS_TIME';
      id: WorkerMsgId;
      request: PassTimeRequest;
    }
  | {
      type: 'WHISPER';
      id: WorkerMsgId;
      request: WhisperRequest;
    }
  | {
      type: 'CATALYST';
      id: WorkerMsgId;
      request: CatalystRequest;
    }
  | {
      type: 'FAST_FORWARD';
      id: WorkerMsgId;
      maxSegments: number;
      watch?: AutoPauseWatch;
    }
  | {
      type: 'APPLY_SCENE_COMMIT';
      id: WorkerMsgId;
      request: SceneCommitRequest;
    };

export type SimWorkerProgress = {
  type: 'BAKE_PROGRESS';
  id: WorkerMsgId;
  year: number;
  line: string;
};

/**
 * SNAPSHOT_RESULT always returns the full serializable WorldState
 * plus a hashWorldState fingerprint — never hash-only for persistence.
 */
export type SimWorkerResponse =
  | { type: 'LOAD_PACK_RESULT'; id: WorkerMsgId; pack: WorldPack }
  | { type: 'GENESIS_RESULT'; id: WorkerMsgId; state: WorldState; hash: string }
  | { type: 'LOAD_STATE_RESULT'; id: WorkerMsgId; state: WorldState; hash: string }
  | { type: 'BAKE_RESULT'; id: WorkerMsgId; state: WorldState; hash: string }
  | { type: 'TICK_RESULT'; id: WorkerMsgId; state: WorldState; hash: string }
  | {
      type: 'SNAPSHOT_RESULT';
      id: WorkerMsgId;
      /** JSON / structured-clone safe world blob for Dexie & tests. */
      state: WorldState;
      /** Fingerprint from hashWorldState(state). */
      hash: string;
    }
  | {
      type: 'CITY_BRIEF_RESULT';
      id: WorkerMsgId;
      brief: CityBrief;
    }
  | {
      type: 'TRAVEL_RESULT';
      id: WorkerMsgId;
      state: WorldState;
      hash: string;
      segmentsAdvanced: number;
      toNodeId: string;
      arriveVenueId: string;
    }
  | {
      type: 'MOVE_VENUE_RESULT';
      id: WorkerMsgId;
      state: WorldState;
      hash: string;
      nodeId: string;
      venueId: string;
    }
  | {
      type: 'PASS_TIME_RESULT';
      id: WorkerMsgId;
      state: WorldState;
      hash: string;
      segmentsAdvanced: number;
    }
  | {
      type: 'WHISPER_RESULT';
      id: WorkerMsgId;
      state: WorldState;
      hash: string;
      eventId: string;
      rumorId: string | null;
    }
  | {
      type: 'CATALYST_RESULT';
      id: WorkerMsgId;
      state: WorldState;
      hash: string;
      eventId: string;
    }
  | {
      type: 'FAST_FORWARD_RESULT';
      id: WorkerMsgId;
      state: WorldState;
      hash: string;
      segmentsAdvanced: number;
      paused: boolean;
      pauseHit: AutoPauseHit | null;
    }
  | {
      type: 'APPLY_SCENE_COMMIT_RESULT';
      id: WorkerMsgId;
      state: WorldState;
      hash: string;
      eventId: string;
      appliedDeltaIds: string[];
    }
  | { type: 'ERROR'; id: WorkerMsgId; message: string };

export type SimWorkerOutbound = SimWorkerResponse | SimWorkerProgress;
