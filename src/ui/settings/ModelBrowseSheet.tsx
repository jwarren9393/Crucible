import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  CONTEXT_ALL,
  CONTEXT_FILTERS,
  applyContextFilter,
  filterModels,
  labelForContext,
  modelPricingLine,
  modelStatChips,
  type NanoGptModel,
} from '../../services/nanogptService';

interface Props {
  models: NanoGptModel[];
  selectedId: string;
  onPick: (id: string) => void;
  onClose: () => void;
}

export function ModelBrowseSheet({
  models,
  selectedId,
  onPick,
  onClose,
}: Props) {
  const [query, setQuery] = useState('');
  const [contextFilter, setContextFilter] = useState(CONTEXT_ALL);
  const [uncensoredOnly, setUncensoredOnly] = useState(false);
  const [subscriptionOnly, setSubscriptionOnly] = useState(false);

  const filtered = useMemo(() => {
    const afterCtx = applyContextFilter(models, contextFilter);
    return filterModels(afterCtx, {
      query,
      uncensoredOnly,
      subscriptionOnly,
    });
  }, [models, query, contextFilter, uncensoredOnly, subscriptionOnly]);

  return (
    <div className="settings-sheet" role="dialog" aria-label="Browse models">
      <div className="settings-sheet-header">
        <div>
          <p className="eyebrow">Catalog</p>
          <h3 className="font-display text-xl text-[var(--accent)]">
            Browse models
          </h3>
        </div>
        <button
          type="button"
          className="btn-ghost"
          onClick={onClose}
          aria-label="Close browse"
        >
          <X size={16} /> Close
        </button>
      </div>

      <div className="settings-sheet-body space-y-3">
        <label className="block text-sm">
          Search
          <input
            className="field mt-1"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, id, provider…"
            autoFocus
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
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
          </label>
          <div className="flex flex-wrap items-end gap-3 pb-1">
            <label className="text-sm flex items-center gap-2">
              <input
                type="checkbox"
                checked={uncensoredOnly}
                onChange={(e) => setUncensoredOnly(e.target.checked)}
              />
              Uncensored
            </label>
            <label className="text-sm flex items-center gap-2">
              <input
                type="checkbox"
                checked={subscriptionOnly}
                onChange={(e) => setSubscriptionOnly(e.target.checked)}
              />
              Subscription
            </label>
          </div>
        </div>

        <p className="text-xs text-[var(--ink-muted)]">
          {filtered.length} of {models.length} models
        </p>

        {filtered.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">
            No models match these filters.
          </p>
        ) : (
          <ul className="space-y-2">
            {filtered.map((model) => (
              <li key={model.id}>
                <ModelRow
                  model={model}
                  selected={model.id === selectedId.trim()}
                  onPick={() => onPick(model.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ModelRow({
  model,
  selected,
  onPick,
}: {
  model: NanoGptModel;
  selected: boolean;
  onPick: () => void;
}) {
  const chips = modelStatChips(model);
  const pricing = modelPricingLine(model);

  return (
    <button
      type="button"
      className={
        selected
          ? 'model-card model-card-active w-full text-left'
          : 'model-card w-full text-left'
      }
      onClick={onPick}
    >
      <div className="font-medium text-[var(--ink)]">{model.name}</div>
      <div className="truncate text-xs text-[var(--ink-muted)] mt-0.5">
        {model.id} · {model.ownedBy}
      </div>
      {chips.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <span key={chip} className="stat-chip">
              {chip}
            </span>
          ))}
        </div>
      ) : null}
      {model.description ? (
        <p className="mt-2 line-clamp-3 text-sm text-[var(--ink-muted)] leading-relaxed">
          {model.description}
        </p>
      ) : null}
      {pricing ? (
        <p className="mt-1.5 text-xs text-[var(--ink-muted)]">{pricing}</p>
      ) : null}
    </button>
  );
}
