import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  getWorldMeta,
  loadPersona,
  loadWorldState,
  saveWorld,
  updateResolutionMode,
  type WorldMetaRecord,
} from '../../db';
import type {
  AutoPauseTriggerKind,
  CatalystKind,
  PassTimeKind,
  SceneCommitDelta,
  WhisperKind,
} from '../../sim/actions';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { Persona, SceneResolutionMode, WorldState } from '../../sim/types';
import {
  CompanionShell,
  useCompanionLayout,
} from '../companion';
import { getPackById } from '../packs';
import {
  SceneWorkspace,
  type SceneLaunch,
} from '../scene/SceneWorkspace';
import { SettingsPanel } from '../settings/SettingsPanel';
import { SimClient } from '../simClient';
import { ChroniclePanel } from './ChroniclePanel';
import { CommandPalette } from './CommandPalette';
import { EntityStack } from './EntityStack';
import { FactionsPeoplePanel } from './FactionsPeoplePanel';
import { HereAndNow } from './HereAndNow';
import { LivingAtlas } from './LivingAtlas';
import { LoomPanel } from './LoomPanel';
import type { AtlasLens } from './mapLayout';
import { TopBar } from './TopBar';
import type { DeckEntityRef, DeckSaveStatus, PerspectiveMode } from './types';

type WorkspaceTab = 'atlas' | 'chronicle' | 'roster' | 'loom';

export function WorldHub() {
  const { worldId = '' } = useParams();
  const [meta, setMeta] = useState<WorldMetaRecord | null>(null);
  const [state, setState] = useState<WorldState | null>(null);
  const [persona, setPersona] = useState<Persona | null>(null);
  const [pack, setPack] = useState<WorldPack | null>(null);
  const [client, setClient] = useState<SimClient | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<PerspectiveMode>('eye_level');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('atlas');
  const [lens, setLens] = useState<AtlasLens>('none');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [stack, setStack] = useState<DeckEntityRef[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [lastPause, setLastPause] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<DeckSaveStatus>({
    hash: '',
    savedAt: null,
    dirty: false,
    saving: false,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sceneLaunch, setSceneLaunch] = useState<SceneLaunch | null>(null);
  const { companion, toggleCompanion } = useCompanionLayout();

  useEffect(() => {
    let cancelled = false;
    const sim = SimClient.createDefault();
    setClient(sim);

    void (async () => {
      try {
        const m = await getWorldMeta(worldId);
        const loaded = await loadWorldState(worldId);
        const p = await loadPersona(worldId);
        if (cancelled) return;
        if (!m || !loaded) {
          setError('World not found');
          return;
        }
        const worldPack = getPackById(m.packId);
        if (!worldPack) {
          setError(`World pack not found: ${m.packId}`);
          return;
        }
        await sim.loadPack(worldPack);
        const hydrated = await sim.loadState(loaded.state);
        if (cancelled) return;
        setMeta(m);
        setPack(worldPack);
        setState(hydrated.state);
        setPersona(p ?? null);
        setSaveStatus({
          hash: hydrated.hash,
          savedAt: m.updatedAt,
          dirty: false,
          saving: false,
        });
        const personaActor = p
          ? hydrated.state.actors[String(p.actorId)]
          : undefined;
        const startNode =
          personaActor?.location.kind === 'at'
            ? String(personaActor.location.nodeId)
            : p
              ? String(p.startingNodeId)
              : (Object.keys(hydrated.state.nodes)[0] ?? null);
        setSelectedNodeId(startNode);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    })();

    return () => {
      cancelled = true;
      sim.dispose();
    };
  }, [worldId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const applyResult = useCallback(
    async (
      next: { state: WorldState; hash: string },
      opts?: { autosave?: boolean },
    ) => {
      setState(next.state);
      setSaveStatus((s) => ({
        ...s,
        hash: next.hash,
        dirty: true,
      }));
      if (opts?.autosave !== false && persona) {
        setSaveStatus((s) => ({ ...s, saving: true }));
        try {
          const saved = await saveWorld({
            state: next.state,
            hash: next.hash,
            persona,
          });
          setMeta(saved);
          setSaveStatus({
            hash: next.hash,
            savedAt: saved.updatedAt,
            dirty: false,
            saving: false,
          });
        } catch (err) {
          setSaveStatus((s) => ({ ...s, saving: false, dirty: true }));
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [persona],
  );

  async function handleSave() {
    if (!state || !persona) return;
    setSaveStatus((s) => ({ ...s, saving: true }));
    try {
      const saved = await saveWorld({
        state,
        hash: saveStatus.hash,
        persona,
      });
      setMeta(saved);
      setSaveStatus({
        hash: saveStatus.hash,
        savedAt: saved.updatedAt,
        dirty: false,
        saving: false,
      });
    } catch (err) {
      setSaveStatus((s) => ({ ...s, saving: false }));
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function pushEntity(ref: DeckEntityRef) {
    setStack((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.kind === ref.kind && last.id === ref.id) return prev;
      return [...prev, ref];
    });
  }

  async function runBusy<T>(fn: () => Promise<T>): Promise<T | undefined> {
    if (!client || busy) return undefined;
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  async function handleTravel(routeId: string) {
    if (!persona) return;
    await runBusy(async () => {
      const result = await client!.travel(String(persona.actorId), routeId);
      await applyResult(result);
      setSelectedNodeId(result.toNodeId);
    });
  }

  async function handleMoveVenue(venueId: string) {
    if (!persona) return;
    await runBusy(async () => {
      const result = await client!.moveVenue(String(persona.actorId), venueId);
      await applyResult(result);
    });
  }

  function handleModeChange(nextMode: PerspectiveMode) {
    setMode(nextMode);
    if (nextMode === 'loom') {
      setActiveTab('loom');
    } else if (activeTab === 'loom') {
      setActiveTab('atlas');
    }
  }

  async function handlePassTime(
    kind: PassTimeKind,
    extra?: { segments?: number; days?: number; untilSegment?: 0 | 1 | 2 | 3 },
  ) {
    await runBusy(async () => {
      const result = await client!.passTime({
        kind,
        segments: extra?.segments,
        days: extra?.days,
        untilSegment: extra?.untilSegment,
        actorName: persona?.name,
      });
      await applyResult(result);
    });
  }

  async function handleWhisper(input: {
    kind: WhisperKind;
    summary: string;
    nodeId: string;
    factionId?: string;
  }) {
    await runBusy(async () => {
      const result = await client!.whisper({
        kind: input.kind,
        summary: input.summary,
        nodeId: input.nodeId,
        factionId: input.factionId ?? null,
      });
      await applyResult(result);
    });
  }

  async function handleCatalyst(input: {
    kind: CatalystKind;
    summary: string;
    nodeId: string;
    factionId?: string;
  }) {
    await runBusy(async () => {
      const result = await client!.catalyst({
        kind: input.kind,
        summary: input.summary,
        nodeId: input.nodeId,
        factionId: input.factionId ?? null,
      });
      await applyResult(result);
    });
  }

  async function handleFastForward(input: {
    maxSegments: number;
    triggers: AutoPauseTriggerKind[];
  }) {
    await runBusy(async () => {
      const result = await client!.fastForward(input.maxSegments, {
        triggers: input.triggers,
      });
      await applyResult(result);
      if (result.paused && result.pauseHit) {
        setLastPause(`${result.pauseHit.kind}: ${result.pauseHit.detail}`);
      } else {
        setLastPause(null);
      }
    });
  }

  async function handleResolutionMode(mode: SceneResolutionMode) {
    if (!state || !client) return;
    await runBusy(async () => {
      await updateResolutionMode(worldId, mode);
      const next: WorldState = {
        ...state,
        config: { ...state.config, resolutionMode: mode },
      };
      const hydrated = await client.loadState(next);
      await applyResult(hydrated);
    });
  }

  async function handleApplySceneCommit(request: {
    deltas: SceneCommitDelta[];
    venueId?: string | null;
    defaultChronicleSummary?: string | null;
  }) {
    if (!client) throw new Error('Sim client not ready');
    const result = await client.applySceneCommit(request);
    await applyResult(result);
    return result;
  }

  if (error && !state) {
    return (
      <div className="p-8">
        <p className="text-[var(--danger)]">{error}</p>
        <Link to="/" className="btn-ghost mt-4 inline-flex">
          Home
        </Link>
      </div>
    );
  }

  if (!meta || !state || !pack) {
    return <p className="p-8 text-[var(--ink-muted)]">Loading Command Deck…</p>;
  }

  return (
    <div
      className={
        companion
          ? 'command-deck companion-deck'
          : 'command-deck command-deck-desktop'
      }
    >
      <TopBar
        worldName={meta.name}
        state={state}
        pack={pack}
        mode={mode}
        onModeChange={handleModeChange}
        saveStatus={saveStatus}
        onSave={() => void handleSave()}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        companion={companion}
        onToggleCompanion={toggleCompanion}
      />

      {error ? (
        <div className="deck-banner" role="alert">
          {error}
        </div>
      ) : null}

      {companion ? (
        <CompanionShell
          worldId={worldId}
          state={state}
          pack={pack}
          persona={persona}
          mode={mode}
          busy={busy}
          onWhisper={(input) => void handleWhisper(input)}
          onEnterScene={(input) => {
            if (!persona) {
              setError('Persona required to enter a scene');
              return;
            }
            setSceneLaunch(input);
          }}
        />
      ) : (
        <>
          <div className="deck-layout">
            <aside className="deck-left" aria-label="Here and Now">
              <HereAndNow
                state={state}
                pack={pack}
                persona={persona}
                busy={busy}
                onInspect={pushEntity}
                onStartScene={(input) => {
                  if (!persona) {
                    setError('Persona required to enter a scene');
                    return;
                  }
                  setSceneLaunch(input);
                }}
                onMoveVenue={(vid) => void handleMoveVenue(vid)}
                onTravel={(id) => void handleTravel(id)}
                onPassTime={(kind, extra) => void handlePassTime(kind, extra)}
              />
            </aside>

            <main className="deck-right">
              <div className="deck-tabbar" role="tablist" aria-label="Command Deck workspace">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'atlas'}
                  className={
                    activeTab === 'atlas' ? 'deck-tab deck-tab-active' : 'deck-tab'
                  }
                  onClick={() => setActiveTab('atlas')}
                >
                  Atlas
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'chronicle'}
                  className={
                    activeTab === 'chronicle'
                      ? 'deck-tab deck-tab-active'
                      : 'deck-tab'
                  }
                  onClick={() => setActiveTab('chronicle')}
                >
                  Chronicle &amp; Wire
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'roster'}
                  className={
                    activeTab === 'roster' ? 'deck-tab deck-tab-active' : 'deck-tab'
                  }
                  onClick={() => setActiveTab('roster')}
                >
                  Factions &amp; People
                </button>
                {mode === 'loom' ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'loom'}
                    className={
                      activeTab === 'loom' ? 'deck-tab deck-tab-active' : 'deck-tab'
                    }
                    onClick={() => setActiveTab('loom')}
                  >
                    The Loom
                  </button>
                ) : null}
              </div>

              <div className="deck-tabpanel" role="tabpanel">
                {activeTab === 'atlas' ? (
                  <LivingAtlas
                    state={state}
                    pack={pack}
                    persona={persona}
                    mode={mode}
                    lens={lens}
                    onLensChange={setLens}
                    selectedNodeId={selectedNodeId}
                    onSelectNode={setSelectedNodeId}
                    onInspect={pushEntity}
                    onTravelRoute={(id) => void handleTravel(id)}
                    busy={busy}
                  />
                ) : null}

                {activeTab === 'chronicle' ? (
                  <ChroniclePanel
                    state={state}
                    pack={pack}
                    persona={persona}
                    mode={mode}
                    onInspect={pushEntity}
                  />
                ) : null}

                {activeTab === 'roster' ? (
                  <FactionsPeoplePanel
                    state={state}
                    pack={pack}
                    persona={persona}
                    mode={mode}
                    onInspect={pushEntity}
                  />
                ) : null}

                {activeTab === 'loom' && mode === 'loom' ? (
                  <LoomPanel
                    state={state}
                    pack={pack}
                    busy={busy}
                    lastPause={lastPause}
                    onWhisper={(input) => void handleWhisper(input)}
                    onCatalyst={(input) => void handleCatalyst(input)}
                    onFastForward={(input) => void handleFastForward(input)}
                  />
                ) : null}
              </div>
            </main>
          </div>

          <EntityStack
            stack={stack}
            state={state}
            pack={pack}
            persona={persona}
            mode={mode}
            onPush={pushEntity}
            onPop={() => setStack((s) => s.slice(0, -1))}
            onClear={() => setStack([])}
            onSelectNode={setSelectedNodeId}
            onEnterScene={(input) => {
              if (!persona) {
                setError('Persona required to enter a scene');
                return;
              }
              setSceneLaunch(input);
              setStack([]);
            }}
          />
        </>
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        state={state}
        persona={persona}
        mode={mode}
        onJump={(ref) => {
          pushEntity(ref);
          if (ref.kind === 'node') setSelectedNodeId(ref.id);
          if (ref.kind === 'venue') {
            const venue = state.venues[ref.id];
            if (venue) setSelectedNodeId(String(venue.nodeId));
          }
        }}
      />

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        resolutionMode={state.config.resolutionMode}
        onResolutionModeChange={(m) => void handleResolutionMode(m)}
      />

      {persona ? (
        <SceneWorkspace
          open={Boolean(sceneLaunch)}
          launch={sceneLaunch}
          state={state}
          pack={pack}
          persona={persona}
          onClose={() => setSceneLaunch(null)}
          applyCommit={handleApplySceneCommit}
          onApplied={() => {
            /* state already applied via applyCommit */
          }}
          onPassSegment={async () => {
            await handlePassTime('segments', { segments: 1 });
          }}
        />
      ) : null}
    </div>
  );
}
