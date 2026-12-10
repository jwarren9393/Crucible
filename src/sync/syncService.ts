import type { CrucibleDB } from '../db/database';
import { getDb } from '../db/database';
import { normalizeWorkerUrl } from './config';
import { loadSyncConfig, saveSyncConfig } from './configStore';
import { SyncError } from './errors';
import {
  createHttpTransport,
  type SyncTransport,
} from './httpTransport';
import {
  pullFromCloud,
  pushToCloud,
  type SyncResult,
} from './syncEngine';

export type SyncReport =
  | { status: 'dormant' }
  | { status: 'ok'; result: SyncResult }
  | { status: 'error'; message: string };

let running: Promise<SyncReport> | null = null;

export function isSyncRunning(): boolean {
  return running !== null;
}

export function describeSyncError(error: unknown): string {
  if (error instanceof SyncError) return error.message;
  return error instanceof Error
    ? `Sync failed: ${error.message}`
    : 'Sync failed for an unknown reason.';
}

async function withLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks?.request) return task();
  return locks.request('crucible-sync', task);
}

function runManual(
  direction: 'pull' | 'push',
  db: CrucibleDB = getDb(),
  makeTransport: (
    url: string,
    token: string,
  ) => SyncTransport = createHttpTransport,
): Promise<SyncReport> {
  if (running) return running;
  const current = (async (): Promise<SyncReport> => {
    const config = await loadSyncConfig(db);
    const url = normalizeWorkerUrl(config.workerUrl);
    if (!url.ok) return { status: 'dormant' };
    if (!config.token.trim()) return { status: 'dormant' };
    try {
      const fn = direction === 'pull' ? pullFromCloud : pushToCloud;
      const result = await withLock(() =>
        fn(
          {
            passphrase: config.passphrase,
            transport: makeTransport(url.url, config.token),
          },
          db,
        ),
      );
      await saveSyncConfig(
        {
          lastSyncedAt: result.at,
          lastError: null,
          lastSummary: {
            worlds: result.worlds,
            uploaded: direction === 'push',
            direction,
          },
        },
        db,
      );
      return { status: 'ok', result };
    } catch (e) {
      const message = describeSyncError(e);
      await saveSyncConfig({ lastError: message }, db).catch(() => undefined);
      return { status: 'error', message };
    }
  })().finally(() => {
    running = null;
  });
  running = current;
  return current;
}

/** Pull cloud → overwrite local (after UI confirmation). */
export function syncPull(
  db?: CrucibleDB,
  makeTransport?: (url: string, token: string) => SyncTransport,
): Promise<SyncReport> {
  return runManual('pull', db, makeTransport);
}

/** Push local → overwrite cloud. */
export function syncPush(
  db?: CrucibleDB,
  makeTransport?: (url: string, token: string) => SyncTransport,
): Promise<SyncReport> {
  return runManual('push', db, makeTransport);
}

/** Test Worker reachability + token without mutating data. */
export async function testSyncConnection(
  db: CrucibleDB = getDb(),
  makeTransport: (
    url: string,
    token: string,
  ) => SyncTransport = createHttpTransport,
): Promise<{ ok: true; hasData: boolean; size?: number } | { ok: false; message: string }> {
  const config = await loadSyncConfig(db);
  const url = normalizeWorkerUrl(config.workerUrl);
  if (!url.ok) return { ok: false, message: url.message };
  if (!config.token.trim()) {
    return { ok: false, message: 'Enter the sync token first.' };
  }
  try {
    const ping = await makeTransport(url.url, config.token).ping();
    return { ok: true, hasData: ping.hasData, size: ping.size };
  } catch (e) {
    return { ok: false, message: describeSyncError(e) };
  }
}
