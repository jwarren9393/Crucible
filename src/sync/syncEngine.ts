import type { CrucibleDB } from '../db/database';
import { getDb } from '../db/database';
import { decodeRemote, encodeRemote } from './envelope';
import { SyncError } from './errors';
import type { SyncTransport } from './httpTransport';
import {
  applySyncPayload,
  countWorlds,
  readSyncPayload,
} from './snapshot';

export type SyncResult = {
  at: number;
  worlds: number;
  direction: 'pull' | 'push';
};

/**
 * Pull: download cloud snapshot → overwrite local worlds + public settings.
 * Secrets and local sync credentials are preserved.
 */
export async function pullFromCloud(
  options: {
    passphrase: string;
    transport: SyncTransport;
    now?: () => number;
  },
  db: CrucibleDB = getDb(),
): Promise<SyncResult> {
  const { passphrase, transport } = options;
  const now = options.now ?? Date.now;

  const remote = await transport.pull();
  if (!remote) {
    throw new SyncError(
      'empty',
      'The cloud is empty — there is nothing to pull. Push from a device first.',
    );
  }

  const incoming = await decodeRemote(remote.body, passphrase);
  await applySyncPayload(incoming, db);

  return {
    at: now(),
    worlds: countWorlds(incoming),
    direction: 'pull',
  };
}

/**
 * Push: read local snapshot → overwrite cloud. ETag conflict → retry.
 */
export async function pushToCloud(
  options: {
    passphrase: string;
    transport: SyncTransport;
    now?: () => number;
    maxAttempts?: number;
  },
  db: CrucibleDB = getDb(),
): Promise<SyncResult> {
  const { passphrase, transport } = options;
  const now = options.now ?? Date.now;
  const maxAttempts = options.maxAttempts ?? 4;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const local = await readSyncPayload(db);
    const remote = await transport.pull();
    const etag = remote?.etag ?? null;

    const pushed = await transport.push(
      await encodeRemote(local, passphrase),
      etag,
    );
    if (pushed.ok) {
      return {
        at: now(),
        worlds: countWorlds(local),
        direction: 'push',
      };
    }
    // conflict — retry with fresh etag
  }

  throw new SyncError(
    'conflict',
    'Another device kept changing the cloud data while pushing. Try again in a moment.',
  );
}
