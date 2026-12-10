import type { CrucibleDB } from './database';
import { getDb } from './database';
import type { CrucibleBackupV1, WorldMetaRecord } from './types';
import { isSecretKvKey } from './types';
import { saveWorld } from './worlds';

function assertBackupShape(raw: unknown): asserts raw is CrucibleBackupV1 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup must be a JSON object');
  }
  const doc = raw as Record<string, unknown>;
  if (doc.format !== 'crucible_backup_v1') {
    throw new Error(`Unsupported backup format: ${String(doc.format)}`);
  }
  if (!Array.isArray(doc.worlds)) {
    throw new Error('Backup missing worlds array');
  }
  for (const entry of doc.worlds) {
    if (!entry || typeof entry !== 'object') {
      throw new Error('Invalid world entry in backup');
    }
    const e = entry as Record<string, unknown>;
    if (!e.meta || !e.snapshot || !e.chronicle || !e.settings) {
      throw new Error('World entry missing required tables (meta/snapshot/chronicle/settings)');
    }
    const snap = e.snapshot as Record<string, unknown>;
    if (!snap.state || typeof snap.state !== 'object') {
      throw new Error('Snapshot missing WorldState');
    }
    const state = snap.state as Record<string, unknown>;
    if (!state.id || !state.config || !state.nodes || !state.factions) {
      throw new Error('WorldState failed structural validation');
    }
  }
}

/** Strip any accidental secret kv keys from an unknown backup payload. */
function scrubSecrets(doc: CrucibleBackupV1): CrucibleBackupV1 {
  // Backups intentionally omit kv; scrub nested bags if a future format adds them.
  const asRecord = doc as CrucibleBackupV1 & { kv?: Array<{ key: string }> };
  if (Array.isArray(asRecord.kv)) {
    asRecord.kv = asRecord.kv.filter((row) => !isSecretKvKey(row.key));
  }
  return doc;
}

export async function exportBackup(
  db: CrucibleDB = getDb(),
): Promise<CrucibleBackupV1> {
  const metas = await db.worlds.toArray();
  const worlds: CrucibleBackupV1['worlds'] = [];

  for (const meta of metas) {
    const snapshot = await db.snapshots.get(meta.id);
    const chronicle = await db.chronicles.get(meta.id);
    const settings = await db.settings.get(meta.id);
    const persona = (await db.personas.get(meta.id)) ?? null;
    if (!snapshot || !chronicle || !settings) {
      throw new Error(`Incomplete save slot for world ${meta.id}`);
    }
    worlds.push({ meta, snapshot, chronicle, settings, persona });
  }

  return scrubSecrets({
    format: 'crucible_backup_v1',
    exportedAt: Date.now(),
    worlds,
  });
}

export function exportBackupJson(backup: CrucibleBackupV1): string {
  return JSON.stringify(backup, null, 2);
}

export function parseBackupJson(json: string): CrucibleBackupV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Backup JSON is not valid JSON');
  }
  assertBackupShape(parsed);
  return scrubSecrets(parsed);
}

export interface ImportBackupResult {
  importedWorldIds: string[];
  skippedSecrets: boolean;
}

/**
 * Restore worlds from a validated backup.
 * Never writes secret kv keys even if present in a malformed payload.
 */
export async function importBackup(
  backup: CrucibleBackupV1,
  db: CrucibleDB = getDb(),
  options: { replaceExisting?: boolean } = {},
): Promise<ImportBackupResult> {
  const doc = scrubSecrets(backup);
  const importedWorldIds: string[] = [];

  for (const entry of doc.worlds) {
    const worldId = entry.meta.id;
    const existing = await db.worlds.get(worldId);
    if (existing && !options.replaceExisting) {
      throw new Error(`World already exists: ${worldId} (${entry.meta.name})`);
    }

    await saveWorld(
      {
        state: entry.snapshot.state,
        hash: entry.snapshot.hash,
        persona: entry.persona?.persona ?? null,
      },
      db,
    );

    // Preserve original timestamps from backup meta when present
    const meta: WorldMetaRecord = {
      ...entry.meta,
      updatedAt: Date.now(),
    };
    await db.worlds.put(meta);
    importedWorldIds.push(worldId);
  }

  return { importedWorldIds, skippedSecrets: true };
}
