import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORY_ALL,
  CONTEXT_ALL,
  CONTEXT_FILTERS,
  PROVIDER_ALL,
  applyContextFilter,
  categoryFilterIds,
  clearApiKey,
  fetchCreditUsage,
  filterModels,
  findModel,
  labelForCategoryFilter,
  labelForContext,
  labelForProviderFilter,
  listModels,
  loadApiKey,
  modelPricingLine,
  modelStatChips,
  providersFrom,
  saveApiKey,
  type NanoGptModel,
  type NanoGptSampling,
} from '../../services/nanogptService';
import type { SceneResolutionMode } from '../../sim/types';
import { ModelBrowseSheet } from './ModelBrowseSheet';
import {
  CUSTOM_PRESET_ID,
  SAMPLING_PRESETS,
  findSamplingPreset,
  matchSamplingPresetId,
  samplingFromPreset,
} from './samplingPresets';

const SETTINGS_KV_MODEL = 'nanogpt_model';
const SETTINGS_KV_SAMPLING = 'nanogpt_sampling';

export interface NanoGptUiSettings {
  model: string;
  sampling: NanoGptSampling;
}

interface Props {
  resolutionMode?: SceneResolutionMode;
  onResolutionModeChange?: (mode: SceneResolutionMode) => void;
}

export function ApiSettingsSection({
  resolutionMode,
  onResolutionModeChange,
}: Props) {
  const [apiKey, setApiKey] = useState('');
  const [obscure, setObscure] = useState(true);
  const [hasKey, setHasKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [models, setModels] = useState<NanoGptModel[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(CATEGORY_ALL);
  const [contextFilter, setContextFilter] = useState(CONTEXT_ALL);
  const [provider, setProvider] = useState(PROVIDER_ALL);
  const [uncensoredOnly, setUncensoredOnly] = useState(false);
  const [subscriptionOnly, setSubscriptionOnly] = useState(false);
  const [fullCatalog, setFullCatalog] = useState(false);
  const fullCatalogRef = useRef(false);
  const [browseOpen, setBrowseOpen] = useState(false);

  const [selectedModel, setSelectedModel] = useState('chatgpt-4o-latest');
  const [sampling, setSampling] = useState<NanoGptSampling>(() =>
    samplingFromPreset(SAMPLING_PRESETS[0]!),
  );

  const [credits, setCredits] = useState<string[] | null>(null);
  const [creditsBusy, setCreditsBusy] = useState(false);

  const activePresetId = useMemo(
    () => matchSamplingPresetId(sampling),
    [sampling],
  );
  const activePreset = useMemo(
    () =>
      activePresetId === CUSTOM_PRESET_ID
        ? undefined
        : findSamplingPreset(activePresetId),
    [activePresetId],
  );

  function patchSampling(patch: Partial<NanoGptSampling>) {
    setSampling((s) => ({ ...s, ...patch }));
  }

  function applyPreset(presetId: string) {
    if (presetId === CUSTOM_PRESET_ID) return;
    const preset = findSamplingPreset(presetId);
    if (!preset) return;
    setSampling(samplingFromPreset(preset));
    setStatus(`Sampling preset: ${preset.label}`);
  }

  const refreshModels = useCallback(async (overrideFullCatalog?: boolean) => {
    setLoadingModels(true);
    setModelsError(null);
    try {
      const useFull = overrideFullCatalog ?? fullCatalogRef.current;
      const list = await listModels(undefined, { fullCatalog: useFull });
      setModels(list);
    } catch (err) {
      setModels([]);
      setModelsError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingModels(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const key = await loadApiKey();
      setApiKey(key ?? '');
      setHasKey(Boolean(key));
      try {
        const { getKv } = await import('../../db/kv');
        const model = await getKv<string>(SETTINGS_KV_MODEL);
        const samp = await getKv<NanoGptSampling>(SETTINGS_KV_SAMPLING);
        if (model) setSelectedModel(model);
        if (samp) setSampling((s) => ({ ...s, ...samp }));
      } catch {
        /* ignore */
      }
      if (key) {
        await refreshModels();
      }
    })();
  }, [refreshModels]);

  const afterCategory = useMemo(
    () =>
      filterModels(models, {
        category,
        uncensoredOnly,
        subscriptionOnly,
      }),
    [models, category, uncensoredOnly, subscriptionOnly],
  );

  const afterContext = useMemo(
    () => applyContextFilter(afterCategory, contextFilter),
    [afterCategory, contextFilter],
  );

  const providers = useMemo(
    () => providersFrom(afterContext),
    [afterContext],
  );

  const providerOptions = useMemo(
    () => [PROVIDER_ALL, ...providers],
    [providers],
  );

  useEffect(() => {
    if (provider === PROVIDER_ALL) return;
    if (!providers.includes(provider)) {
      setProvider(PROVIDER_ALL);
    }
  }, [providers, provider]);

  useEffect(() => {
    if (!models.length) return;
    const options = categoryFilterIds(models);
    if (!options.includes(category)) {
      setCategory(CATEGORY_ALL);
    }
  }, [models, category]);

  const modelsForProvider = useMemo(() => {
    return filterModels(afterContext, {
      query,
      provider,
    });
  }, [afterContext, query, provider]);

  const selectedInfo = useMemo(
    () => findModel(models, selectedModel) ?? null,
    [models, selectedModel],
  );

  const categoryOptions = useMemo(
    () => categoryFilterIds(models),
    [models],
  );

  async function persistModelAndSampling(nextModel = selectedModel) {
    const { setKv } = await import('../../db/kv');
    await setKv(SETTINGS_KV_MODEL, nextModel.trim());
    await setKv(SETTINGS_KV_SAMPLING, sampling);
  }

  async function handleSaveKey() {
    setSavingKey(true);
    setError(null);
    try {
      await saveApiKey(apiKey);
      const ok = Boolean(apiKey.trim());
      setHasKey(ok);
      await persistModelAndSampling();
      setStatus(
        ok
          ? 'API key & sampling saved in IndexedDB (not in backups).'
          : 'Key cleared; sampling saved.',
      );
      if (ok) {
        await refreshModels();
      } else {
        setModels([]);
        setCredits(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingKey(false);
    }
  }

  async function handleClearKey() {
    if (!window.confirm('Remove the saved NanoGPT API key from this browser?')) {
      return;
    }
    setSavingKey(true);
    try {
      await clearApiKey();
      setApiKey('');
      setHasKey(false);
      setModels([]);
      setCredits(null);
      setStatus('API key removed.');
    } finally {
      setSavingKey(false);
    }
  }

  async function handlePickModel(id: string) {
    const next = id.trim();
    setSelectedModel(next);
    try {
      await persistModelAndSampling(next);
      setStatus(next ? `Model set to ${next}` : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function checkCredits() {
    setCreditsBusy(true);
    setError(null);
    try {
      const usage = await fetchCreditUsage();
      const lines: string[] = [];
      if (usage.balanceUnavailable) {
        lines.push('Wallet balance temporarily unavailable');
      } else if (usage.usdBalance != null) {
        const nano =
          usage.nanoBalance != null
            ? ` · ${usage.nanoBalance.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })} NANO`
            : '';
        lines.push(`Wallet $${usage.usdBalance.toFixed(2)}${nano}`);
      } else {
        lines.push('USD balance unavailable');
      }
      lines.push(
        usage.subscriptionUnavailable
          ? 'Subscription usage temporarily unavailable'
          : usage.subscriptionActive
            ? 'Subscription: Active'
            : `Subscription: ${usage.subscriptionState || 'Not active'}`,
      );
      const pushWin = (
        title: string,
        win?: { used: number; remaining: number; limit: number },
      ) => {
        if (!win) return;
        lines.push(
          `${title}: ${Math.round(win.remaining).toLocaleString()} remaining · ${Math.round(win.used).toLocaleString()} used · ${Math.round(win.limit).toLocaleString()} total`,
        );
      };
      pushWin('Weekly input', usage.weeklyTokens);
      pushWin('Daily input', usage.dailyTokens);
      if (usage.currentPeriodEnd) {
        lines.push(
          `Period ends ${new Date(usage.currentPeriodEnd).toLocaleString()}`,
        );
      }
      setCredits(lines);
    } catch (err) {
      setCredits(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreditsBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">NanoGPT</p>
        <h2 className="font-display text-2xl text-[var(--accent)] mt-1">
          API &amp; parameters
        </h2>
        <p className="mt-2 text-sm text-[var(--ink-muted)] leading-relaxed">
          API key stays in local IndexedDB only — never in backups or sync.
          Crucible does not filter or censor prompts or model output; limits
          belong to your chosen model.
        </p>
      </div>

      {error ? (
        <p className="text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}
      {status ? (
        <p className="text-sm text-[var(--accent)]" role="status">
          {status}
        </p>
      ) : null}

      <section className="space-y-3">
        <label className="block text-sm font-medium">NanoGPT API key</label>
        <div className="flex gap-2">
          <input
            className="field min-w-0 flex-1"
            type={obscure ? 'password' : 'text'}
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={hasKey ? '•••••••• (saved)' : 'sk-…'}
          />
          <button
            type="button"
            className="btn-ghost shrink-0"
            onClick={() => setObscure((v) => !v)}
          >
            {obscure ? 'Show' : 'Hide'}
          </button>
        </div>
        <button
          type="button"
          className="btn-primary w-full justify-center"
          disabled={savingKey}
          onClick={() => void handleSaveKey()}
        >
          {savingKey ? 'Saving…' : 'Save API key & sampling'}
        </button>
        {hasKey ? (
          <>
            <button
              type="button"
              className="btn-secondary w-full justify-center"
              disabled={creditsBusy || savingKey}
              onClick={() => void checkCredits()}
            >
              {creditsBusy ? 'Checking credits…' : 'See remaining credits'}
            </button>
            <button
              type="button"
              className="btn-ghost w-full justify-center"
              disabled={savingKey}
              onClick={() => void handleClearKey()}
            >
              Remove saved key
            </button>
          </>
        ) : null}
        {credits ? (
          <ul className="credits-box space-y-1 text-sm">
            {credits.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="space-y-3">
        <h3 className="font-display text-lg text-[var(--ink)]">AI model</h3>
        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          Catalog loads automatically when a key is saved. Filter live by
          search, category, context, and provider — or open Browse for the full
          card list. You can still type a custom model id below.
        </p>

        <div className="flex items-center gap-2">
          <p className="flex-1 text-xs text-[var(--ink-muted)]">
            {loadingModels
              ? 'Loading models from NanoGPT…'
              : modelsError
                ? 'Could not load catalog'
                : hasKey
                  ? `${modelsForProvider.length} of ${models.length} models · ${providers.length} providers`
                  : 'Save an API key to load the catalog'}
          </p>
          <button
            type="button"
            className="btn-ghost"
            disabled={loadingModels || !hasKey}
            onClick={() => void refreshModels()}
            title="Refresh model list"
          >
            {loadingModels ? '…' : '↻ Refresh'}
          </button>
        </div>

        {modelsError ? (
          <p className="text-sm text-[var(--danger)]">{modelsError}</p>
        ) : null}

        {!loadingModels && models.length > 0 ? (
          <>
            <label className="block text-sm">
              Search
              <input
                className="field mt-1"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by name, id, or provider"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                Category
                <select
                  className="field mt-1"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categoryOptions.map((id) => (
                    <option key={id} value={id}>
                      {labelForCategoryFilter(id)}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] text-[var(--ink-muted)]">
                  {afterCategory.length} models in this filter
                </span>
              </label>

              <label className="block text-sm">
                Min context
                <select
                  className="field mt-1"
                  value={contextFilter}
                  onChange={(e) => setContextFilter(e.target.value)}
                >
                  {CONTEXT_FILTERS.map((id) => (
                    <option key={id} value={id}>
                      {labelForContext(id)}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] text-[var(--ink-muted)]">
                  {afterContext.length} models meet this window
                </span>
              </label>
            </div>

            <label className="block text-sm">
              Provider
              <select
                className="field mt-1"
                value={
                  providerOptions.includes(provider) ? provider : PROVIDER_ALL
                }
                onChange={(e) => {
                  const next = e.target.value;
                  setProvider(next);
                  if (next === PROVIDER_ALL) return;
                  const forProvider = afterContext.filter(
                    (m) => m.ownedBy === next,
                  );
                  if (
                    forProvider.length &&
                    !forProvider.some((m) => m.id === selectedModel.trim())
                  ) {
                    void handlePickModel(forProvider[0]!.id);
                  }
                }}
              >
                {providerOptions.map((p) => (
                  <option key={p} value={p}>
                    {labelForProviderFilter(p)}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap gap-3">
              <label className="text-sm flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={uncensoredOnly}
                  onChange={(e) => setUncensoredOnly(e.target.checked)}
                />
                Uncensored only
              </label>
              <label className="text-sm flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={subscriptionOnly}
                  onChange={(e) => setSubscriptionOnly(e.target.checked)}
                />
                Subscription included
              </label>
              <label
                className="text-sm flex items-center gap-2"
                title="Fetch the full public catalog (including pay-as-you-go models) instead of only models scoped to your API key"
              >
                <input
                  type="checkbox"
                  checked={fullCatalog}
                  onChange={(e) => {
                    const next = e.target.checked;
                    fullCatalogRef.current = next;
                    setFullCatalog(next);
                    void refreshModels(next);
                  }}
                />
                Full public catalog
              </label>
            </div>

            {selectedInfo ? (
              <ModelSummaryCard
                model={selectedInfo}
                onBrowse={() => setBrowseOpen(true)}
              />
            ) : selectedModel.trim() ? (
              <div className="model-card">
                <div className="text-sm font-medium">{selectedModel.trim()}</div>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  Custom model id — not in the current catalog snapshot
                </p>
              </div>
            ) : null}

            <button
              type="button"
              className="btn-secondary w-full justify-center"
              onClick={() => setBrowseOpen(true)}
            >
              Browse {modelsForProvider.length} models
              {provider === PROVIDER_ALL ? ' (all providers)' : ''}
            </button>

            {modelsForProvider.length > 0 ? (
              <ul className="space-y-1 max-h-48 overflow-y-auto border border-[var(--border)] p-2">
                {modelsForProvider.slice(0, 60).map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      className="linkish text-left w-full"
                      onClick={() => void handlePickModel(m.id)}
                    >
                      {m.name}
                      <span className="text-[var(--ink-muted)]">
                        {' '}
                        · {m.ownedBy}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--ink-muted)]">
                No models match the current filters.
              </p>
            )}
          </>
        ) : null}

        <label className="block text-sm">
          Model id (saved value)
          <input
            className="field mt-1"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            onBlur={() => void handlePickModel(selectedModel)}
            placeholder="provider/model-id"
            list="nanogpt-models"
          />
          <datalist id="nanogpt-models">
            {modelsForProvider.slice(0, 200).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </datalist>
          <span className="mt-1 block text-[11px] text-[var(--ink-muted)]">
            Filled by filters / browse, or type a custom id
          </span>
        </label>
      </section>

      <section className="space-y-3">
        <div>
          <p className="eyebrow">Sampling</p>
          <h3 className="font-display text-lg text-[var(--ink)] mt-1">
            Voice parameters
          </h3>
          <p className="mt-1 text-xs text-[var(--ink-muted)] leading-relaxed">
            Pick a preset for the vibe you want. Numbers update automatically;
            you can still fine-tune below. Changes apply after you save.
          </p>
        </div>

        <label className="block text-sm">
          Preset
          <select
            className="field mt-1"
            value={activePresetId}
            onChange={(e) => applyPreset(e.target.value)}
          >
            {SAMPLING_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label} — {preset.summary}
              </option>
            ))}
            <option value={CUSTOM_PRESET_ID}>
              Custom — manually tweaked values
            </option>
          </select>
        </label>

        <div className="model-card space-y-2">
          <p className="text-sm font-medium text-[var(--accent)]">
            {activePreset?.label ?? 'Custom'}
          </p>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            {activePreset?.description ??
              'These values no longer match a named preset. Save when you like the mix, or pick a preset above to reset.'}
          </p>
          {activePreset ? (
            <p className="text-xs text-[var(--ink-muted)]">
              {activePreset.summary}
            </p>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            Temperature
            <input
              className="field mt-1"
              type="number"
              step="0.05"
              min={0}
              max={2}
              value={sampling.temperature ?? 0.85}
              onChange={(e) =>
                patchSampling({ temperature: Number(e.target.value) })
              }
            />
            <span className="mt-1 block text-[11px] text-[var(--ink-muted)]">
              Higher = more surprising / chaotic
            </span>
          </label>
          <label className="text-sm">
            Top P
            <input
              className="field mt-1"
              type="number"
              step="0.05"
              min={0}
              max={1}
              value={sampling.top_p ?? 0.95}
              onChange={(e) => patchSampling({ top_p: Number(e.target.value) })}
            />
            <span className="mt-1 block text-[11px] text-[var(--ink-muted)]">
              Lower = safer word choices
            </span>
          </label>
          <label className="text-sm">
            Max tokens
            <input
              className="field mt-1"
              type="number"
              step="50"
              min={64}
              max={4096}
              value={sampling.max_tokens ?? 900}
              onChange={(e) =>
                patchSampling({ max_tokens: Number(e.target.value) })
              }
            />
            <span className="mt-1 block text-[11px] text-[var(--ink-muted)]">
              Ceiling on reply length
            </span>
          </label>
          <label className="text-sm">
            Frequency penalty
            <input
              className="field mt-1"
              type="number"
              step="0.05"
              min={-2}
              max={2}
              value={sampling.frequency_penalty ?? 0}
              onChange={(e) =>
                patchSampling({ frequency_penalty: Number(e.target.value) })
              }
            />
            <span className="mt-1 block text-[11px] text-[var(--ink-muted)]">
              Higher = less repeated phrasing
            </span>
          </label>
          <label className="text-sm">
            Presence penalty
            <input
              className="field mt-1"
              type="number"
              step="0.05"
              min={-2}
              max={2}
              value={sampling.presence_penalty ?? 0}
              onChange={(e) =>
                patchSampling({ presence_penalty: Number(e.target.value) })
              }
            />
            <span className="mt-1 block text-[11px] text-[var(--ink-muted)]">
              Higher = more new topics / images
            </span>
          </label>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => void persistModelAndSampling()}
        >
          Save sampling
        </button>
      </section>

      {resolutionMode && onResolutionModeChange ? (
        <section className="space-y-2">
          <p className="eyebrow">World resolution</p>
          <div className="flex flex-wrap gap-2">
            {(['dice', 'narrative', 'hybrid'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={
                  resolutionMode === mode ? 'chip chip-active' : 'chip'
                }
                onClick={() => onResolutionModeChange(mode)}
              >
                {mode}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {browseOpen ? (
        <ModelBrowseSheet
          models={afterContext.filter(
            (m) => provider === PROVIDER_ALL || m.ownedBy === provider,
          )}
          selectedId={selectedModel}
          onPick={(id) => {
            void handlePickModel(id);
            setBrowseOpen(false);
          }}
          onClose={() => setBrowseOpen(false)}
        />
      ) : null}
    </div>
  );
}

function ModelSummaryCard({
  model,
  onBrowse,
}: {
  model: NanoGptModel;
  onBrowse: () => void;
}) {
  const chips = modelStatChips(model);
  const pricing = modelPricingLine(model);

  return (
    <div className="model-card model-card-active">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{model.name}</div>
          <div className="truncate text-xs text-[var(--ink-muted)]">
            {model.id} · {model.ownedBy}
          </div>
        </div>
        <button
          type="button"
          className="btn-ghost shrink-0 text-sm"
          onClick={onBrowse}
        >
          Browse
        </button>
      </div>
      {chips.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <span key={chip} className="stat-chip">
              {chip}
            </span>
          ))}
        </div>
      ) : null}
      {model.description ? (
        <p className="mt-2.5 line-clamp-4 text-sm leading-relaxed text-[var(--ink-muted)]">
          {model.description}
        </p>
      ) : null}
      {pricing ? (
        <p className="mt-2 text-xs text-[var(--ink-muted)]">{pricing}</p>
      ) : null}
    </div>
  );
}

/** Load persisted model + sampling for scene / chronicler calls. */
export async function loadNanoGptUiSettings(): Promise<NanoGptUiSettings> {
  const { getKv } = await import('../../db/kv');
  const model =
    (await getKv<string>(SETTINGS_KV_MODEL)) ?? 'chatgpt-4o-latest';
  const sampling =
    (await getKv<NanoGptSampling>(SETTINGS_KV_SAMPLING)) ?? {
      temperature: 0.85,
      top_p: 0.95,
      max_tokens: 900,
    };
  return { model, sampling };
}
