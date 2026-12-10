import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Settings, Trash2, Upload } from 'lucide-react';
import {
  deleteWorld,
  exportBackup,
  exportBackupJson,
  importBackup,
  listWorlds,
  parseBackupJson,
  type WorldMetaRecord,
} from '../../db';
import { SettingsPanel } from '../settings/SettingsPanel';

function sameWorldIds(a: WorldMetaRecord[], b: WorldMetaRecord[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.id !== b[i]!.id || a[i]!.updatedAt !== b[i]!.updatedAt) {
      return false;
    }
  }
  return true;
}

export function Home() {
  const [worlds, setWorlds] = useState<WorldMetaRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const next = await listWorlds();
    if (!mountedRef.current) return;
    setWorlds((prev) => (sameWorldIds(prev, next) ? prev : next));
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    void refresh();
  }, [refresh]);

  async function handleExport() {
    setError(null);
    try {
      const backup = await exportBackup();
      const json = exportBackupJson(backup);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `crucible-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage(`Exported ${backup.worlds.length} world(s). Secrets excluded.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleImportFile(file: File) {
    setError(null);
    setMessage(null);
    try {
      const text = await file.text();
      const backup = parseBackupJson(text);
      const result = await importBackup(backup, undefined, {
        replaceExisting: true,
      });
      await refresh();
      setMessage(
        `Imported ${result.importedWorldIds.length} world(s). Secrets were not restored.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Delete world “${name}”? This cannot be undone.`)) return;
    await deleteWorld(id);
    await refresh();
  }

  return (
    <div className="min-h-screen">
      <button
        type="button"
        className="settings-fab"
        onClick={() => setSettingsOpen(true)}
        aria-label="Settings"
        title="Settings"
      >
        <Settings size={20} />
        <span className="sr-only">Settings</span>
      </button>

      <div className="relative overflow-hidden">
        <div className="relative mx-auto max-w-5xl px-4 py-16 sm:px-8">
          <p className="text-xs uppercase tracking-[0.25em] text-[var(--ink-muted)]">
            Local-first living world
          </p>
          <h1 className="font-display mt-3 text-5xl sm:text-6xl text-[var(--accent)]">
            Crucible
          </h1>
          <p className="mt-4 max-w-xl text-lg text-[var(--ink-muted)] leading-relaxed">
            Craft a deterministic city, bake its chronicle, and enter as a blank
            slate. Your worlds stay on this device.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/genesis" className="btn-primary">
              New World
            </Link>
            <button type="button" className="btn-secondary" onClick={() => void handleExport()}>
              <Download size={16} /> Export Backup
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={16} /> Import Backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportFile(file);
                e.target.value = '';
              }}
            />
          </div>
          {message ? (
            <p className="mt-4 text-sm text-[var(--accent)]">{message}</p>
          ) : null}
          {error ? <p className="mt-4 text-sm text-red-300">{error}</p> : null}
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-8">
        <h2 className="text-sm uppercase tracking-widest text-[var(--ink-muted)] mb-4">
          Save Slots
        </h2>
        {worlds.length === 0 ? (
          <p className="text-[var(--ink-muted)]">
            No worlds yet. Open the Genesis Studio to forge one.
          </p>
        ) : (
          <ul className="space-y-3">
            {worlds.map((w) => (
              <li
                key={w.id}
                className="panel-row flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <Link
                    to={`/world/${w.id}`}
                    className="font-display text-xl text-[var(--ink)] hover:text-[var(--accent)]"
                  >
                    {w.name}
                  </Link>
                  <p className="text-sm text-[var(--ink-muted)] mt-1">
                    {w.packId} · seed {w.seed} · {w.scale} · {w.bakeYears}y ·{' '}
                    {w.resolutionMode}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link to={`/world/${w.id}`} className="btn-secondary">
                    Open
                  </Link>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => void handleDelete(w.id, w.name)}
                    title="Delete"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <SettingsPanel open={settingsOpen} onClose={handleCloseSettings} />
    </div>
  );
}
