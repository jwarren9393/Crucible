import type { CrucibleDB } from '../db/database';
import { getDb } from '../db/database';
import { getKv, setKv, deleteKv } from '../db/kv';
import {
  normalizeSyncPublic,
  SYNC_CONFIG_KEY,
  SYNC_PASSPHRASE_KEY,
  SYNC_TOKEN_KEY,
  type SyncConfig,
  type SyncPublicConfig,
} from './config';

export async function loadSyncConfig(
  db: CrucibleDB = getDb(),
): Promise<SyncConfig> {
  const publicRaw = await getKv<unknown>(SYNC_CONFIG_KEY, db);
  const pub = normalizeSyncPublic(publicRaw);
  const token = (await getKv<string>(SYNC_TOKEN_KEY, db)) ?? '';
  const passphrase = (await getKv<string>(SYNC_PASSPHRASE_KEY, db)) ?? '';
  return {
    ...pub,
    token: typeof token === 'string' ? token : '',
    passphrase: typeof passphrase === 'string' ? passphrase : '',
  };
}

/** Merge patch into stored config. Token/passphrase go to SECRET_KV_KEYS. */
export async function saveSyncConfig(
  patch: Partial<SyncConfig>,
  db: CrucibleDB = getDb(),
): Promise<SyncConfig> {
  const current = await loadSyncConfig(db);
  const next: SyncConfig = { ...current, ...patch };

  const publicPart: SyncPublicConfig = {
    enabled: next.enabled,
    workerUrl: next.workerUrl,
    lastSyncedAt: next.lastSyncedAt,
    lastError: next.lastError,
    lastSummary: next.lastSummary,
  };
  await setKv(SYNC_CONFIG_KEY, publicPart, db);
  await setKv(SYNC_TOKEN_KEY, next.token, db);
  await setKv(SYNC_PASSPHRASE_KEY, next.passphrase, db);
  return next;
}

/** Remove Worker address / token / passphrase from this device. Cloud untouched. */
export async function forgetSyncConfig(
  db: CrucibleDB = getDb(),
): Promise<void> {
  await deleteKv(SYNC_CONFIG_KEY, db);
  await deleteKv(SYNC_TOKEN_KEY, db);
  await deleteKv(SYNC_PASSPHRASE_KEY, db);
}
