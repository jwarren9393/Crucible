import type { CrucibleDB } from '../db/database';
import { getDb } from '../db/database';
import { isSecretKvKey } from '../db/types';
import type {
  ChronicleRecord,
  PersonaRecord,
  SnapshotRecord,
  WorldMetaRecord,
  WorldSettingsRecord,
} from '../db/types';
import { SyncError } from './errors';

/** Protocol id for the R2 sync file (plain JSON before optional encryption). */
export const SYNC_FORMAT_ID = 'crucible_sync_v1' as const;

export type SyncWorldEntry = {
  meta: WorldMetaRecord;
  snapshot: SnapshotRecord;
  chronicle: ChronicleRecord;
  settings: WorldSettingsRecord;
  persona: PersonaRecord | null;
};

/**
 * Wire format stored in R2.
 * Secrets (`SECRET_KV_KEYS`) are never included.
 */
export type CrucibleSyncV1 = {
  format: typeof SYNC_FORMAT_ID;
  exportedAt: number;
  worlds: SyncWorldEntry[];
  /** Non-secret kv preferences only. */
  settings: Array<{ key: string; value: unknown }>;
};

export function emptySyncPayload(): CrucibleSyncV1 {
  return {
    format: SYNC_FORMAT_ID,
    exportedAt: Date.now(),
    worlds: [],
    settings: [],
  };
}

export function countWorlds(payload: CrucibleSyncV1): number {
  return payload.worlds.length;
}

/** Read local worlds + public kv into a sync payload (secrets stripped). */
export async function readSyncPayload(
  db: CrucibleDB = getDb(),
): Promise<CrucibleSyncV1> {
  const metas = await db.worlds.toArray();
  const worlds: SyncWorldEntry[] = [];

  for (const meta of metas) {
    const snapshot = await db.snapshots.get(meta.id);
    const chronicle = await db.chronicles.get(meta.id);
    const settings = await db.settings.get(meta.id);
    const persona = (await db.personas.get(meta.id)) ?? null;
    if (!snapshot || !chronicle || !settings) {
      throw new SyncError(
        'server',
        `Incomplete save slot for world ${meta.id} — cannot push.`,
      );
    }
    worlds.push({ meta, snapshot, chronicle, settings, persona });
  }

  const kvRows = await db.kv.toArray();
  const settingsKv = kvRows
    .filter((r) => !isSecretKvKey(r.key) && r.key !== 'cloud_sync_config')
    .map((r) => ({ key: r.key, value: r.value }));

  return scrubSecrets({
    format: SYNC_FORMAT_ID,
    exportedAt: Date.now(),
    worlds,
    settings: settingsKv,
  });
}

/** Drop any accidental secret keys from a payload. */
export function scrubSecrets(doc: CrucibleSyncV1): CrucibleSyncV1 {
  return {
    ...doc,
    settings: (doc.settings ?? []).filter((row) => !isSecretKvKey(row.key)),
  };
}

function assertWorldEntry(entry: unknown, index: number): SyncWorldEntry {
  if (!entry || typeof entry !== 'object') {
    throw new SyncError('bad-remote', `World entry ${index} is invalid.`);
  }
  const e = entry as Record<string, unknown>;
  if (!e.meta || !e.snapshot || !e.chronicle || !e.settings) {
    throw new SyncError(
      'bad-remote',
      `World entry ${index} is missing meta/snapshot/chronicle/settings.`,
    );
  }
  const snap = e.snapshot as Record<string, unknown>;
  if (!snap.state || typeof snap.state !== 'object') {
    throw new SyncError('bad-remote', `World entry ${index} snapshot has no state.`);
  }
  const state = snap.state as Record<string, unknown>;
  if (!state.id || !state.config || !state.nodes || !state.factions) {
    throw new SyncError(
      'bad-remote',
      `World entry ${index} WorldState failed structural validation.`,
    );
  }
  return entry as SyncWorldEntry;
}

/**
 * Validate untrusted cloud JSON into a sync payload.
 * Always strips SECRET_KV_KEYS.
 */
export function sanitizeSyncPayload(raw: unknown): CrucibleSyncV1 {
  if (!raw || typeof raw !== 'object') {
    throw new SyncError(
      'bad-remote',
      'The data in the cloud is not a Crucible sync snapshot.',
    );
  }
  const map = raw as Record<string, unknown>;
  if (map.format !== SYNC_FORMAT_ID) {
    throw new SyncError(
      'bad-remote',
      map.format == null
        ? 'The data in the cloud is not a Crucible sync snapshot.'
        : `The cloud data uses an unknown format (“${String(map.format)}”).`,
    );
  }
  if (!Array.isArray(map.worlds)) {
    throw new SyncError('bad-remote', 'Cloud sync payload is missing worlds.');
  }

  const worlds = map.worlds.map((entry, i) => assertWorldEntry(entry, i));

  const settings: Array<{ key: string; value: unknown }> = [];
  if (Array.isArray(map.settings)) {
    for (const row of map.settings) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      if (typeof r.key !== 'string' || !r.key) continue;
      if (isSecretKvKey(r.key)) continue;
      if (r.key === 'cloud_sync_config') continue;
      settings.push({ key: r.key, value: r.value });
    }
  }

  const exportedAt =
    typeof map.exportedAt === 'number' && Number.isFinite(map.exportedAt)
      ? map.exportedAt
      : Date.now();

  return scrubSecrets({
    format: SYNC_FORMAT_ID,
    exportedAt,
    worlds,
    settings,
  });
}

/**
 * Overwrite local worlds + public settings with the cloud payload.
 * Never touches SECRET_KV_KEYS or local `cloud_sync_config`.
 */
export async function applySyncPayload(
  payload: CrucibleSyncV1,
  db: CrucibleDB = getDb(),
): Promise<{ worldIds: string[] }> {
  const doc = scrubSecrets(payload);
  const incomingIds = new Set(doc.worlds.map((w) => w.meta.id));

  await db.transaction(
    'rw',
    [db.worlds, db.snapshots, db.chronicles, db.settings, db.personas, db.kv],
    async () => {
      const existing = await db.worlds.toArray();
      for (const meta of existing) {
        if (!incomingIds.has(meta.id)) {
          await db.worlds.delete(meta.id);
          await db.snapshots.delete(meta.id);
          await db.chronicles.delete(meta.id);
          await db.settings.delete(meta.id);
          await db.personas.delete(meta.id);
        }
      }

      for (const entry of doc.worlds) {
        const now = Date.now();
        const meta: WorldMetaRecord = {
          ...entry.meta,
          updatedAt: now,
        };
        await db.worlds.put(meta);
        await db.snapshots.put({
          ...entry.snapshot,
          worldId: meta.id,
          updatedAt: now,
        });
        await db.chronicles.put({
          ...entry.chronicle,
          worldId: meta.id,
          updatedAt: now,
        });
        await db.settings.put({
          ...entry.settings,
          worldId: meta.id,
          updatedAt: now,
        });
        if (entry.persona) {
          await db.personas.put({
            ...entry.persona,
            worldId: meta.id,
            updatedAt: now,
          });
        } else {
          await db.personas.delete(meta.id);
        }
      }

      // Replace public preference keys present in payload; never touch secrets.
      const publicKeys = new Set(doc.settings.map((s) => s.key));
      const kvRows = await db.kv.toArray();
      for (const row of kvRows) {
        if (isSecretKvKey(row.key)) continue;
        if (row.key === 'cloud_sync_config') continue;
        if (!publicKeys.has(row.key)) {
          // Only clear known preference keys we manage — leave unknown alone.
          if (
            row.key === 'nanogpt_model' ||
            row.key === 'nanogpt_sampling' ||
            row.key.startsWith('companion_notes')
          ) {
            await db.kv.delete(row.key);
          }
        }
      }
      for (const row of doc.settings) {
        if (isSecretKvKey(row.key)) continue;
        await db.kv.put({ key: row.key, value: row.value });
      }
    },
  );

  return { worldIds: [...incomingIds] };
}
