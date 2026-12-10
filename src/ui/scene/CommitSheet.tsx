import type { SceneCommitDelta } from '../../sim/actions/sceneCommit';

interface Props {
  open: boolean;
  deltas: SceneCommitDelta[];
  chronicleSummary: string;
  busy?: boolean;
  error?: string | null;
  onChangeDelta: (id: string, patch: Partial<SceneCommitDelta>) => void;
  onChronicleSummaryChange: (value: string) => void;
  onApply: () => void;
  onCancel: () => void;
}

export function CommitSheet({
  open,
  deltas,
  chronicleSummary,
  busy,
  error,
  onChangeDelta,
  onChronicleSummaryChange,
  onApply,
  onCancel,
}: Props) {
  if (!open) return null;

  const acceptedCount = deltas.filter((d) => d.accepted !== false).length;

  return (
    <div className="commit-sheet" role="dialog" aria-label="Review scene commit">
      <div className="commit-sheet-panel">
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Review before apply</p>
            <h2 className="font-display text-2xl text-[var(--accent)]">
              Commit to World
            </h2>
            <p className="text-sm text-[var(--ink-muted)] mt-1">
              Check, edit, or reject deltas. Nothing writes until you apply.
            </p>
          </div>
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        </header>

        <label className="block text-sm mb-4">
          Chronicle summary
          <textarea
            className="field mt-1 min-h-[4.5rem]"
            value={chronicleSummary}
            onChange={(e) => onChronicleSummaryChange(e.target.value)}
          />
        </label>

        <ul className="space-y-3 max-h-[50vh] overflow-y-auto mb-4">
          {deltas.length === 0 ? (
            <li className="text-sm text-[var(--ink-muted)]">
              No structured deltas proposed — chronicle summary alone will be written.
            </li>
          ) : (
            deltas.map((d) => (
              <li key={d.id} className="panel-row space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={d.accepted !== false}
                      onChange={(e) =>
                        onChangeDelta(d.id, { accepted: e.target.checked })
                      }
                    />
                    <span className="uppercase tracking-[0.14em] text-xs text-[var(--ink-muted)]">
                      {d.kind}
                    </span>
                  </label>
                </div>
                <textarea
                  className="field min-h-[3rem]"
                  value={d.summary}
                  onChange={(e) => onChangeDelta(d.id, { summary: e.target.value })}
                />
                {d.kind === 'tie' ? (
                  <input
                    className="field"
                    value={d.stamp}
                    onChange={(e) =>
                      onChangeDelta(d.id, { stamp: e.target.value } as Partial<SceneCommitDelta>)
                    }
                    placeholder="Causal stamp"
                  />
                ) : null}
              </li>
            ))
          )}
        </ul>

        {error ? (
          <p className="text-sm text-[var(--danger)] mb-3" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-primary"
            disabled={busy || (acceptedCount === 0 && !chronicleSummary.trim())}
            onClick={onApply}
          >
            {busy ? 'Applying…' : `Apply ${acceptedCount} delta(s)`}
          </button>
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
            Reject all
          </button>
        </div>
      </div>
    </div>
  );
}
