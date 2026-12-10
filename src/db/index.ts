import './patchIdb';

export { CrucibleDB, DB_NAME, getDb, openTestDb, closeTestDb } from './database';
export {
  SECRET_KV_KEYS,
  isSecretKvKey,
  type CrucibleBackupV1,
  type WorldMetaRecord,
  type SnapshotRecord,
  type ChronicleRecord,
  type WorldSettingsRecord,
  type PersonaRecord,
  type KvRecord,
} from './types';
export {
  saveWorld,
  listWorlds,
  getWorldMeta,
  loadWorldState,
  loadPersona,
  deleteWorld,
  updateResolutionMode,
  type SaveWorldInput,
} from './worlds';
export {
  exportBackup,
  exportBackupJson,
  parseBackupJson,
  importBackup,
  type ImportBackupResult,
} from './backup';
export { getKv, setKv, deleteKv, listPublicKv } from './kv';
