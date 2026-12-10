import { useEffect, useState } from 'react';
import type { WhisperKind } from '../../sim/actions';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { WorldState } from '../../sim/types';
import { getKv, setKv } from '../../db/kv';

interface Props {
  worldId: string;
  state: WorldState;
  pack: WorldPack;
  busy: boolean;
  onWhisper: (input: {
    kind: WhisperKind;
    summary: string;
    nodeId: string;
    factionId?: string;
  }) => void;
}

const notesKey = (worldId: string) => `companion_notes:${worldId}`;

export function QuickLoomNotes({
  worldId,
  state,
  pack,
  busy,
  onWhisper,
}: Props) {
  const nodes = Object.values(state.nodes);
  const [notes, setNotes] = useState('');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [whisperKind, setWhisperKind] = useState<WhisperKind>('rumor');
  const [whisperText, setWhisperText] = useState('');
  const [whisperNode, setWhisperNode] = useState(String(nodes[0]?.id ?? ''));
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await getKv<{ text: string; updatedAt: number }>(
        notesKey(worldId),
      );
      if (cancelled || !stored) return;
      setNotes(stored.text ?? '');
      setSavedAt(stored.updatedAt ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [worldId]);

  async function saveNotes() {
    const updatedAt = Date.now();
    await setKv(notesKey(worldId), { text: notes, updatedAt });
    setSavedAt(updatedAt);
    setStatus('Notes saved on this device.');
  }

  function fireWhisper() {
    const summary = whisperText.trim();
    if (!summary || !whisperNode) return;
    onWhisper({
      kind: whisperKind,
      summary,
      nodeId: whisperNode,
    });
    setWhisperText('');
    setStatus('Whisper planted — push to cloud when ready.');
  }

  return (
    <section className="companion-panel space-y-4">
      <header>
        <p className="eyebrow">Quick Loom</p>
        <h2 className="font-display text-xl text-[var(--accent)]">
          Notes & nudges
        </h2>
        <p className="text-sm text-[var(--ink-muted)] mt-1">
          Scratch Architect notes locally, or plant a lightweight{' '}
          {pack.labels.rumor} seed while away from the laptop.
        </p>
      </header>

      <div className="space-y-2">
        <label className="block text-sm">
          Personal notes
          <textarea
            className="field mt-1 min-h-[7rem]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Reminders, scene ideas, open threads…"
          />
        </label>
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" className="btn-secondary" onClick={() => void saveNotes()}>
            Save notes
          </button>
          {savedAt ? (
            <span className="text-xs text-[var(--ink-muted)]">
              Saved {new Date(savedAt).toLocaleString()}
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-2 border-t border-[var(--border)] pt-4">
        <p className="eyebrow">Plant a whisper</p>
        <div className="flex flex-wrap gap-2">
          {(['rumor', 'impulse'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={whisperKind === k ? 'chip chip-active' : 'chip'}
              onClick={() => setWhisperKind(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <label className="block text-sm">
          District
          <select
            className="field mt-1"
            value={whisperNode}
            onChange={(e) => setWhisperNode(e.target.value)}
          >
            {nodes.map((n) => (
              <option key={String(n.id)} value={String(n.id)}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
        <textarea
          className="field min-h-[4.5rem]"
          value={whisperText}
          onChange={(e) => setWhisperText(e.target.value)}
          placeholder="What takes root while you're out?"
        />
        <button
          type="button"
          className="btn-primary"
          disabled={busy || !whisperText.trim()}
          onClick={fireWhisper}
        >
          Plant seed
        </button>
      </div>

      {status ? (
        <p className="text-sm text-[var(--ink-muted)]" role="status">
          {status}
        </p>
      ) : null}
    </section>
  );
}
