import { useState } from 'react';
import {
  compileFrontPageBrief,
  compilePrivateJournalBrief,
  compileStreetDigestBrief,
} from '../../sim/briefing';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { WorldState } from '../../sim/types';
import { completeChat } from '../../services/nanogptService';
import { loadNanoGptUiSettings } from '../settings/SettingsPanel';

interface Props {
  state: WorldState;
  pack: WorldPack;
  /** Optional actor for private journal (from open dossier). */
  journalActorId?: string | null;
}

/**
 * Strictly user-initiated On-Demand Chronicler actions.
 * Grounded in deterministic WorldState; never background-fired.
 */
export function ChroniclerPanel({ state, pack, journalActorId }: Props) {
  const [output, setOutput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actorId, setActorId] = useState(journalActorId ?? '');

  async function run(system: string, user: string) {
    setBusy(true);
    setError(null);
    try {
      const settings = await loadNanoGptUiSettings();
      const text = await completeChat({
        model: settings.model,
        sampling: { ...settings.sampling, temperature: 0.7, max_tokens: 1000 },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      });
      setOutput(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel-block">
      <header className="mb-3">
        <p className="eyebrow">On-demand Chronicler</p>
        <h2 className="font-display text-xl">Prose from truth</h2>
        <p className="text-sm text-[var(--ink-muted)]">
          User-initiated only. Grounded in live WorldState — no silent sanitization.
        </p>
      </header>

      <div className="flex flex-wrap gap-2 mb-3">
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            void run(
              'You are a city desk reporter. Write a front-page news story.',
              compileFrontPageBrief(state, pack),
            )
          }
        >
          Write Front-Page News
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            void run(
              'You compile a street digest for a phone companion feed.',
              compileStreetDigestBrief(state, pack),
            )
          }
        >
          Compile Street Digest
        </button>
      </div>

      <div className="flex flex-wrap gap-2 items-end mb-3">
        <label className="text-sm grow min-w-[10rem]">
          NPC for private journal
          <select
            className="field mt-1"
            value={actorId}
            onChange={(e) => setActorId(e.target.value)}
          >
            <option value="">Select…</option>
            {Object.values(state.actors)
              .filter((a) => a.role !== 'persona')
              .slice(0, 80)
              .map((a) => (
                <option key={String(a.id)} value={String(a.id)}>
                  {a.name} — {a.role}
                </option>
              ))}
          </select>
        </label>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy || !actorId}
          onClick={() =>
            void run(
              'You write an in-character private journal entry.',
              compilePrivateJournalBrief(state, pack, actorId),
            )
          }
        >
          Inspect Private Journal
        </button>
      </div>

      {busy ? (
        <p className="text-sm text-[var(--ink-muted)]">Writing…</p>
      ) : null}
      {error ? (
        <p className="text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}
      {output ? (
        <pre className="chronicler-output whitespace-pre-wrap text-sm mt-2">
          {output}
        </pre>
      ) : null}
    </section>
  );
}
