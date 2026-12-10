import type { CrucibleDB } from './database';
import { getDb } from './database';
import { isSecretKvKey } from './types';

export async function getKv<T = unknown>(
  key: string,
  db: CrucibleDB = getDb(),
): Promise<T | undefined> {
  const row = await db.kv.get(key);
  return row?.value as T | undefined;
}

export async function setKv(
  key: string,
  value: unknown,
  db: CrucibleDB = getDb(),
): Promise<void> {
  await db.kv.put({ key, value });
}

export async function deleteKv(
  key: string,
  db: CrucibleDB = getDb(),
): Promise<void> {
  await db.kv.delete(key);
}

/** Non-secret kv entries only — used by backup export. */
export async function listPublicKv(
  db: CrucibleDB = getDb(),
): Promise<Array<{ key: string; value: unknown }>> {
  const rows = await db.kv.toArray();
  return rows.filter((r) => !isSecretKvKey(r.key));
}
