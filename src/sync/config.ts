/**
 * Cloud sync settings. Worker URL / enabled / last-sync meta live in
 * IndexedDB `kv.cloud_sync_config`. Token + passphrase use SECRET_KV_KEYS
 * (`sync_token`, `sync_passphrase`) so backups and sync payloads never include them.
 */

export const SYNC_CONFIG_KEY = 'cloud_sync_config';
export const SYNC_TOKEN_KEY = 'sync_token';
export const SYNC_PASSPHRASE_KEY = 'sync_passphrase';

export type SyncSummary = {
  worlds: number;
  uploaded: boolean;
  direction: 'pull' | 'push';
};

/** Non-secret sync preferences (safe to list via listPublicKv). */
export type SyncPublicConfig = {
  enabled: boolean;
  workerUrl: string;
  lastSyncedAt: number | null;
  lastError: string | null;
  lastSummary: SyncSummary | null;
};

export type SyncConfig = SyncPublicConfig & {
  token: string;
  passphrase: string;
};

export const DEFAULT_SYNC_PUBLIC: SyncPublicConfig = {
  enabled: false,
  workerUrl: '',
  lastSyncedAt: null,
  lastError: null,
  lastSummary: null,
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

function normalizeSummary(raw: unknown): SyncSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const direction = r.direction === 'pull' || r.direction === 'push' ? r.direction : 'push';
  return {
    worlds: count(r.worlds),
    uploaded: r.uploaded === true,
    direction,
  };
}

export function normalizeSyncPublic(raw: unknown): SyncPublicConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SYNC_PUBLIC };
  const r = raw as Record<string, unknown>;
  return {
    enabled: r.enabled === true,
    workerUrl: str(r.workerUrl),
    lastSyncedAt:
      typeof r.lastSyncedAt === 'number' && Number.isFinite(r.lastSyncedAt)
        ? r.lastSyncedAt
        : null,
    lastError: typeof r.lastError === 'string' && r.lastError ? r.lastError : null,
    lastSummary: normalizeSummary(r.lastSummary),
  };
}

export type UrlCheck = { ok: true; url: string } | { ok: false; message: string };

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function normalizeWorkerUrl(input: string): UrlCheck {
  const text = input.trim();
  if (!text) return { ok: false, message: 'Enter the address of your sync Worker.' };
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text)
    ? text
    : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { ok: false, message: 'That does not look like a web address.' };
  }
  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))
  ) {
    return {
      ok: false,
      message:
        'The Worker address must start with https:// (plain http is only allowed for localhost).',
    };
  }
  if (url.username || url.password) {
    return {
      ok: false,
      message: 'Do not put a user name or password in the address.',
    };
  }
  const path = url.pathname.replace(/\/+$/, '');
  return { ok: true, url: `${url.origin}${path}` };
}

export function isSyncReady(config: SyncConfig): boolean {
  return (
    config.enabled &&
    config.token.trim().length > 0 &&
    normalizeWorkerUrl(config.workerUrl).ok
  );
}
