import { useEffect, useMemo, useRef, useState } from 'react';
import type { SceneCommitDelta } from '../../sim/actions/sceneCommit';
import { compileSceneBriefing } from '../../sim/briefing';
import {
  personaAttributeScore,
  rollCheck,
  shouldAutoRoll,
  type DiceAttribute,
  type DiceCheckResult,
} from '../../sim/dice';
import { createRng } from '../../sim/rng';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { Actor, Persona, WorldState } from '../../sim/types';
import {
  completeChat,
  streamChat,
  type ChatMessage,
  type StreamHandle,
} from '../../services/nanogptService';
import {
  COMMIT_EXTRACTION_SYSTEM,
  parseCommitProposal,
} from '../../services/commitParser';
import { loadNanoGptUiSettings } from '../settings/SettingsPanel';
import { CommitSheet } from './CommitSheet';

export interface SceneLaunch {
  venueId: string;
  npcActorIds: string[];
}

interface SceneMessage {
  id: string;
  role: 'user' | 'assistant' | 'narrator';
  content: string;
  /** Alternate takes for swipe/cycle. */
  swipes?: string[];
  swipeIndex?: number;
}

interface Props {
  open: boolean;
  launch: SceneLaunch | null;
  state: WorldState;
  pack: WorldPack;
  persona: Persona;
  onClose: () => void;
  onApplied: (result: {
    state: WorldState;
    hash: string;
    eventId: string;
  }) => void;
  applyCommit: (request: {
    deltas: SceneCommitDelta[];
    venueId?: string | null;
    defaultChronicleSummary?: string | null;
  }) => Promise<{
    state: WorldState;
    hash: string;
    eventId: string;
    appliedDeltaIds: string[];
  }>;
  /** Optional: advance a day segment after narrator time-jump. */
  onPassSegment?: () => Promise<void>;
}

let msgCounter = 0;
function nextId(prefix: string): string {
  msgCounter += 1;
  return `${prefix}_${msgCounter}`;
}

export function SceneWorkspace({
  open,
  launch,
  state,
  pack,
  persona,
  onClose,
  onApplied,
  applyCommit,
  onPassSegment,
}: Props) {
  const [npcIds, setNpcIds] = useState<string[]>([]);
  const [speakerId, setSpeakerId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SceneMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [authorsNote, setAuthorsNote] = useState('');
  const [fateNudge, setFateNudge] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<DiceCheckResult | null>(null);
  const [attr, setAttr] = useState<DiceAttribute>('presence');
  const [commitOpen, setCommitOpen] = useState(false);
  const [commitDeltas, setCommitDeltas] = useState<SceneCommitDelta[]>([]);
  const [chronicleSummary, setChronicleSummary] = useState('');
  const [commitBusy, setCommitBusy] = useState(false);
  const streamRef = useRef<StreamHandle | null>(null);

  const venue = launch ? state.venues[launch.venueId] : undefined;
  const mode = state.config.resolutionMode;

  const presentNpcs = useMemo(() => {
    if (!launch) return [] as Actor[];
    return npcIds
      .map((id) => state.actors[id])
      .filter((a): a is Actor => Boolean(a));
  }, [launch, npcIds, state.actors]);

  useEffect(() => {
    if (!open || !launch) return;
    setNpcIds([...launch.npcActorIds]);
    setSpeakerId(launch.npcActorIds[0] ?? null);
    setMessages([]);
    setDraft('');
    setAuthorsNote('');
    setFateNudge('');
    setOutcome(null);
    setError(null);
    setCommitOpen(false);
    setCommitDeltas([]);
    setChronicleSummary('');
  }, [open, launch]);

  useEffect(() => {
    return () => {
      streamRef.current?.cancel();
    };
  }, []);

  if (!open || !launch || !venue) return null;

  const briefing = compileSceneBriefing({
    state,
    pack,
    persona,
    venueId: launch.venueId,
    npcActorIds: npcIds,
    outcomeLock: outcome,
    authorsNote,
    fateNudge,
  });

  async function sendUser(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;
    setError(null);

    // Auto-roll in dice mode when the player tags a risky beat.
    let nextOutcome = outcome;
    if (
      shouldAutoRoll(mode) &&
      /\b(risk|force|bluff|intimidate|sneak|steal|lie|fight|persuade)\b/i.test(
        trimmed,
      )
    ) {
      nextOutcome = runFateRoll(attr, trimmed.slice(0, 48));
    }

    const userMsg: SceneMessage = {
      id: nextId('u'),
      role: 'user',
      content:
        speakerId && presentNpcs.length > 1
          ? `(to ${state.actors[speakerId]?.name ?? 'NPC'}) ${trimmed}`
          : trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft('');
    await streamReply(buildMessagesForSend(userMsg.content, nextOutcome));
  }

  function buildMessagesForSend(
    userText: string,
    lock: DiceCheckResult | null,
  ): ChatMessage[] {
    const compiled = compileSceneBriefing({
      state,
      pack,
      persona,
      venueId: launch!.venueId,
      npcActorIds: npcIds,
      outcomeLock: lock,
      authorsNote,
      fateNudge,
    });
    const history: ChatMessage[] = messages.map((m) => ({
      role: m.role === 'narrator' ? 'assistant' : m.role,
      content:
        m.role === 'assistant' && m.swipes && m.swipeIndex != null
          ? (m.swipes[m.swipeIndex] ?? m.content)
          : m.content,
    }));
    return [
      { role: 'system', content: compiled.systemPrompt },
      ...history,
      { role: 'user', content: userText },
    ];
  }

  async function streamReply(chatMessages: ChatMessage[], asSwipeOf?: string) {
    setStreaming(true);
    setError(null);
    const assistantId = asSwipeOf ?? nextId('a');
    if (!asSwipeOf) {
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: 'assistant', content: '', swipes: [''], swipeIndex: 0 },
      ]);
    }

    try {
      const settings = await loadNanoGptUiSettings();
      const handle = streamChat(
        {
          model: settings.model,
          messages: chatMessages,
          sampling: settings.sampling,
        },
        {
          onToken: (_chunk, full) => {
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                if (asSwipeOf && m.swipes) {
                  const swipes = [...m.swipes];
                  const idx = m.swipeIndex ?? swipes.length - 1;
                  swipes[idx] = full;
                  return { ...m, content: full, swipes };
                }
                return {
                  ...m,
                  content: full,
                  swipes: [full],
                  swipeIndex: 0,
                };
              }),
            );
          },
        },
      );
      streamRef.current = handle;
      await handle.done;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      streamRef.current = null;
      setStreaming(false);
    }
  }

  function cancelStream() {
    streamRef.current?.cancel();
    streamRef.current = null;
    setStreaming(false);
  }

  function runFateRoll(
    attribute: DiceAttribute,
    actionLabel?: string,
  ): DiceCheckResult {
    const rng = createRng(state.config.seed)
      .fork(`tick:${state.time.tick}`)
      .fork(`dice:scene:${launch!.venueId}:${messages.length}:${attribute}`);
    const result = rollCheck(rng, {
      attribute,
      attributeScore: personaAttributeScore(persona, attribute),
      actionLabel: actionLabel ?? attribute,
    });
    setOutcome(result);
    return result;
  }

  async function handleSwipe() {
    const last = [...messages].reverse().find((m) => m.role === 'assistant');
    if (!last || streaming) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;

    const swipes = [...(last.swipes ?? [last.content]), ''];
    const swipeIndex = swipes.length - 1;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === last.id ? { ...m, swipes, swipeIndex, content: '' } : m,
      ),
    );
    await streamReply(buildMessagesForSend(lastUser.content, outcome), last.id);
  }

  function cycleSwipe(dir: -1 | 1) {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.role !== 'assistant' || !m.swipes || m.swipes.length < 2) return m;
        // Only cycle the latest assistant message.
        const lastAssist = [...prev].reverse().find((x) => x.role === 'assistant');
        if (!lastAssist || m.id !== lastAssist.id) return m;
        const len = m.swipes.length;
        const next = ((m.swipeIndex ?? 0) + dir + len) % len;
        return {
          ...m,
          swipeIndex: next,
          content: m.swipes[next] ?? m.content,
        };
      }),
    );
  }

  function editMessage(id: string, content: string) {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        if (m.swipes && m.swipeIndex != null) {
          const swipes = [...m.swipes];
          swipes[m.swipeIndex] = content;
          return { ...m, content, swipes };
        }
        return { ...m, content };
      }),
    );
  }

  async function addNarratorBeat(advanceTime: boolean) {
    const beat = draft.trim() || 'Time slips. The room settles differently.';
    setMessages((prev) => [
      ...prev,
      { id: nextId('n'), role: 'narrator', content: `[Narrator] ${beat}` },
    ]);
    setDraft('');
    if (advanceTime && onPassSegment) {
      try {
        await onPassSegment();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
  }

  async function beginCommit() {
    const activeLaunch = launch;
    if (!activeLaunch) return;
    setError(null);
    setCommitBusy(true);
    try {
      const settings = await loadNanoGptUiSettings();
      const transcript = messages
        .map((m) => {
          const body =
            m.swipes && m.swipeIndex != null
              ? (m.swipes[m.swipeIndex] ?? m.content)
              : m.content;
          return `${m.role.toUpperCase()}: ${body}`;
        })
        .join('\n');
      const idContext = {
        actorIds: [
          String(persona.actorId),
          ...npcIds,
          ...Object.keys(state.actors),
        ],
        nodeIds: Object.keys(state.nodes),
        venueIds: Object.keys(state.venues),
        idPrefix: `scene_${state.time.tick}`,
      };
      const raw = await completeChat({
        model: settings.model,
        sampling: { ...settings.sampling, temperature: 0.2, max_tokens: 1200 },
        messages: [
          { role: 'system', content: COMMIT_EXTRACTION_SYSTEM },
          {
            role: 'user',
            content: [
              `Venue id: ${activeLaunch.venueId}`,
              `Persona actor id: ${persona.actorId}`,
              `NPC actor ids: ${npcIds.join(', ')}`,
              'Transcript:',
              transcript || '(empty scene)',
            ].join('\n'),
          },
        ],
      });
      const parsed = parseCommitProposal(raw, idContext);
      setCommitDeltas(parsed.deltas);
      setChronicleSummary(parsed.chronicleSummary);
      setCommitOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCommitBusy(false);
    }
  }

  async function applyReviewedCommit() {
    const activeLaunch = launch;
    if (!activeLaunch) return;
    setCommitBusy(true);
    setError(null);
    try {
      const result = await applyCommit({
        deltas: commitDeltas,
        venueId: activeLaunch.venueId,
        defaultChronicleSummary: chronicleSummary,
      });
      setCommitOpen(false);
      onApplied(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCommitBusy(false);
    }
  }

  return (
    <div className="scene-workspace" role="dialog" aria-label="Scene">
      <div className="scene-workspace-panel">
        <header className="scene-header">
          <div className="min-w-0">
            <p className="eyebrow">Scene</p>
            <h2 className="font-display text-2xl text-[var(--accent)] truncate">
              {venue.name}
            </h2>
            <p className="text-sm text-[var(--ink-muted)]">
              ~{briefing.estimatedTokens} briefing tokens · mode {mode}
              {outcome ? ` · ${outcome.tier}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={commitBusy || streaming}
              onClick={() => void beginCommit()}
            >
              Commit to World
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                cancelStream();
                onClose();
              }}
            >
              Leave
            </button>
          </div>
        </header>

        {presentNpcs.length > 1 ? (
          <div className="flex flex-wrap gap-2 mb-3">
            <span className="text-xs uppercase tracking-[0.14em] text-[var(--ink-muted)] self-center">
              Speak to
            </span>
            {presentNpcs.map((npc) => (
              <button
                key={String(npc.id)}
                type="button"
                className={
                  speakerId === String(npc.id) ? 'chip chip-active' : 'chip'
                }
                onClick={() => setSpeakerId(String(npc.id))}
              >
                {npc.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[var(--ink-muted)] mb-3">
            With {presentNpcs.map((n) => n.name).join(', ') || 'no one'}
          </p>
        )}

        <div className="scene-transcript">
          {messages.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">
              Begin whenever you are ready. Briefing is locked to live sim truth.
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`scene-msg scene-msg-${m.role}`}>
                <p className="eyebrow mb-1">
                  {m.role}
                  {m.swipes && m.swipes.length > 1
                    ? ` · take ${(m.swipeIndex ?? 0) + 1}/${m.swipes.length}`
                    : ''}
                </p>
                <textarea
                  className="field-inline scene-msg-edit"
                  value={
                    m.swipes && m.swipeIndex != null
                      ? (m.swipes[m.swipeIndex] ?? m.content)
                      : m.content
                  }
                  onChange={(e) => editMessage(m.id, e.target.value)}
                  rows={Math.min(12, Math.max(2, m.content.split('\n').length + 1))}
                />
              </div>
            ))
          )}
        </div>

        <div className="scene-tools space-y-3">
          <div className="flex flex-wrap gap-2">
            {(mode === 'dice' || mode === 'hybrid') && (
              <>
                <select
                  className="field"
                  style={{ width: 'auto' }}
                  value={attr}
                  onChange={(e) => setAttr(e.target.value as DiceAttribute)}
                >
                  {(
                    [
                      'nerve',
                      'streetwise',
                      'leverage',
                      'presence',
                      'grit',
                      'looks',
                      'intelligence',
                    ] as const
                  ).map((a) => (
                    <option key={a} value={a}>
                      {a} ({personaAttributeScore(persona, a)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={streaming}
                  onClick={() => runFateRoll(attr)}
                >
                  Roll Fate
                </button>
              </>
            )}
            <button
              type="button"
              className="btn-ghost"
              disabled={streaming}
              onClick={() => void handleSwipe()}
            >
              Swipe / reroll
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={streaming}
              onClick={() => cycleSwipe(-1)}
            >
              Prev take
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={streaming}
              onClick={() => cycleSwipe(1)}
            >
              Next take
            </button>
            {streaming ? (
              <button type="button" className="btn-ghost" onClick={cancelStream}>
                Stop
              </button>
            ) : null}
          </div>

          {outcome ? (
            <p className="text-sm border border-[var(--border)] p-2">
              {outcome.outcomeLock}
            </p>
          ) : null}

          <details>
            <summary className="text-sm text-[var(--ink-muted)] cursor-pointer">
              Author&apos;s Note / Fate Nudge
            </summary>
            <label className="block text-sm mt-2">
              Author&apos;s Note
              <textarea
                className="field mt-1 min-h-[3rem]"
                value={authorsNote}
                onChange={(e) => setAuthorsNote(e.target.value)}
                placeholder="Optional tone override — passed through verbatim"
              />
            </label>
            <label className="block text-sm mt-2">
              Fate Nudge
              <textarea
                className="field mt-1 min-h-[3rem]"
                value={fateNudge}
                onChange={(e) => setFateNudge(e.target.value)}
                placeholder="Optional mid-scene nudge"
              />
            </label>
          </details>

          <div className="flex flex-wrap gap-2">
            <textarea
              className="field grow min-h-[4rem]"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="What do you say or do?"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendUser(draft);
                }
              }}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary"
              disabled={streaming || !draft.trim()}
              onClick={() => void sendUser(draft)}
            >
              Send
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={streaming}
              onClick={() => void addNarratorBeat(false)}
            >
              Narrator beat
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={streaming || !onPassSegment}
              onClick={() => void addNarratorBeat(true)}
            >
              Time-jump (+1 segment)
            </button>
          </div>

          {error ? (
            <p className="text-sm text-[var(--danger)]" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <CommitSheet
        open={commitOpen}
        deltas={commitDeltas}
        chronicleSummary={chronicleSummary}
        busy={commitBusy}
        error={error}
        onChangeDelta={(id, patch) =>
          setCommitDeltas((prev) =>
            prev.map((d) => (d.id === id ? ({ ...d, ...patch } as SceneCommitDelta) : d)),
          )
        }
        onChronicleSummaryChange={setChronicleSummary}
        onApply={() => void applyReviewedCommit()}
        onCancel={() => setCommitOpen(false)}
      />
    </div>
  );
}
