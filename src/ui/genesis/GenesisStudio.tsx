import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DAYS_PER_YEAR } from '../../sim/constants';
import { asNodeId, asVenueId } from '../../sim/ids';
import { cloneWorldState } from '../../sim/hashState';
import { placePersona } from '../../sim/persona';
import type { WorldState } from '../../sim/types';
import { saveWorld } from '../../db/worlds';
import { getDefaultPack, BUILTIN_PACKS, getPackById } from '../packs';
import { SimClient } from '../simClient';
import { StepBake } from './StepBake';
import {
  StepPersona,
  defaultPersonaForm,
  type PersonaForm,
} from './StepPersona';
import { StepIdentity } from './StepIdentity';
import { StepPreview } from './StepPreview';
import { StepResolution } from './StepResolution';
import {
  DEFAULT_PRESSURES,
  draftToConfig,
  type GenesisDraft,
  type GenesisStep,
} from './types';

const STEPS: Array<{ id: GenesisStep; label: string }> = [
  { id: 1, label: 'Identity' },
  { id: 2, label: 'Resolution' },
  { id: 3, label: 'Preview' },
  { id: 4, label: 'Bake' },
  { id: 5, label: 'Persona' },
];

function initialDraft(): GenesisDraft {
  const pack = getDefaultPack();
  return {
    packId: String(pack.id),
    name: '',
    seed: 42,
    scale: 'standard',
    pressures: { ...DEFAULT_PRESSURES },
    resolutionMode: 'hybrid',
    bakeYears: pack.bakePresetsYears[1] ?? 3,
  };
}

export function GenesisStudio() {
  const navigate = useNavigate();
  const clientRef = useRef<SimClient | null>(null);
  const [draft, setDraft] = useState<GenesisDraft>(initialDraft);
  const [step, setStep] = useState<GenesisStep>(1);
  const [previewState, setPreviewState] = useState<WorldState | null>(null);
  const [bakedState, setBakedState] = useState<WorldState | null>(null);
  const [bakedHash, setBakedHash] = useState<string | null>(null);
  const [cityBrief, setCityBrief] = useState<
    Awaited<ReturnType<SimClient['getCityBrief']>> | null
  >(null);
  const [bakeLines, setBakeLines] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [baking, setBaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [personaForm, setPersonaForm] = useState<PersonaForm>(() =>
    defaultPersonaForm(null),
  );
  const [saving, setSaving] = useState(false);

  const pack = useMemo(
    () => getPackById(draft.packId) ?? getDefaultPack(),
    [draft.packId],
  );

  useEffect(() => {
    const client = SimClient.createDefault();
    clientRef.current = client;
    void client.loadPack(pack).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : String(err));
    });
    return () => {
      client.dispose();
      clientRef.current = null;
    };
    // Load pack once on mount; pack switches handled in ensurePack.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function patchDraft(patch: Partial<GenesisDraft>) {
    setDraft((d) => ({ ...d, ...patch }));
  }

  async function ensurePack(client: SimClient) {
    await client.loadPack(getPackById(draft.packId) ?? getDefaultPack());
  }

  async function runGenesis(nextSeed?: number): Promise<WorldState> {
    const client = clientRef.current;
    if (!client) throw new Error('Sim client not ready');
    setBusy(true);
    setError(null);
    try {
      await ensurePack(client);
      const config = draftToConfig({
        ...draft,
        seed: nextSeed ?? draft.seed,
        name: draft.name,
      });
      if (nextSeed !== undefined) {
        patchDraft({ seed: nextSeed });
      }
      const { state } = await client.genesis(config);
      setPreviewState(state);
      setBakedState(null);
      setBakedHash(null);
      setCityBrief(null);
      setBakeLines([]);
      return state;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function pushTweakedState(state: WorldState) {
    const client = clientRef.current;
    if (!client) return;
    const { state: loaded } = await client.loadState(state);
    setPreviewState(loaded);
  }

  function renameNode(nodeId: string, name: string) {
    if (!previewState) return;
    const next = cloneWorldState(previewState);
    const node = next.nodes[nodeId];
    if (!node) return;
    next.nodes[nodeId] = { ...node, name };
    setPreviewState(next);
    void pushTweakedState(next);
  }

  function renameFaction(factionId: string, name: string) {
    if (!previewState) return;
    const next = cloneWorldState(previewState);
    const faction = next.factions[factionId];
    if (!faction) return;
    next.factions[factionId] = { ...faction, name };
    setPreviewState(next);
    void pushTweakedState(next);
  }

  async function goToStep(target: GenesisStep) {
    if (target === step || busy || baking) return;
    if (step === 3 && previewState && target !== 3) {
      await pushTweakedState(previewState);
    }
    if (target <= 2) {
      setStep(target);
      return;
    }
    let ensuredPreview = previewState;
    if (!ensuredPreview) {
      ensuredPreview = await runGenesis();
    }
    if (target === 5) {
      const personaTarget = bakedState ?? ensuredPreview;
      if (personaTarget && !personaForm.startingVenueId) {
        setPersonaForm(defaultPersonaForm(personaTarget));
      }
    }
    setStep(target);
  }

  async function goNext() {
    if (step === 1) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      if (!previewState) {
        await runGenesis();
      }
      return;
    }
    if (step === 3) {
      if (previewState) {
        await pushTweakedState(previewState);
      }
      setStep(4);
      return;
    }
    if (step === 4 && (bakedState || previewState)) {
      const target = bakedState ?? previewState;
      if (target && !personaForm.startingVenueId) {
        setPersonaForm(defaultPersonaForm(target));
      }
      setStep(5);
    }
  }

  function goBack() {
    if (step > 1) setStep((s) => (s - 1) as GenesisStep);
  }

  async function handleBake() {
    const client = clientRef.current;
    if (!client) return;
    setBaking(true);
    setError(null);
    setBakeLines([]);
    try {
      if (!previewState) {
        await runGenesis();
      } else {
        await pushTweakedState(previewState);
      }
      const { state } = await client.bake(draft.bakeYears, (p) => {
        const clean = p.line.replace(/^Year \d+:\s*/i, '');
        setBakeLines((lines) => [...lines, `Year ${p.year}: ${clean}`]);
      });
      const withBakeMeta: WorldState = {
        ...state,
        config: { ...state.config, bakeYears: draft.bakeYears },
      };
      await client.loadState(withBakeMeta);
      const snapped = await client.snapshot();
      const brief = await client.getCityBrief();
      setBakedState(snapped.state);
      setBakedHash(snapped.hash);
      setCityBrief(brief);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBaking(false);
    }
  }

  async function handleBakeMore() {
    const client = clientRef.current;
    if (!client || !bakedState) return;
    setBaking(true);
    setError(null);
    try {
      const nextYears = draft.bakeYears + 1;
      const baseYear = Math.floor((bakedState.time.day ?? 0) / DAYS_PER_YEAR);
      const { state } = await client.bake(1, (p) => {
        const worldYear = baseYear + p.year;
        const clean = p.line.replace(/^Year \d+:\s*/i, '');
        setBakeLines((lines) => [...lines, `Year ${worldYear}: ${clean}`]);
      });
      const withBakeMeta: WorldState = {
        ...state,
        config: { ...state.config, bakeYears: nextYears },
      };
      await client.loadState(withBakeMeta);
      const snapped = await client.snapshot();
      const brief = await client.getCityBrief();
      setBakedState(snapped.state);
      setBakedHash(snapped.hash);
      setCityBrief(brief);
      patchDraft({ bakeYears: nextYears });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBaking(false);
    }
  }

  async function handleReseed() {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const seed = buf[0]! >>> 0;
    setStep(3);
    setCityBrief(null);
    setBakeLines([]);
    setBakedState(null);
    await runGenesis(seed);
  }

  async function handleCommitPersona() {
    const targetState = bakedState ?? previewState;
    if (!targetState) return;
    setSaving(true);
    setError(null);
    try {
      const { state, persona } = placePersona(targetState, {
        name: personaForm.name,
        appearance: personaForm.appearance,
        privateNotes: personaForm.privateNotes,
        attributes:
          draft.resolutionMode === 'dice' || draft.resolutionMode === 'hybrid'
            ? personaForm.attributes
            : undefined,
        startingNodeId: asNodeId(personaForm.startingNodeId),
        startingVenueId: asVenueId(personaForm.startingVenueId),
      });
      const client = clientRef.current;
      let hash = bakedHash ?? '';
      if (client) {
        const loaded = await client.loadState(state);
        hash = loaded.hash;
      }
      const meta = await saveWorld({ state, hash, persona });
      navigate(`/world/${meta.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const canNext =
    (step === 1 && draft.packId.length > 0) ||
    step === 2 ||
    (step === 3 && previewState !== null && !busy) ||
    (step === 4 && bakedState !== null && !baking);

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--ink-muted)]">
              World Genesis Studio
            </p>
            <h1 className="font-display text-3xl text-[var(--accent)] mt-1">
              Crucible
            </h1>
          </div>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => navigate('/')}
          >
            Back to worlds
          </button>
        </div>

        <nav className="mb-10 flex flex-wrap gap-2" aria-label="Genesis steps">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={
                step === s.id ? 'step-pill step-pill-active' : 'step-pill'
              }
              disabled={busy || baking}
              onClick={() => void goToStep(s.id)}
            >
              <span className="font-mono text-xs">{s.id}</span> {s.label}
            </button>
          ))}
        </nav>

        {error && step !== 5 ? (
          <p className="mb-4 text-red-300">{error}</p>
        ) : null}

        {step === 1 ? (
          <StepIdentity
            draft={draft}
            packs={BUILTIN_PACKS}
            onChange={patchDraft}
          />
        ) : null}
        {step === 2 ? (
          <StepResolution draft={draft} onChange={patchDraft} />
        ) : null}
        {step === 3 ? (
          <StepPreview
            state={previewState}
            pack={pack}
            busy={busy}
            error={error}
            onRenameNode={renameNode}
            onRenameFaction={renameFaction}
            onReroll={() => {
              const buf = new Uint32Array(1);
              crypto.getRandomValues(buf);
              void runGenesis(buf[0]! >>> 0);
            }}
          />
        ) : null}
        {step === 4 ? (
          <StepBake
            draft={draft}
            pack={pack}
            baking={baking}
            bakeLines={bakeLines}
            brief={cityBrief}
            onBakeYearsChange={(years) => patchDraft({ bakeYears: years })}
            onBake={() => void handleBake()}
            onBakeMore={() => void handleBakeMore()}
            onReseed={() => void handleReseed()}
            onEnterCity={() => {
              if (bakedState) {
                setPersonaForm(defaultPersonaForm(bakedState));
                setStep(5);
              }
            }}
          />
        ) : null}
        {step === 5 && (bakedState ?? previewState) ? (
          <StepPersona
            state={(bakedState ?? previewState)!}
            form={personaForm}
            showAttributes={
              draft.resolutionMode === 'dice' ||
              draft.resolutionMode === 'hybrid'
            }
            onChange={(patch) =>
              setPersonaForm((f) => ({ ...f, ...patch }))
            }
            onCommit={() => void handleCommitPersona()}
            saving={saving}
            error={error}
          />
        ) : null}

        {step < 5 ? (
          <div className="mt-10 flex flex-wrap gap-3 border-t border-[var(--border)] pt-6">
            <button
              type="button"
              className="btn-ghost"
              onClick={goBack}
              disabled={step === 1 || busy || baking}
            >
              Back
            </button>
            {step < 4 || (step === 4 && bakedState) ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => void goNext()}
                disabled={!canNext || busy || baking}
              >
                {step === 4 ? 'Continue to Persona' : 'Continue'}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
