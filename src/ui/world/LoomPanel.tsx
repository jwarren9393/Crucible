import { useState } from 'react';
import type {
  AutoPauseTriggerKind,
  CatalystKind,
  WhisperKind,
} from '../../sim/actions';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { WorldState } from '../../sim/types';

interface Props {
  state: WorldState;
  pack: WorldPack;
  busy: boolean;
  lastPause: string | null;
  onWhisper: (input: {
    kind: WhisperKind;
    summary: string;
    nodeId: string;
    factionId?: string;
  }) => void;
  onCatalyst: (input: {
    kind: CatalystKind;
    summary: string;
    nodeId: string;
    factionId?: string;
  }) => void;
  onFastForward: (input: {
    maxSegments: number;
    triggers: AutoPauseTriggerKind[];
  }) => void;
}

export function LoomPanel({
  state,
  pack,
  busy,
  lastPause,
  onWhisper,
  onCatalyst,
  onFastForward,
}: Props) {
  const nodes = Object.values(state.nodes);
  const factions = Object.values(state.factions);
  const [whisperKind, setWhisperKind] = useState<WhisperKind>('rumor');
  const [whisperText, setWhisperText] = useState('');
  const [whisperNode, setWhisperNode] = useState(String(nodes[0]?.id ?? ''));
  const [whisperFaction, setWhisperFaction] = useState('');
  const [catalystKind, setCatalystKind] = useState<CatalystKind>('raid');
  const [catalystText, setCatalystText] = useState('');
  const [catalystNode, setCatalystNode] = useState(String(nodes[0]?.id ?? ''));
  const [ffSegments, setFfSegments] = useState(28);
  const [triggers, setTriggers] = useState<AutoPauseTriggerKind[]>([
    'major_conflict',
    'heat_threshold',
    'faction_collapse',
  ]);

  function toggleTrigger(kind: AutoPauseTriggerKind) {
    setTriggers((prev) =>
      prev.includes(kind) ? prev.filter((t) => t !== kind) : [...prev, kind],
    );
  }

  return (
    <section className="panel-block space-y-5">
      <header>
        <p className="eyebrow">The Loom · God Powers</p>
        <h2 className="font-display text-xl">Architect interventions</h2>
        <p className="text-sm text-[var(--ink-muted)] mt-1">
          Whisper seeds and catalysts land as truth; ticks carry the ripples. No AI.
        </p>
      </header>

      {lastPause ? (
        <div className="panel-row border-[var(--accent)]">
          <p className="eyebrow">Auto-Pause</p>
          <p className="text-sm mt-1">{lastPause}</p>
        </div>
      ) : null}

      <div className="space-y-3">
        <p className="eyebrow">Whisper / Plant a Seed</p>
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
        <textarea
          className="field min-h-[4.5rem]"
          value={whisperText}
          onChange={(e) => setWhisperText(e.target.value)}
          placeholder="What takes root in the city?"
        />
        <div className="grid sm:grid-cols-2 gap-2">
          <label className="text-sm space-y-1">
            <span className="text-[var(--ink-muted)]">{pack.labels.node}</span>
            <select
              className="field"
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
          <label className="text-sm space-y-1">
            <span className="text-[var(--ink-muted)]">{pack.labels.faction} (optional)</span>
            <select
              className="field"
              value={whisperFaction}
              onChange={(e) => setWhisperFaction(e.target.value)}
            >
              <option value="">—</option>
              {factions.map((f) => (
                <option key={String(f.id)} value={String(f.id)}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          className="btn-primary"
          disabled={busy || !whisperText.trim()}
          onClick={() =>
            onWhisper({
              kind: whisperKind,
              summary: whisperText.trim(),
              nodeId: whisperNode,
              factionId: whisperFaction || undefined,
            })
          }
        >
          Plant seed
        </button>
      </div>

      <div className="space-y-3">
        <p className="eyebrow">Drop a Catalyst</p>
        <div className="flex flex-wrap gap-2">
          {(['raid', 'scandal', 'hit', 'outage', 'custom'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={catalystKind === k ? 'chip chip-active' : 'chip'}
              onClick={() => setCatalystKind(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <textarea
          className="field min-h-[4rem]"
          value={catalystText}
          onChange={(e) => setCatalystText(e.target.value)}
          placeholder="Name the shock the city must absorb…"
        />
        <label className="text-sm space-y-1 block">
          <span className="text-[var(--ink-muted)]">{pack.labels.node}</span>
          <select
            className="field"
            value={catalystNode}
            onChange={(e) => setCatalystNode(e.target.value)}
          >
            {nodes.map((n) => (
              <option key={String(n.id)} value={String(n.id)}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn-primary"
          disabled={busy || !catalystText.trim()}
          onClick={() =>
            onCatalyst({
              kind: catalystKind,
              summary: catalystText.trim(),
              nodeId: catalystNode,
            })
          }
        >
          Drop catalyst
        </button>
      </div>

      <div className="space-y-3">
        <p className="eyebrow">Macro Fast-Forward</p>
        <label className="text-sm space-y-1 block">
          <span className="text-[var(--ink-muted)]">
            Segments (≈ {Math.round(ffSegments / 4)} days)
          </span>
          <input
            type="range"
            min={4}
            max={120}
            value={ffSegments}
            onChange={(e) => setFfSegments(Number(e.target.value))}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['major_conflict', 'Major conflict'],
              ['faction_collapse', 'Faction collapse'],
              ['heat_threshold', 'Heat spike'],
              ['tension_threshold', 'Tension spike'],
              ['chronicle_event', 'Major chronicle'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={triggers.includes(id) ? 'chip chip-active' : 'chip'}
              onClick={() => toggleTrigger(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            onFastForward({ maxSegments: ffSegments, triggers })
          }
        >
          Fast-forward with Auto-Pause
        </button>
      </div>
    </section>
  );
}
