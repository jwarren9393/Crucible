import { useEffect, useState } from 'react';
import {
  forgetSyncConfig,
  loadSyncConfig,
  saveSyncConfig,
  syncPull,
  syncPush,
  testSyncConnection,
  type SyncConfig,
} from '../../sync';

export function SyncSettingsSection() {
  const [sync, setSync] = useState<SyncConfig | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setSync(await loadSyncConfig());
      } catch {
        setSync(null);
      }
    })();
  }, []);

  async function handleSaveSync() {
    if (!sync) return;
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      const next = await saveSyncConfig(sync);
      setSync(next);
      setSyncMessage('Sync settings saved locally.');
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleTestSync() {
    if (!sync) return;
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      await saveSyncConfig(sync);
      const result = await testSyncConnection();
      setSyncMessage(
        result.ok
          ? `Connected${result.hasData ? ` · cloud has data (${result.size ?? 0} bytes)` : ' · cloud empty'}.`
          : result.message,
      );
      setSync(await loadSyncConfig());
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleForgetSync() {
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      await forgetSyncConfig();
      setSync(await loadSyncConfig());
      setSyncMessage('Sync credentials cleared on this device.');
    } finally {
      setSyncBusy(false);
    }
  }

  async function handlePush() {
    if (!sync) return;
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      await saveSyncConfig({ ...sync, enabled: true });
      const report = await syncPush();
      if (report.status === 'ok') {
        setSyncMessage(`Pushed ${report.result.worlds} world(s) to the cloud.`);
      } else if (report.status === 'error') {
        setSyncMessage(report.message);
      } else {
        setSyncMessage('Sync is not configured yet.');
      }
      setSync(await loadSyncConfig());
    } finally {
      setSyncBusy(false);
    }
  }

  async function handlePull() {
    if (!sync) return;
    const ok = window.confirm(
      'Pull from Cloud will overwrite all local worlds and non-secret settings with the cloud copy. Secrets stay on this device. Continue?',
    );
    if (!ok) return;
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      await saveSyncConfig({ ...sync, enabled: true });
      const report = await syncPull();
      if (report.status === 'ok') {
        setSyncMessage(
          `Pulled ${report.result.worlds} world(s). Reload the world list to see changes.`,
        );
      } else if (report.status === 'error') {
        setSyncMessage(report.message);
      } else {
        setSyncMessage('Sync is not configured yet.');
      }
      setSync(await loadSyncConfig());
    } finally {
      setSyncBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Cloud sync</p>
        <h2 className="font-display text-2xl text-[var(--accent)] mt-1">
          Manual R2 Push / Pull
        </h2>
        <p className="mt-2 text-sm text-[var(--ink-muted)] leading-relaxed">
          Off by default. Push overwrites the cloud; Pull overwrites local after
          confirmation. Secrets never leave this device. Optional passphrase
          encrypts the payload with AES-256-GCM before upload.
        </p>
      </div>

      {sync ? (
        <div className="space-y-3">
          <label className="text-sm flex items-center gap-2">
            <input
              type="checkbox"
              checked={sync.enabled}
              onChange={(e) =>
                setSync((s) => (s ? { ...s, enabled: e.target.checked } : s))
              }
            />
            Enable sync controls on this device
          </label>
          <label className="block text-sm">
            Sync Worker URL
            <input
              className="field mt-1"
              value={sync.workerUrl}
              onChange={(e) =>
                setSync((s) => (s ? { ...s, workerUrl: e.target.value } : s))
              }
              placeholder="https://crucible-sync.…workers.dev"
              autoComplete="off"
            />
          </label>
          <label className="block text-sm">
            Sync token
            <input
              className="field mt-1"
              type="password"
              value={sync.token}
              onChange={(e) =>
                setSync((s) => (s ? { ...s, token: e.target.value } : s))
              }
              placeholder="SYNC_TOKEN secret"
              autoComplete="off"
            />
          </label>
          <label className="block text-sm">
            Encryption passphrase (optional)
            <input
              className="field mt-1"
              type="password"
              value={sync.passphrase}
              onChange={(e) =>
                setSync((s) =>
                  s ? { ...s, passphrase: e.target.value } : s,
                )
              }
              placeholder="Same on every device"
              autoComplete="off"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={syncBusy}
              onClick={() => void handleSaveSync()}
            >
              Save sync settings
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={syncBusy}
              onClick={() => void handleTestSync()}
            >
              Test connection
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={syncBusy}
              onClick={() => void handleForgetSync()}
            >
              Forget on this device
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary"
              disabled={syncBusy || !sync.enabled}
              onClick={() => void handlePush()}
            >
              Push to Cloud
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={syncBusy || !sync.enabled}
              onClick={() => void handlePull()}
            >
              Pull from Cloud
            </button>
          </div>
          {sync.lastSyncedAt ? (
            <p className="text-xs text-[var(--ink-muted)]">
              Last sync {new Date(sync.lastSyncedAt).toLocaleString()}
              {sync.lastSummary
                ? ` · ${sync.lastSummary.direction} · ${sync.lastSummary.worlds} world(s)`
                : ''}
            </p>
          ) : null}
          {sync.lastError ? (
            <p className="text-sm text-[var(--danger)]">{sync.lastError}</p>
          ) : null}
          {syncMessage ? (
            <p className="text-sm text-[var(--ink-muted)]" role="status">
              {syncMessage}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-[var(--ink-muted)]">Loading sync…</p>
      )}
    </div>
  );
}
