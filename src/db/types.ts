import type {
  Persona,
  SceneResolutionMode,
  WorldScale,
  WorldState,
} from '../sim/types';
import type { ChronicleEvent } from '../sim/types';

/** World save-slot metadata (Dexie `worlds` table). */
export interface WorldMetaRecord {
  id: string;
  name: string;
  packId: string;
  seed: number;
  scale: WorldScale;
  resolutionMode: SceneResolutionMode;
  bakeYears: number;
  hash: string;
  createdAt: number;
  updatedAt: number;
}

/** Full serializable WorldState blob keyed by world id. */
export interface SnapshotRecord {
  worldId: string;
  state: WorldState;
  hash: string;
  updatedAt: number;
}

/** Chronicle slice stored for future search / Companion digest. */
export interface ChronicleRecord {
  worldId: string;
  events: ChronicleEvent[];
  updatedAt: number;
}

/** Per-world settings (resolution mode can be toggled later). */
export interface WorldSettingsRecord {
  worldId: string;
  resolutionMode: SceneResolutionMode;
  updatedAt: number;
}

/** Blank-slate persona bound to a world save slot. */
export interface PersonaRecord {
  worldId: string;
  persona: Persona;
  updatedAt: number;
}

/** Local key-value preferences and secrets (`nanogpt_api_key`, etc.). */
export interface KvRecord {
  key: string;
  value: unknown;
}

/** Keys that must never appear in JSON backup / sync payloads. */
export const SECRET_KV_KEYS = ['nanogpt_api_key', 'sync_token', 'sync_passphrase'] as const;

export type SecretKvKey = (typeof SECRET_KV_KEYS)[number];

export function isSecretKvKey(key: string): boolean {
  return (SECRET_KV_KEYS as readonly string[]).includes(key);
}

/** Versioned backup document (secrets excluded). */
export interface CrucibleBackupV1 {
  format: 'crucible_backup_v1';
  exportedAt: number;
  worlds: Array<{
    meta: WorldMetaRecord;
    snapshot: SnapshotRecord;
    chronicle: ChronicleRecord;
    settings: WorldSettingsRecord;
    persona: PersonaRecord | null;
  }>;
}
