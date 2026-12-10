/**
 * NanoGPT catalog types + pure filter/format helpers (no fetch / Dexie).
 */

export interface NanoGptModelCapabilities {
  vision: boolean;
  reasoning: boolean;
  toolCalling: boolean;
  structuredOutput: boolean;
}

export interface NanoGptModel {
  id: string;
  name: string;
  ownedBy: string;
  description: string;
  contextLength?: number;
  maxOutputTokens?: number;
  category?: string;
  subscriptionIncluded: boolean;
  uncensored: boolean;
  openWeights: boolean;
  capabilities: NanoGptModelCapabilities;
  pricingPromptPerMillion?: number;
  pricingCompletionPerMillion?: number;
  parameterSizeLabel?: string;
}

export interface NanoGptCreditUsage {
  usdBalance?: number;
  nanoBalance?: number;
  balanceUnavailable: boolean;
  subscriptionActive: boolean;
  subscriptionState: string;
  subscriptionUnavailable: boolean;
  weeklyTokens?: NanoGptUsageWindow;
  dailyTokens?: NanoGptUsageWindow;
  currentPeriodEnd?: string;
  rawSummary: string;
}

export interface NanoGptUsageWindow {
  used: number;
  remaining: number;
  limit: number;
  resetAt?: string;
}

export const AUTO_PROVIDER_LABEL = 'Auto';
export const PROVIDER_ALL = '__all_providers__';
export const CATEGORY_ALL = '__all_categories__';
export const CATEGORY_UNCENSORED = '__uncensored_friendly__';

const UNCENSORED_NAME_HEURISTIC =
  /abliterat|uncensor|derestrict|de-restrict|unfiltered|unrestricted/i;

const PARAMETER_SIZE_PATTERN = /(\d+(?:\.\d+)?)\s*([BMK])\b/gi;

export function emptyCapabilities(): NanoGptModelCapabilities {
  return {
    vision: false,
    reasoning: false,
    toolCalling: false,
    structuredOutput: false,
  };
}

export function isAutoModelId(id: string): boolean {
  const lower = id.trim().toLowerCase();
  return lower === 'auto-model' || lower.startsWith('auto-model-');
}

export function isUncensoredFriendly(model: NanoGptModel): boolean {
  if (model.uncensored) return true;
  const cat = model.category?.trim().toLowerCase() ?? '';
  if (cat.includes('uncensor')) return true;
  return UNCENSORED_NAME_HEURISTIC.test(
    `${model.id} ${model.name} ${model.description}`,
  );
}

function positiveInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value.trim(), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function positiveDouble(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

export function inferParameterSizeLabel(
  id: string,
  name: string,
  description = '',
): string | undefined {
  const sizes: { amount: number; unit: string; label: string }[] = [];
  const scan = (text: string) => {
    for (const match of text.matchAll(PARAMETER_SIZE_PATTERN)) {
      const amount = Number.parseFloat(match[1] ?? '');
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const unit = (match[2] ?? 'B').toUpperCase();
      sizes.push({ amount, unit, label: `${amount}${unit}` });
    }
  };
  scan(name);
  scan(id);
  scan(description);
  if (sizes.length === 0) return undefined;
  sizes.sort((a, b) => {
    const unitRank = (u: string) => (u === 'B' ? 3 : u === 'M' ? 2 : 1);
    const diff = unitRank(b.unit) - unitRank(a.unit);
    if (diff !== 0) return diff;
    return b.amount - a.amount;
  });
  return sizes[0]?.label;
}

function parseCapabilities(
  map: Record<string, unknown> | null | undefined,
): NanoGptModelCapabilities {
  if (!map) return emptyCapabilities();
  return {
    vision: map.vision === true,
    reasoning: map.reasoning === true,
    toolCalling: map.tool_calling === true,
    structuredOutput: map.structured_output === true,
  };
}

export function parseModelInfo(
  map: Record<string, unknown>,
): NanoGptModel | null {
  const id = String(map.id ?? map.model ?? '').trim();
  if (!id) return null;
  const rawOwner = String(map.owned_by ?? map.ownedBy ?? 'other').trim();
  const name = String(map.name ?? '').trim() || id;
  const description = String(map.description ?? '').trim();
  const ownedBy = isAutoModelId(id)
    ? AUTO_PROVIDER_LABEL
    : rawOwner || 'other';

  const sub = map.subscription;
  const subscriptionIncluded =
    (typeof sub === 'object' &&
      sub != null &&
      (sub as { included?: unknown }).included === true) ||
    map.subscription === true ||
    map.is_subscription === true;

  const pricing =
    typeof map.pricing === 'object' && map.pricing != null
      ? (map.pricing as Record<string, unknown>)
      : null;

  const categoryRaw = String(map.category ?? '').trim();
  const uncensoredFlag =
    map.uncensored === true ||
    map.is_uncensored === true ||
    map.nsfw === true;

  const model: NanoGptModel = {
    id,
    name,
    ownedBy,
    description,
    contextLength: positiveInt(
      map.context_length ??
        map.contextLength ??
        map.max_context ??
        map.maxContext ??
        map.context_window ??
        map.contextWindow,
    ),
    maxOutputTokens: positiveInt(
      map.max_output_tokens ??
        map.maxOutputTokens ??
        map.max_tokens ??
        map.maxTokens,
    ),
    category: categoryRaw || undefined,
    subscriptionIncluded,
    uncensored: uncensoredFlag,
    openWeights: map.open_weights === true,
    capabilities: parseCapabilities(
      typeof map.capabilities === 'object' && map.capabilities != null
        ? (map.capabilities as Record<string, unknown>)
        : null,
    ),
    pricingPromptPerMillion: pricing
      ? positiveDouble(pricing.prompt)
      : undefined,
    pricingCompletionPerMillion: pricing
      ? positiveDouble(pricing.completion)
      : undefined,
    parameterSizeLabel: inferParameterSizeLabel(id, name, description),
  };

  if (!model.uncensored && isUncensoredFriendly(model)) {
    model.uncensored = true;
  }

  return model;
}

export function formatTokenCount(tokens: number): string {
  const n = tokens < 0 ? 0 : tokens;
  if (n < 1000) return `${n}`;
  if (n < 10_000) {
    const k = n / 1000;
    const text = k === Math.round(k) ? `${Math.round(k)}` : k.toFixed(1);
    return `${text}K`;
  }
  if (n < 1_000_000) return `${Math.round(n / 1000)}K`;
  const m = n / 1_000_000;
  const text = m === Math.round(m) ? `${Math.round(m)}` : m.toFixed(1);
  return `${text}M`;
}

export function formatUsd(value: number): string {
  if (value >= 0.01) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(4)}`;
}

export function contextLabel(model: NanoGptModel): string | null {
  const n = model.contextLength;
  if (n == null || n <= 0) return null;
  return `${formatTokenCount(n)} ctx`;
}

export function maxOutputLabel(model: NanoGptModel): string | null {
  const n = model.maxOutputTokens;
  if (n == null || n <= 0) return null;
  return `${formatTokenCount(n)} out`;
}

export function capabilityLabels(caps: NanoGptModelCapabilities): string[] {
  const labels: string[] = [];
  if (caps.vision) labels.push('Vision');
  if (caps.reasoning) labels.push('Reasoning');
  if (caps.toolCalling) labels.push('Tools');
  if (caps.structuredOutput) labels.push('JSON');
  return labels;
}

export function modelStatChips(model: NanoGptModel): string[] {
  const parts: string[] = [];
  const ctx = contextLabel(model);
  if (ctx) parts.push(ctx);
  const out = maxOutputLabel(model);
  if (out) parts.push(out);
  if (model.parameterSizeLabel) parts.push(model.parameterSizeLabel);
  if (model.subscriptionIncluded) parts.push('Included');
  if (model.uncensored) parts.push('Uncensored');
  if (model.category?.trim()) parts.push(model.category.trim());
  parts.push(...capabilityLabels(model.capabilities));
  return parts;
}

export function modelPricingLine(model: NanoGptModel): string | null {
  if (model.subscriptionIncluded) return 'Included in subscription';
  const prompt = model.pricingPromptPerMillion;
  const completion = model.pricingCompletionPerMillion;
  if (prompt != null && completion != null) {
    return `Input ${formatUsd(prompt)} · Output ${formatUsd(completion)} / 1M tokens`;
  }
  return null;
}

export interface ModelCatalogFilters {
  query?: string;
  provider?: string;
  category?: string;
  uncensoredOnly?: boolean;
  subscriptionOnly?: boolean;
}

export function filterModels(
  models: NanoGptModel[],
  filters: ModelCatalogFilters,
): NanoGptModel[] {
  const q = filters.query?.trim().toLowerCase() ?? '';
  const provider = filters.provider?.trim() ?? PROVIDER_ALL;
  const category = filters.category?.trim() ?? CATEGORY_ALL;

  return models.filter((m) => {
    if (filters.subscriptionOnly && !m.subscriptionIncluded) return false;
    if (filters.uncensoredOnly && !isUncensoredFriendly(m)) return false;
    if (provider !== PROVIDER_ALL && m.ownedBy !== provider) return false;
    if (category === CATEGORY_UNCENSORED) {
      if (!isUncensoredFriendly(m)) return false;
    } else if (category !== CATEGORY_ALL && m.category?.trim() !== category) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      m.id,
      m.name,
      m.ownedBy,
      m.description,
      m.category ?? '',
      m.parameterSizeLabel ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function providersFrom(models: NanoGptModel[]): string[] {
  const set = new Set<string>();
  for (const m of models) {
    set.add(m.ownedBy.trim() || 'other');
  }
  return [...set].sort((a, b) => {
    if (a === AUTO_PROVIDER_LABEL && b !== AUTO_PROVIDER_LABEL) return -1;
    if (b === AUTO_PROVIDER_LABEL && a !== AUTO_PROVIDER_LABEL) return 1;
    return a.toLowerCase().localeCompare(b.toLowerCase());
  });
}

export function categoriesFrom(models: NanoGptModel[]): string[] {
  const set = new Set<string>();
  for (const m of models) {
    const cat = m.category?.trim();
    if (cat) set.add(cat);
  }
  return [...set].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

export function findModel(
  models: NanoGptModel[],
  id: string,
): NanoGptModel | undefined {
  const needle = id.trim();
  if (!needle) return undefined;
  return models.find((m) => m.id === needle);
}

/** Min-context filter ids (Anima-style). */
export const CONTEXT_ALL = '__ctx_all__';
export const CONTEXT_FILTERS = [
  CONTEXT_ALL,
  '32k',
  '64k',
  '128k',
  '200k',
] as const;
export type ContextFilterId = (typeof CONTEXT_FILTERS)[number];

const CONTEXT_MIN: Record<string, number> = {
  '32k': 32_000,
  '64k': 64_000,
  '128k': 128_000,
  '200k': 200_000,
};

export function labelForContext(filterId: string): string {
  if (filterId === CONTEXT_ALL) return 'Any context size';
  return `At least ${filterId}`;
}

export function labelForCategoryFilter(filterId: string): string {
  if (filterId === CATEGORY_ALL) return 'All categories';
  if (filterId === CATEGORY_UNCENSORED) {
    return 'Uncensored & derestricted';
  }
  return filterId;
}

export function labelForProviderFilter(filterId: string): string {
  if (filterId === PROVIDER_ALL) return 'All providers';
  return filterId;
}

export function categoryFilterIds(models: NanoGptModel[]): string[] {
  return [CATEGORY_ALL, CATEGORY_UNCENSORED, ...categoriesFrom(models)];
}

export function applyContextFilter(
  models: NanoGptModel[],
  filterId: string,
): NanoGptModel[] {
  if (filterId === CONTEXT_ALL) return models;
  const min = CONTEXT_MIN[filterId];
  if (min == null) return models;
  return models.filter(
    (m) => m.contextLength != null && m.contextLength >= min,
  );
}
