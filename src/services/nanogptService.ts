/**
 * NanoGPT HTTPS client — voice box only.
 * API key lives exclusively in Dexie kv (`nanogpt_api_key`).
 *
 * Zero App-Level Sanitization: this client MUST NOT filter, censor, euphemize,
 * moralize, or scrub prompts or completions. Content limits belong to the
 * user's chosen model, never Crucible.
 */
import { getKv, setKv, deleteKv } from '../db/kv';
import {
  AUTO_PROVIDER_LABEL,
  parseModelInfo,
  type NanoGptCreditUsage,
  type NanoGptModel,
  type NanoGptUsageWindow,
} from './nanogptModels';

export type {
  NanoGptCreditUsage,
  NanoGptModel,
  NanoGptModelCapabilities,
  NanoGptUsageWindow,
} from './nanogptModels';
export {
  AUTO_PROVIDER_LABEL,
  CATEGORY_ALL,
  CATEGORY_UNCENSORED,
  CONTEXT_ALL,
  CONTEXT_FILTERS,
  PROVIDER_ALL,
  applyContextFilter,
  categoriesFrom,
  categoryFilterIds,
  capabilityLabels,
  contextLabel,
  filterModels,
  findModel,
  formatTokenCount,
  formatUsd,
  isUncensoredFriendly,
  labelForCategoryFilter,
  labelForContext,
  labelForProviderFilter,
  maxOutputLabel,
  modelPricingLine,
  modelStatChips,
  providersFrom,
} from './nanogptModels';

export const NANOGPT_KV_KEY = 'nanogpt_api_key';

/** Production OpenAI-compatible API root. */
export const NANOGPT_API_ROOT = 'https://nano-gpt.com/api/v1';

/** Production site root (balance / subscription endpoints). */
export const NANOGPT_SITE_ROOT = 'https://nano-gpt.com';

/**
 * Vite dev proxy prefix (see vite.config.ts).
 * Rewrites `/nano-gpt/*` → `https://nano-gpt.com/*`.
 */
export const NANOGPT_PROXY_ROOT = '/nano-gpt';

export interface NanoGptSampling {
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StreamCompletionHandlers {
  onToken: (chunk: string, fullText: string) => void;
  onDone?: (fullText: string) => void;
  onError?: (err: Error) => void;
}

export interface StreamHandle {
  /** Abort mid-stream; partial text already delivered is preserved by the caller. */
  cancel: () => void;
  /** Resolves with final (possibly partial) text. */
  done: Promise<string>;
}

function resolveApiRoot(): string {
  // Prefer proxy in Vite dev when available; otherwise hit the public API.
  if (import.meta.env.DEV) {
    return `${NANOGPT_PROXY_ROOT}/api/v1`;
  }
  return NANOGPT_API_ROOT;
}

function resolveSiteRoot(): string {
  if (import.meta.env.DEV) {
    return NANOGPT_PROXY_ROOT;
  }
  return NANOGPT_SITE_ROOT;
}

export async function loadApiKey(): Promise<string | undefined> {
  const key = await getKv<string>(NANOGPT_KV_KEY);
  return typeof key === 'string' && key.trim() ? key.trim() : undefined;
}

export async function saveApiKey(key: string): Promise<void> {
  const trimmed = key.trim();
  if (!trimmed) {
    await deleteKv(NANOGPT_KV_KEY);
    return;
  }
  await setKv(NANOGPT_KV_KEY, trimmed);
}

export async function clearApiKey(): Promise<void> {
  await deleteKv(NANOGPT_KV_KEY);
}

function authHeaders(apiKey: string): HeadersInit {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
}

/**
 * Fetch the detailed model catalog. Client-side filtering lives in
 * `filterModels` — callers should load once, then filter live.
 *
 * Pass `fullCatalog: true` to omit the API key header so NanoGPT returns the
 * full public catalog (including pay-as-you-go models) even when the key is
 * scoped to subscription-only models.
 */
export async function listModels(
  apiKey?: string,
  options?: { fullCatalog?: boolean },
): Promise<NanoGptModel[]> {
  const fullCatalog = options?.fullCatalog === true;
  const key = fullCatalog ? undefined : (apiKey ?? (await loadApiKey()));
  if (!fullCatalog && !key) {
    throw new Error('NanoGPT API key not set — open Settings');
  }

  const root = resolveApiRoot();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  const res = await fetch(`${root}/models?detailed=true`, {
    method: 'GET',
    headers,
  });
  const bodyText = await res.text().catch(() => '');
  if (res.status === 401) {
    throw new Error(
      'NanoGPT rejected the API key while loading models. Check Settings.',
    );
  }
  if (!res.ok) {
    throw new Error(
      `NanoGPT models failed: ${res.status} ${res.statusText}${
        bodyText ? ` — ${bodyText.slice(0, 160)}` : ''
      }`,
    );
  }

  let decoded: { data?: unknown; models?: unknown };
  try {
    decoded = JSON.parse(bodyText) as { data?: unknown; models?: unknown };
  } catch {
    throw new Error('NanoGPT returned an unexpected models list.');
  }

  const rows = Array.isArray(decoded.data)
    ? decoded.data
    : Array.isArray(decoded.models)
      ? decoded.models
      : [];

  const models: NanoGptModel[] = [];
  const seen = new Set<string>();
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const parsed = parseModelInfo(item as Record<string, unknown>);
    if (!parsed || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    models.push(parsed);
  }

  models.sort((a, b) => {
    const aAuto = a.ownedBy === AUTO_PROVIDER_LABEL ? 0 : 1;
    const bAuto = b.ownedBy === AUTO_PROVIDER_LABEL ? 0 : 1;
    if (aAuto !== bAuto) return aAuto - bAuto;
    const byProvider = a.ownedBy
      .toLowerCase()
      .localeCompare(b.ownedBy.toLowerCase());
    if (byProvider !== 0) return byProvider;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
  return models;
}

function numberAt(
  source: Record<string, unknown> | null | undefined,
  key: string,
): number | undefined {
  if (!source) return undefined;
  const value = source[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function mapAt(
  source: Record<string, unknown> | null | undefined,
  key: string,
): Record<string, unknown> | null {
  const value = source?.[key];
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function dateValue(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  const raw = String(value ?? '').trim();
  if (!raw) return undefined;
  const epoch = Number.parseInt(raw, 10);
  if (Number.isFinite(epoch) && String(epoch) === raw) {
    return new Date(epoch).toISOString();
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
}

function usageWindow(
  source: Record<string, unknown> | null | undefined,
  key: string,
  opts?: { limit?: number },
): NanoGptUsageWindow | undefined {
  const window = mapAt(source, key);
  if (!window) return undefined;
  const used = numberAt(window, 'used') ?? 0;
  const explicitRemaining = numberAt(window, 'remaining');
  const explicitLimit = numberAt(window, 'limit') ?? opts?.limit;
  const resolvedLimit =
    explicitLimit ?? (explicitRemaining == null ? 0 : used + explicitRemaining);
  const remaining = explicitRemaining ?? Math.max(0, resolvedLimit - used);
  return {
    used,
    remaining,
    limit: resolvedLimit,
    resetAt: dateValue(window.resetAt),
  };
}

function formatCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(2)}K`;
  return n.toFixed(2);
}

function formatWhole(n: number): string {
  return Math.round(n).toLocaleString();
}

/** Wallet + subscription usage (same endpoints Anima uses). */
export async function fetchCreditUsage(
  apiKey?: string,
): Promise<NanoGptCreditUsage> {
  const key = apiKey ?? (await loadApiKey());
  if (!key) throw new Error('NanoGPT API key not set — open Settings');

  const site = resolveSiteRoot();
  const headers = {
    Authorization: `Bearer ${key}`,
    'x-api-key': key,
    Accept: 'application/json',
  };

  const [balanceRes, subRes] = await Promise.all([
    fetch(`${site}/api/check-balance`, { method: 'POST', headers }).catch(
      () => null,
    ),
    fetch(`${site}/api/subscription/v1/usage`, {
      method: 'GET',
      headers,
    }).catch(() => null),
  ]);

  if (balanceRes?.status === 401 || subRes?.status === 401) {
    throw new Error(
      'NanoGPT rejected the API key. Check that it is correct in Settings.',
    );
  }

  let balance: Record<string, unknown> | null = null;
  let subscription: Record<string, unknown> | null = null;
  if (balanceRes && balanceRes.ok) {
    try {
      balance = (await balanceRes.json()) as Record<string, unknown>;
    } catch {
      balance = null;
    }
  }
  if (subRes && subRes.ok) {
    try {
      subscription = (await subRes.json()) as Record<string, unknown>;
    } catch {
      subscription = null;
    }
  }

  if (!balance && !subscription) {
    throw new Error('NanoGPT could not return credit information right now.');
  }

  const limits =
    subscription &&
    typeof subscription.limits === 'object' &&
    subscription.limits != null
      ? (subscription.limits as Record<string, unknown>)
      : null;

  const usdBalance = numberAt(balance, 'usd_balance');
  const nanoBalance = numberAt(balance, 'nano_balance');
  const subscriptionActive = subscription?.active === true;
  const subscriptionState = String(subscription?.state ?? '').trim();
  const weeklyTokens = usageWindow(subscription, 'weeklyInputTokens', {
    limit: numberAt(limits, 'weeklyInputTokens'),
  });
  const dailyTokens =
    usageWindow(subscription, 'dailyInputTokens', {
      limit: numberAt(limits, 'dailyInputTokens'),
    }) ??
    usageWindow(subscription, 'daily', {
      limit: numberAt(limits, 'daily'),
    });
  const period =
    subscription &&
    typeof subscription.period === 'object' &&
    subscription.period != null
      ? (subscription.period as Record<string, unknown>)
      : null;
  const currentPeriodEnd = dateValue(period?.currentPeriodEnd);

  const parts: string[] = [];
  if (balance == null) {
    parts.push('Wallet unavailable');
  } else if (usdBalance != null) {
    parts.push(`Wallet $${usdBalance.toFixed(2)}`);
  } else {
    parts.push('USD balance unavailable');
  }
  if (nanoBalance != null) {
    parts.push(`${formatCompact(nanoBalance)} NANO`);
  }
  if (subscription == null) {
    parts.push('Subscription usage unavailable');
  } else if (subscriptionActive) {
    parts.push('Subscription active');
  } else if (subscriptionState) {
    parts.push(`Subscription: ${subscriptionState}`);
  } else {
    parts.push('Subscription not active');
  }
  if (weeklyTokens) {
    parts.push(
      `Weekly ${formatWhole(weeklyTokens.remaining)} left / ${formatWhole(weeklyTokens.limit)}`,
    );
  }
  if (dailyTokens) {
    parts.push(
      `Daily ${formatWhole(dailyTokens.remaining)} left / ${formatWhole(dailyTokens.limit)}`,
    );
  }

  return {
    usdBalance,
    nanoBalance,
    balanceUnavailable: balance == null,
    subscriptionActive,
    subscriptionState,
    subscriptionUnavailable: subscription == null,
    weeklyTokens,
    dailyTokens,
    currentPeriodEnd,
    rawSummary: parts.join(' · '),
  };
}

export interface CompletionRequest {
  model: string;
  messages: ChatMessage[];
  sampling?: NanoGptSampling;
  /** Override API key (otherwise loaded from kv). */
  apiKey?: string;
  signal?: AbortSignal;
}

/** One-shot non-streaming completion (commit extraction / chronicler). */
export async function completeChat(
  request: CompletionRequest,
): Promise<string> {
  const key = request.apiKey ?? (await loadApiKey());
  if (!key) throw new Error('NanoGPT API key not set — open Settings');

  const root = resolveApiRoot();
  const res = await fetch(`${root}/chat/completions`, {
    method: 'POST',
    headers: authHeaders(key),
    signal: request.signal,
    body: JSON.stringify({
      model: request.model,
      messages: request.messages,
      stream: false,
      temperature: request.sampling?.temperature,
      top_p: request.sampling?.top_p,
      max_tokens: request.sampling?.max_tokens,
      frequency_penalty: request.sampling?.frequency_penalty,
      presence_penalty: request.sampling?.presence_penalty,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `NanoGPT completion failed: ${res.status} ${res.statusText}${text ? ` — ${text.slice(0, 200)}` : ''}`,
    );
  }
  const body = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = body.choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    throw new Error('NanoGPT completion returned empty content');
  }
  return content;
}

/**
 * Streaming SSE chat completion with mid-stream cancellation.
 * Partial text delivered via onToken is kept by the caller on cancel.
 */
export function streamChat(
  request: CompletionRequest,
  handlers: StreamCompletionHandlers,
): StreamHandle {
  const controller = new AbortController();
  if (request.signal) {
    if (request.signal.aborted) controller.abort();
    else {
      request.signal.addEventListener('abort', () => controller.abort(), {
        once: true,
      });
    }
  }

  let fullText = '';

  const done = (async () => {
    try {
      const key = request.apiKey ?? (await loadApiKey());
      if (!key) throw new Error('NanoGPT API key not set — open Settings');

      const root = resolveApiRoot();
      const res = await fetch(`${root}/chat/completions`, {
        method: 'POST',
        headers: authHeaders(key),
        signal: controller.signal,
        body: JSON.stringify({
          model: request.model,
          messages: request.messages,
          stream: true,
          temperature: request.sampling?.temperature,
          top_p: request.sampling?.top_p,
          max_tokens: request.sampling?.max_tokens,
          frequency_penalty: request.sampling?.frequency_penalty,
          presence_penalty: request.sampling?.presence_penalty,
        }),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(
          `NanoGPT stream failed: ${res.status} ${res.statusText}${text ? ` — ${text.slice(0, 200)}` : ''}`,
        );
      }
      if (!res.body) {
        throw new Error('NanoGPT stream returned no body');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done: streamDone, value } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n');
        buffer = parts.pop() ?? '';

        for (const line of parts) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(':')) continue;
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') {
            handlers.onDone?.(fullText);
            return fullText;
          }
          try {
            const json = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const chunk = json.choices?.[0]?.delta?.content;
            if (typeof chunk === 'string' && chunk.length > 0) {
              fullText += chunk;
              handlers.onToken(chunk, fullText);
            }
          } catch {
            // Ignore malformed SSE frames; continue stream.
          }
        }
      }

      handlers.onDone?.(fullText);
      return fullText;
    } catch (err) {
      if (controller.signal.aborted) {
        // Cancellation — preserve partial text; do not treat as hard error.
        handlers.onDone?.(fullText);
        return fullText;
      }
      const error = err instanceof Error ? err : new Error(String(err));
      handlers.onError?.(error);
      throw error;
    }
  })();

  return {
    cancel: () => controller.abort(),
    done,
  };
}
