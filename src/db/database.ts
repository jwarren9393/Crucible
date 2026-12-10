import './patchIdb';
import Dexie, { type EntityTable } from 'dexie';
import type {
  ChronicleRecord,
  KvRecord,
  PersonaRecord,
  SnapshotRecord,
  WorldMetaRecord,
  WorldSettingsRecord,
} from './types';

export const DB_NAME = 'crucible_pwa';

export class CrucibleDB extends Dexie {
  worlds!: EntityTable<WorldMetaRecord, 'id'>;
  snapshots!: EntityTable<SnapshotRecord, 'worldId'>;
  chronicles!: EntityTable<ChronicleRecord, 'worldId'>;
  settings!: EntityTable<WorldSettingsRecord, 'worldId'>;
  personas!: EntityTable<PersonaRecord, 'worldId'>;
  kv!: EntityTable<KvRecord, 'key'>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores({
      worlds: 'id, name, updatedAt, packId',
      snapshots: 'worldId, updatedAt',
      chronicles: 'worldId, updatedAt',
      settings: 'worldId, updatedAt',
      personas: 'worldId, updatedAt',
      kv: 'key',
    });
  }
}

let singleton: CrucibleDB | null = null;

/** Shared app DB. Tests should call `openTestDb()` / `closeTestDb()` instead. */
export function getDb(): CrucibleDB {
  if (!singleton) {
    singleton = new CrucibleDB();
  }
  return singleton;
}

/** Isolated DB for Vitest (unique name per call). */
export function openTestDb(name?: string): CrucibleDB {
  const db = new CrucibleDB(name ?? `crucible_test_${Date.now()}_${Math.random()}`);
  return db;
}

export async function closeTestDb(db: CrucibleDB): Promise<void> {
  db.close();
  await Dexie.delete(db.name);
}
